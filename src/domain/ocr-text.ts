import type { EffectiveTopic } from "@/domain/topics";

/**
 * Text read from a screenshot (OCR) → clean Thai/English text → matching topics.
 * OCR of Thai screens is noisy: stray symbols, spaces between every Thai letter, tone marks
 * floating on their own and wrong-but-similar letters. Cleaning removes the noise people saw
 * as "ภาษาแปลก ๆ"; matching is fuzzy (letter trigrams, tone marks ignored) so a few wrong
 * letters still find the right topic. Pure — runs in the browser and in tests.
 */

export interface OcrLine {
  text: string;
  /** Tesseract's 0–100 confidence for the line. */
  confidence: number;
}

/** Lines the engine itself is unsure of are mostly noise (icons, borders, photos). */
export const MIN_LINE_CONFIDENCE = 45;
const MIN_LETTERS_PER_LINE = 3;

const THAI = "฀-๿";
/** Marks that sit above/below a consonant and can't start a word. */
const THAI_MARKS = "ัิ-ฺ็-๎";
const THAI_BASE = "ก-ะาำเ-ๆ๐-๙";
/** Tone marks, thanthakhat, mai taikhu: OCR gets these wrong most often, and they rarely change meaning for matching. */
const IGNORED_FOR_MATCH = /[็-๎]/g;

const NOT_ALLOWED = new RegExp(`[^${THAI}A-Za-z0-9\\s.,:;()\\-_/%"'“”‘’]`, "g");
const SPACE_INSIDE_THAI = new RegExp(`([${THAI}])\\s+(?=[${THAI}])`, "g");
const ORPHAN_MARKS = new RegExp(`(^|[^${THAI_BASE}${THAI_MARKS}])[${THAI_MARKS}]+`, "g");
const LETTER = new RegExp(`[${THAI_BASE}A-Za-z]`, "g");

function cleanLine(raw: string): string {
  let s = raw
    .normalize("NFC")
    // Program screens use 0–9; Thai digits in OCR output are almost always misread Latin.
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .replace(NOT_ALLOWED, " ");
  s = s.replace(SPACE_INSIDE_THAI, "$1");
  s = s.replace(ORPHAN_MARKS, "$1");
  // Lone symbols and single Latin letters left between words are noise ("| l ~ ." …).
  s = s
    .split(/\s+/)
    .filter((tok) => (tok.match(LETTER)?.length ?? 0) + (tok.match(/\d/g)?.length ?? 0) >= 2)
    .join(" ");
  return s.trim();
}

/** Keeps confident, readable lines; returns them joined by newlines ("" when nothing usable). */
export function cleanOcrLines(lines: OcrLine[]): string {
  return lines
    .filter((l) => l.confidence >= MIN_LINE_CONFIDENCE)
    .map((l) => cleanLine(l.text))
    .filter((l) => (l.match(LETTER)?.length ?? 0) >= MIN_LETTERS_PER_LINE)
    .join("\n");
}

/** Comparable form: no spaces/punctuation, lower-case, tone marks dropped. */
export function normalizeForMatch(s: string): string {
  return s
    .normalize("NFC")
    .toLocaleLowerCase("th")
    .replace(IGNORED_FOR_MATCH, "")
    .replace(new RegExp(`[^${THAI}a-z0-9]`, "g"), "");
}

function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 3 <= s.length; i++) out.add(s.slice(i, i + 3));
  return out;
}

/** Share of the phrase's trigrams found in the screen text (1 = the phrase is on screen). */
function coverage(phrase: string, screen: string, screenGrams: Set<string>): number {
  if (screen.includes(phrase)) return 1;
  const grams = trigrams(phrase);
  if (grams.size === 0) return 0;
  let hit = 0;
  for (const g of grams) if (screenGrams.has(g)) hit++;
  return hit / grams.size;
}

