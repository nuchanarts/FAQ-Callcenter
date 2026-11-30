"use client";

import {
  cleanOcrLines,
  matchTopicsByText,
  MIN_LINE_CONFIDENCE,
  type OcrLine,
  type TopicMatch,
} from "@/domain/ocr-text";
import type { EffectiveTopic } from "@/domain/topics";

/**
 * Reads the text in a screenshot, in the browser. The engine and its Thai + English data are
 * served from this site (/ocr, see scripts/copy-ocr-assets.mjs): the picture never leaves the
 * caller's device (Constitution V — screenshots may show patient data).
 */

const ASSETS = "/ocr";
/** Small UI text must be ~30 px tall for Tesseract; screenshots are usually 12–16 px. */
const TARGET_WIDTH = 2400;
const MAX_SCALE = 3;
const MAX_PIXELS = 16_000_000;
/** Fewer confident letters than this = the first pass failed; read the untouched image too. */
const RETRY_BELOW_LETTERS = 6;

type Worker = Awaited<ReturnType<typeof import("tesseract.js").createWorker>>;
let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: number) => void) | null = null;

function getWorker(): Promise<Worker> {
  workerPromise ??= (async () => {
    const { createWorker, PSM } = await import("tesseract.js");
    const worker = await createWorker(["tha", "eng"], 1, {
      workerPath: `${ASSETS}/worker.min.js`,
      corePath: ASSETS,
      langPath: ASSETS,
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") onProgress?.(m.progress);
      },
    });
    await worker.setParameters({
      // Screens are scattered labels, buttons and dialogs, not one paragraph.
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
    return worker;
  })().catch((err) => {
    workerPromise = null; // let the next try start over
    throw err;
  });
  return workerPromise;
}

function draw(bitmap: ImageBitmap, scale: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#fff"; // transparent PNGs: read on white
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Makes a screenshot easier to read: enlarge small text, grey-scale, and turn dark screens
 * into dark-on-light. No contrast stretching: on a mostly white page it darkened a pink error
 * box until the engine saw one black block and read nothing (real case: "Too many new session
 * request" screen).
 */
export function prepareImage(bitmap: ImageBitmap): HTMLCanvasElement {
  let scale = Math.min(MAX_SCALE, Math.max(1, TARGET_WIDTH / bitmap.width));
  if (bitmap.width * bitmap.height * scale * scale > MAX_PIXELS) {
    scale = Math.max(1, Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)));
  }
  const canvas = draw(bitmap, scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    d[i] = y;
    sum += y;
  }
  const invert = sum / (d.length / 4) < 110; // mostly dark screen → light text on dark
  for (let i = 0; i < d.length; i += 4) {
    const v = invert ? 255 - d[i]! : d[i]!;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

interface BlockTree {
  paragraphs?: { lines?: { text: string; confidence: number }[] }[];
}

async function recognize(worker: Worker, image: HTMLCanvasElement): Promise<OcrLine[]> {
  const { data } = await worker.recognize(image, {}, { blocks: true, text: true });
  const blocks = (data.blocks ?? []) as BlockTree[];
  return blocks.flatMap((b) =>
    (b.paragraphs ?? []).flatMap((p) =>
      (p.lines ?? []).map((l) => ({ text: l.text, confidence: l.confidence })),
    ),
  );
}

function confidentLetters(lines: OcrLine[]): number {
  return lines
    .filter((l) => l.confidence >= MIN_LINE_CONFIDENCE)
    .reduce((n, l) => n + (l.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0);
}

/**
 * Lines of text with the engine's confidence. `progress` gets 0–1 while reading.
 * Reads the prepared image first; if that finds (almost) nothing, reads the original as well.
 */
export async function readScreenshot(
  file: Blob,
  progress?: (p: number) => void,
): Promise<OcrLine[]> {
  const [worker, bitmap] = await Promise.all([getWorker(), createImageBitmap(file)]);
  try {
    onProgress = progress ? (p) => progress(p / 2) : null;
    const first = await recognize(worker, prepareImage(bitmap));
    if (confidentLetters(first) >= RETRY_BELOW_LETTERS) return first;
    onProgress = progress ? (p) => progress(0.5 + p / 2) : null;
    const second = await recognize(worker, draw(bitmap, 1));
    return confidentLetters(second) > confidentLetters(first) ? second : first;
  } finally {
    onProgress = null;
    bitmap.close();
  }
}

/** Screenshot → clean text → matching topics (all in the lazily loaded OCR chunk). */
export async function readAndMatch(
  file: Blob,
  topics: EffectiveTopic[],
  progress?: (p: number) => void,
): Promise<{ text: string; matches: TopicMatch[] }> {
  const text = cleanOcrLines(await readScreenshot(file, progress));
  return { text, matches: matchTopicsByText(topics, text) };
}
