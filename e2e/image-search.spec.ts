import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The real OCR engine runs here (served from /ocr): the first read loads ~6 MB.
test.setTimeout(90_000);
const READ_TIMEOUT = 60_000;

/**
 * Draws an error screen in the page and returns it as PNG bytes. Shaped like the real case that
 * once read nothing: a pink error box with a red border on an otherwise white page. Made up here
 * so no real address or patient data ever sits in the repository.
 */
async function errorScreenshot(page: Page, lines: string[]): Promise<Buffer> {
  const base64 = await page.evaluate((text) => {
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 520;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#f8d7da";
    x.fillRect(140, 110, 1120, 200);
    x.strokeStyle = "#e00000";
    x.lineWidth = 3;
    x.strokeRect(135, 105, 1130, 210);
    x.fillStyle = "#a40000";
    text.forEach((line, i) => {
      x.font = i === 0 ? "bold 30px Tahoma, sans-serif" : "18px Tahoma, sans-serif";
      x.fillText(line, 170, 165 + i * 44);
    });
    return c.toDataURL("image/png").split(",")[1]!;
  }, lines);
  return Buffer.from(base64, "base64");
}

const AGENT_SCREEN = ["ไม่พบ EHP Agent", "กรุณาตรวจสอบว่าเปิดโปรแกรม EHP Agent แล้ว"];

test.describe("ค้นหาด้วยรูปหน้าจอ", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("a picked screenshot lists the matching topic, which then opens", async ({ page }) => {
    const wide = page.viewportSize()!.width >= 1280;
    await page.getByLabel("ค้นหาด้วยรูปหน้าจอ").setInputFiles({
      name: "error.png",
      mimeType: "image/png",
      buffer: await errorScreenshot(page, AGENT_SCREEN),
    });
    const panel = page.getByRole("region", { name: "ผลจากรูปหน้าจอ" });
    await expect(panel.getByText(/หัวข้อที่น่าจะตรงกับหน้าจอนี้/)).toBeVisible({
      timeout: READ_TIMEOUT,
    });
    await expect(panel).toContainText("อ่านรูปในเครื่องนี้เท่านั้น");

    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);

    await panel.getByRole("button", { name: /ไม่พบ EHP Agent/ }).click();
    const topic = page.locator("#topic-b-login-agent h3 button");
    if (wide) await expect(topic).toHaveAttribute("aria-current", "true");
    else await expect(topic).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#topic-b-login-agent")).toBeInViewport();
  });

  test("a screenshot pasted with Ctrl+V is read the same way", async ({ page }) => {
    const base64 = (await errorScreenshot(page, AGENT_SCREEN)).toString("base64");
    await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], "paste.png", { type: "image/png" }));
      window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data }));
    }, base64);
    const panel = page.getByRole("region", { name: "ผลจากรูปหน้าจอ" });
    await expect(panel.getByRole("button", { name: /ไม่พบ EHP Agent/ })).toBeVisible({
      timeout: READ_TIMEOUT,
    });
  });

  test("an unknown error screen offers its text as a search and a report", async ({ page }) => {
    await page.getByLabel("ค้นหาด้วยรูปหน้าจอ").setInputFiles({
      name: "other.png",
      mimeType: "image/png",
      buffer: await errorScreenshot(page, ["Database backup finished", "Saved to drive D"]),
    });
    const panel = page.getByRole("region", { name: "ผลจากรูปหน้าจอ" });
    await expect(panel.getByText("ยังไม่พบหัวข้อที่ตรงกับข้อความในรูป")).toBeVisible({
      timeout: READ_TIMEOUT,
    });
    await expect(panel.getByRole("link", { name: "แจ้งทีมพร้อมข้อความนี้" })).toHaveAttribute(
      "href",
      /\/report\?q=/,
    );
    await panel.getByRole("button", { name: "ใช้ข้อความนี้ค้นหา" }).click();
    await expect(page.getByRole("searchbox")).toHaveValue(/Database backup finished/i);
  });

  test("a file that is not a picture is refused with a message", async ({ page }) => {
    await page.getByLabel("ค้นหาด้วยรูปหน้าจอ").setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });
    await expect(page.getByRole("region", { name: "ผลจากรูปหน้าจอ" }).getByRole("alert")).toHaveText(
      /ไฟล์นี้ไม่ใช่รูปภาพ/,
    );
  });

  test("the OCR engine and its data come from this site, not a CDN", async ({ page }) => {
    const outside: string[] = [];
    page.on("request", (r) => {
      const url = new URL(r.url());
      // blob: is the on-device preview of the picture itself; only network hosts count.
      if (url.protocol.startsWith("http") && url.hostname !== "localhost") outside.push(r.url());
    });
    await page.getByLabel("ค้นหาด้วยรูปหน้าจอ").setInputFiles({
      name: "error.png",
      mimeType: "image/png",
      buffer: await errorScreenshot(page, AGENT_SCREEN),
    });
    await expect(
      page.getByRole("region", { name: "ผลจากรูปหน้าจอ" }).getByText(/หัวข้อที่น่าจะตรง/),
    ).toBeVisible({ timeout: READ_TIMEOUT });
    expect(outside).toEqual([]);
  });
});