const MIN_PHRASE = 4;
/** An English run inside a Thai sentence counts on its own only when it is a real message. */
const MIN_LATIN_RUN = 10;
const LATIN_RUN = /[A-Za-z][A-Za-z0-9 .:'-]*[A-Za-z0-9]/g;

/**
 * Thai sentences often quote the screen's English message: "ขึ้นแจ้งเตือน Too many session
 * request". The screen shows only the English part, so it is also a phrase of its own —
 * otherwise the Thai words that are not on screen pull the whole phrase below the threshold.
 */
function withLatinRuns(part: string): string[] {
  const runs = (part.match(LATIN_RUN) ?? [])
    .filter((r) => r.trim().includes(" "))
    .map(normalizeForMatch)
    .filter((r) => r.length >= MIN_LATIN_RUN);
  return [normalizeForMatch(part), ...runs];
}

/**
 * What a screen would show for a topic: title parts (split on / and quotes) with their English
 * messages, the symptom screenshot's caption, and keywords.
 */
function phrasesOf(t: EffectiveTopic): { text: string; weight: number }[] {
  const parts = (s: string) =>
    s
      .split(/[/“”"()]/)
      .flatMap(withLatinRuns)
      .filter((p) => p.length >= MIN_PHRASE);
  const keywords = t.keywords.map(normalizeForMatch).filter((p) => p.length >= MIN_PHRASE);
  return [
    ...parts(t.title).map((text) => ({ text, weight: 1 })),
    ...parts(t.symptomImage?.caption ?? "").map((text) => ({ text, weight: 0.9 })),
    ...keywords.map((text) => ({ text, weight: 0.9 })),
  ];
}

/** English-only phrases shorter than this match whole words only (normalized form). */
const SHORT_LATIN = /^[a-z0-9]{1,7}$/;

/** English words on screen, single and as adjacent pairs ("log in" → "login"). */
function latinWords(screenText: string): Set<string> {
  const list = screenText
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const out = new Set(list);
  for (let i = 0; i + 1 < list.length; i++) out.add(list[i]! + list[i + 1]!);
  return out;
}

/** A phrase counts once most of it is on screen (OCR rarely gets every letter right). */
const PHRASE_THRESHOLD = 0.6;
export const IMAGE_MATCH_LIMIT = 5;
const RELATIVE_CUTOFF = 0.8;

export interface TopicMatch {
  topic: EffectiveTopic;
  /** 0–1+: best phrase coverage, plus a little for each further phrase seen. */
  score: number;
}

/** Topics whose title or keywords appear in the screenshot text, best first. */
export function matchTopicsByText(
  topics: EffectiveTopic[],
  screenText: string,
  limit = IMAGE_MATCH_LIMIT,
): TopicMatch[] {
  const screen = normalizeForMatch(screenText);
  if (screen.length < MIN_PHRASE) return [];
  const screenGrams = trigrams(screen);
  const words = latinWords(screenText);
  const scored: TopicMatch[] = [];
  for (const topic of topics) {
    const hits = phrasesOf(topic)
      .map((p) => {
        // "save" must not match inside "Saved": short English phrases count as whole words.
        if (SHORT_LATIN.test(p.text)) return words.has(p.text) ? p.weight : 0;
        return coverage(p.text, screen, screenGrams) * p.weight;
      })
      .filter((c) => c >= PHRASE_THRESHOLD)
      .sort((a, b) => b - a);
    if (hits.length === 0) continue;
    const score = hits[0]! + hits.slice(1).reduce((sum, c) => sum + c * 0.1, 0);
    scored.push({ topic, score });
  }
  const best = Math.max(0, ...scored.map((m) => m.score));
  return (
    scored
      // A clear winner hides weak lookalikes (one shared word such as "บริการ").
      .filter((m) => m.score >= best * RELATIVE_CUTOFF)
      .sort((a, b) => b.score - a.score || a.topic.order - b.topic.order)
      .slice(0, limit)
  );
}

const HINT_MAX = 60;

/** The longest clean line, as a search / report starting point. */
export function ocrSearchHint(cleanText: string): string {
  const best = cleanText
    .split("\n")
    .map((l) => l.trim())
    .sort((a, b) => b.length - a.length)[0];
  return best ? best.slice(0, HINT_MAX).trim() : "";
}
