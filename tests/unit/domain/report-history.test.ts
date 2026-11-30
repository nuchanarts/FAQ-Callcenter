import { describe, expect, it } from "vitest";
import { prefillFromSearch, reportFromSearchHref } from "@/domain/report";
import {
  addToHistory,
  historySummary,
  readHistory,
  REPORT_HISTORY_MAX,
} from "@/domain/report-history";
import { formatThaiDate } from "@/lib/format-date";

const entry = (n: number) => ({ at: `2026-11-2${n}T00:00:00.000Z`, message: `m${n}` });

describe("report history", () => {
  it("keeps the newest first, moves a resent message to the top, and caps the list", () => {
    let list = [entry(1), entry(2)];
    list = addToHistory(list, { ...entry(2), at: "2026-11-24T00:00:00.000Z" });
    expect(list.map((e) => e.message)).toEqual(["m2", "m1"]);
    for (let i = 3; i < 10; i++) list = addToHistory(list, entry(i));
    expect(list).toHaveLength(REPORT_HISTORY_MAX);
    expect(list[0]!.message).toBe("m9");
  });

  it("reads only well-formed stored entries", () => {
    expect(readHistory(null)).toEqual([]);
    expect(readHistory("x")).toEqual([]);
    expect(readHistory([entry(1), { at: 1 }, { at: "x", message: " " }, null])).toEqual([entry(1)]);
  });

  it("summarises a report by the first line of its details", () => {
    const message = "ชื่อ - สกุล ผู้แจ้ง: ก\nรายละเอียดปัญหา : [หัวข้อ] พิมพ์ไม่ออก\nลองแล้ว";
    expect(historySummary(message)).toBe("[หัวข้อ] พิมพ์ไม่ออก");
    expect(historySummary(`รายละเอียดปัญหา : ${"ก".repeat(100)}`)).toHaveLength(80);
    expect(historySummary("รายละเอียดปัญหา : ")).toBe("");
  });
});

describe("report from a search", () => {
  it("links to the form with the query, or plainly when there is none", () => {
    expect(reportFromSearchHref(" จอฟ้า ")).toBe(`/report?q=${encodeURIComponent("จอฟ้า")}`);
    expect(reportFromSearchHref("   ")).toBe("/report");
  });

  it("prefills one capped line", () => {
    expect(prefillFromSearch("a\n b")).toBe("[ค้นหาแล้วไม่พบ] a b\n");
    expect(prefillFromSearch("x".repeat(500)).length).toBeLessThan(230);
    expect(prefillFromSearch("  ")).toBe("");
  });
});

describe("formatThaiDate", () => {
  it("formats in Thai time and ignores missing/bad dates", () => {
    // 20:00 UTC on the 19th is already the 20th in Bangkok.
    expect(formatThaiDate("2026-11-19T20:00:00.000Z")).toBe("20 พ.ย. 2569");
    expect(formatThaiDate(undefined)).toBe("");
    expect(formatThaiDate("nope")).toBe("");
  });
});
