// Copies the in-browser OCR engine (tesseract.js) and its Thai + English data into public/ocr,
// so reading a screenshot never downloads code or data from a third-party CDN and the picture
// never leaves the caller's device. Runs after `npm install` and before dev/build.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const nm = (...p) => join(root, "node_modules", ...p);
const out = join(root, "public", "ocr");

const files = [
  [nm("tesseract.js", "dist", "worker.min.js"), "worker.min.js"],
  // LSTM-only engines (oem 1); the worker picks one by the browser's SIMD support.
  [nm("tesseract.js-core", "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [nm("tesseract.js-core", "tesseract-core-simd-lstm.wasm.js"), "tesseract-core-simd-lstm.wasm.js"],
  [
    nm("tesseract.js-core", "tesseract-core-relaxedsimd-lstm.wasm.js"),
    "tesseract-core-relaxedsimd-lstm.wasm.js",
  ],
  // "best_int" models: noticeably fewer wrong Thai characters than the fast ones, same size.
  [nm("@tesseract.js-data", "tha", "4.0.0_best_int", "tha.traineddata.gz"), "tha.traineddata.gz"],
  [nm("@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), "eng.traineddata.gz"],
];

mkdirSync(out, { recursive: true });
let missing = 0;
for (const [from, name] of files) {
  if (!existsSync(from)) {
    console.warn(`[ocr] missing ${from} — run npm install`);
    missing++;
    continue;
  }
  copyFileSync(from, join(out, name));
}
if (!missing) console.log(`[ocr] ${files.length} files ready in public/ocr`);
