import { describe, expect, it } from "vitest";
import {
  cleanOcrLines,
  matchTopicsByText,
  normalizeForMatch,
  ocrSearchHint,
} from "@/domain/ocr-text";
import type { EffectiveTopic } from "@/domain/topics";

function topic(id: string, title: string, keywords: string[] = [], order = 0): EffectiveTopic {
  return {
    id,
    title,
    keywords,
    order,
    origin: "base",
    status: "original",
    hidden: false,
    version: 0,
    published: true,
    draft: null,
    deleted: false,
    categoryId: "login",
    level: "self",
    solution: "1. ทำตามนี้",
    attachments: [],
  };
}

const topics = [
  topic("agent", "ขึ้นข้อความ “ไม่พบ EHP Agent” / ไอคอน Agent เป็นสีแดง", [], 1),
  topic("sso", "เข้าผ่าน SSO แล้วขึ้น “ไม่มีสิทธิ์ใช้งานหน่วยบริการนี้”", [], 2),
  topic(
    "print",
    "พิมพ์สติกเกอร์ยาไม่ออก / กดพิมพ์แล้วไม่มีอะไรเกิดขึ้น",
    ["ปริ้นสติ๊กเกอร์", "สติ๊กเกอร์ยา", "ฉลากยา", "พิมพ์ไม่ออก", "printer"],
    3,
  ),
  topic("price", "ราคาค่าบริการ / ค่ายาไม่ตรงกับที่ตั้งไว้", ["ค่าบริการ"], 4),
  topic("claim", "ส่งเคลมแล้วติด C / ถูกปฏิเสธการจ่าย", [], 5),
];

describe("cleanOcrLines", () => {
  it("joins Thai letters split by spaces and drops floating marks and symbols", () => {
    expect(cleanOcrLines([{ text: "ไ ม่ พ บ  EHP  Agent ~|", confidence: 90 }])).toBe(
      "ไม่พบ EHP Agent",
    );
    expect(cleanOcrLines([{ text: "่ ้ กรุณาลองใหม่ ©®", confidence: 80 }])).toBe("กรุณาลองใหม่");
  });

  it("drops unsure lines and lines with almost no letters", () => {
    expect(
      cleanOcrLines([
        { text: "ฎฏฐ ๆ ฯ ฦ", confidence: 20 },
        { text: "| = — : ;", confidence: 90 },
        { text: "ตกลง", confidence: 88 },
      ]),
    ).toBe("ตกลง");
  });

  it("turns Thai digits (misread Latin) into 0–9", () => {
    expect(cleanOcrLines([{ text: "รหัส ๐๔๓๘", confidence: 90 }])).toBe("รหัส 0438");
  });
});

describe("normalizeForMatch", () => {
  it("ignores spaces, punctuation, case and tone marks", () => {
    expect(normalizeForMatch("ไม่พบ EHP Agent!")).toBe(normalizeForMatch("ไมพบ ehp-agent"));
  });
});

describe("matchTopicsByText", () => {
  it("finds the topic whose quoted message is on screen", () => {
    const m = matchTopicsByText(topics, "ไม่พบ EHP Agent\nกรุณาตรวจสอบโปรแกรม");
    expect(m[0]!.topic.id).toBe("agent");
  });

  it("still matches when OCR misreads several letters", () => {
    // Real output from a blurred, heavily compressed screenshot.
    expect(
      matchTopicsByText(topics, "พิมพ์สอักเกอร์ขาไมออค\nPrinter not found: ZDesigner 0%.420")[0]?.topic
        .id,
    ).toBe("print");
    expect(matchTopicsByText(topics, "สงเคลสมไม่ผ่านลิต\nถูกปฏิเสธการจายรหัส 0438")[0]?.topic.id).toBe(
      "claim",
    );
  });

  it("hides weak lookalikes when one topic clearly matches", () => {
    const m = matchTopicsByText(topics, "เข้าผ่าน 550 ไม่สําเร็จ\nไม่มีสิทธิ์ใช้งานหน้วยบริการนี้");
    expect(m.map((x) => x.topic.id)).toEqual(["sso"]);
  });

  it("matches an English error screen once a topic carries its message as a keyword", () => {
    // Real OCR output of a caller's "Too many new session request" screenshot.
    const screen =
      "Too many new session request 125.25.34.194 11\nSession Terminated\nRestart application";
    expect(matchTopicsByText(topics, screen)).toEqual([]); // no topic covers it yet
    const session = topic("session", "เปิดระบบแล้วขึ้น Session Terminated", [
      "Too many new session request",
    ]);
    expect(matchTopicsByText([...topics, session], screen)[0]?.topic.id).toBe("session");
  });

  it("matches the English message inside a Thai title (real topic + real screenshot)", () => {
    const screen =
      "Too many new session request 125.25.34.194 11\nSession Terminated\nRestart application";
    const login = [
      topic("agent", "ขึ้นข้อความ “ไม่พบ EHP Agent” / ไอคอน Agent เป็นสีแดง"),
      topic("busy", "ไม่สามารถเข้าใช้งานคลาวด์กลางได้/EHP Agent กำลังทำงานอยู่"),
      topic("many", "ไม่สามารถเข้าใช้งานคลาวด์กลางได้/ขึ้นแจ้งเตือน Too many session request"),
      topic("oauth", "เข้าระบบไม่ได้/หน้าจอสีขาว หมุน Processing OAuth Callback"),
    ];
    expect(matchTopicsByText(login, screen).map((m) => m.topic.id)).toEqual(["many"]);
  });

  it("uses the symptom screenshot's caption too", () => {
    const t = {
      ...topic("cap", "เข้าระบบไม่ได้"),
      symptomImage: { url: "https://x/y.png", caption: "ขึ้นแจ้งเตือน Too many session request" },
    };
    expect(matchTopicsByText([t], "Too many new session request")[0]?.topic.id).toBe("cap");
  });

  it("matches short English keywords as whole words only (found by E2E)", () => {
    const save = topic("save", "กดบันทึกการให้บริการไม่ได้ / ปุ่มบันทึกเป็นสีเทา", ["บันทึกไม่ได้", "save"]);
    expect(matchTopicsByText([save], "Database backup finished\nSaved to drive D")).toEqual([]);
    expect(matchTopicsByText([save], "Cannot save this visit")[0]?.topic.id).toBe("save");
  });

  it("does not match on a short English word alone", () => {
    const t = topic("short", "ขึ้นแจ้งเตือน Session หลุด");
    expect(matchTopicsByText([t], "Session Terminated\nRestart application")).toEqual([]);
  });

  it("returns nothing for unrelated or empty text", () => {
    expect(matchTopicsByText(topics, "สำรองข้อมูลเสร็จเรียบร้อย")).toEqual([]);
    expect(matchTopicsByText(topics, "")).toEqual([]);
  });
});

describe("ocrSearchHint", () => {
  it("uses the longest line, capped", () => {
    expect(ocrSearchHint("ตกลง\nไม่พบ EHP Agent")).toBe("ไม่พบ EHP Agent");
    expect(ocrSearchHint("ก".repeat(100))).toHaveLength(60);
    expect(ocrSearchHint("")).toBe("");
  });
});
