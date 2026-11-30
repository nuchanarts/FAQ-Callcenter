// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ImageSearch } from "@/components/features/home/image-search";
import type { EffectiveTopic } from "@/domain/topics";

// The OCR engine itself only runs in a real browser (E2E); here it returns fixed lines and the
// real cleaning + matching run on them.
const readScreenshot = vi.fn();
vi.mock("@/lib/ocr", async () => {
  const { cleanOcrLines, matchTopicsByText } = await import("@/domain/ocr-text");
  return {
    readAndMatch: async (file: Blob, topics: EffectiveTopic[], progress?: unknown) => {
      const text = cleanOcrLines(await readScreenshot(file, progress));
      return { text, matches: matchTopicsByText(topics, text) };
    },
  };
});

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

const topic: EffectiveTopic = {
  id: "agent",
  title: "ขึ้นข้อความ “ไม่พบ EHP Agent” / ไอคอน Agent เป็นสีแดง",
  keywords: [],
  order: 1,
  origin: "base",
  status: "original",
  hidden: false,
  version: 0,
  published: true,
  draft: null,
  deleted: false,
  categoryId: "login",
  level: "self",
  solution: "1. เปิดโปรแกรม",
  attachments: [],
};

function setup() {
  const onOpen = vi.fn();
  const onUseText = vi.fn();
  render(<ImageSearch topics={[topic]} onOpen={onOpen} onUseText={onUseText} />);
  return { onOpen, onUseText };
}

const shot = () => new File(["x"], "shot.png", { type: "image/png" });
/** The results panel is loaded lazily; in a busy full run that can take over the default 1 s. */
const LAZY = { timeout: 5000 };

describe("ImageSearch", () => {
  it("reads a picked screenshot and lists the matching topic", async () => {
    readScreenshot.mockResolvedValueOnce([
      { text: "ไ ม่ พ บ EHP Agent", confidence: 91 },
      { text: "~~ |", confidence: 30 },
    ]);
    const { onOpen } = setup();
    await userEvent.upload(screen.getByLabelText("ค้นหาด้วยรูปหน้าจอ"), shot());
    expect(await screen.findByText("พบ 1 หัวข้อที่น่าจะตรงกับหน้าจอนี้", {}, LAZY)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ไม่พบ EHP Agent/ }));
    expect(onOpen).toHaveBeenCalledWith("agent");
    // Only the cleaned text is shown.
    expect(screen.getByText("ไม่พบ EHP Agent", { selector: "pre" })).toBeInTheDocument();
  });

  it("reads a screenshot pasted with Ctrl+V", async () => {
    readScreenshot.mockResolvedValueOnce([{ text: "ไม่พบ EHP Agent", confidence: 90 }]);
    setup();
    const file = shot();
    fireEvent(
      window,
      Object.assign(new Event("paste"), {
        clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => file }] },
      }),
    );
    expect(await screen.findByText(/พบ 1 หัวข้อ/, {}, LAZY)).toBeInTheDocument();
    expect(readScreenshot).toHaveBeenLastCalledWith(file, expect.any(Function));
  });

  it("offers the read text as a search and a report when nothing matches", async () => {
    readScreenshot.mockResolvedValueOnce([{ text: "สำรองข้อมูลเสร็จเรียบร้อย", confidence: 90 }]);
    const { onUseText } = setup();
    await userEvent.upload(screen.getByLabelText("ค้นหาด้วยรูปหน้าจอ"), shot());
    expect(await screen.findByText("ยังไม่พบหัวข้อที่ตรงกับข้อความในรูป", {}, LAZY)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "ใช้ข้อความนี้ค้นหา" }));
    expect(onUseText).toHaveBeenCalledWith("สำรองข้อมูลเสร็จเรียบร้อย");
    expect(screen.getByRole("link", { name: "แจ้งทีมพร้อมข้อความนี้" })).toHaveAttribute(
      "href",
      `/report?q=${encodeURIComponent("สำรองข้อมูลเสร็จเรียบร้อย")}`,
    );
  });

  it("explains when no text could be read, and when reading fails", async () => {
    readScreenshot.mockResolvedValueOnce([]);
    setup();
    await userEvent.upload(screen.getByLabelText("ค้นหาด้วยรูปหน้าจอ"), shot());
    expect(await screen.findByText(/อ่านข้อความในรูปไม่ได้/, {}, LAZY)).toBeInTheDocument();
    readScreenshot.mockRejectedValueOnce(new Error("boom"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await userEvent.upload(screen.getByLabelText("ค้นหาด้วยรูปหน้าจอ"), shot());
    expect(await screen.findByRole("alert", {}, LAZY)).toHaveTextContent("อ่านรูปไม่สำเร็จ");
  });
});
