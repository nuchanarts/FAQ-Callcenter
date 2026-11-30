import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const AGENT_TITLE = /ไม่พบ EHP Agent/;

async function fillReporter(page: Page) {
  await page.getByLabel(/^ชื่อ - สกุล ผู้แจ้ง/).fill("สมใจ ใจดี");
  await page.getByLabel(/^ตำแหน่งงาน/).fill("พยาบาลวิชาชีพ");
  await page.getByLabel(/^รหัสหน่วยงาน 5 หลัก/).fill("03562");
  await page.getByLabel(/^ชื่อหน่วยงาน/).fill("รพ.สต.บ้านตัวอย่าง");
  await page.getByLabel(/^เบอร์ติดต่อ/).fill("081-234-5678");
  await page.getByLabel(/^เลข AnyDesk/).fill("123 456 789");
}

async function clipboard(page: Page): Promise<string> {
  const text = await page.evaluate(() => navigator.clipboard.readText());
  return text.replace(/\r\n/g, "\n"); // Windows clipboard uses CRLF
}

test.describe("Topic links (share one answer)", () => {
  test("copies a link that opens the topic, scrolled into view, titled by the topic", async ({
    page,
  }) => {
    const wide = page.viewportSize()!.width >= 1280;
    await page.goto("/");
    await page.getByRole("searchbox").fill("ไม่พบ EHP Agent");
    const toggle = page.locator("#topic-b-login-agent h3 button");
    await toggle.click();
    await page.getByRole("button", { name: "คัดลอกลิงก์หัวข้อนี้" }).locator("visible=true").click();
    await expect(page.getByText(/คัดลอกลิงก์แล้ว/).locator("visible=true")).toBeVisible();
    const link = await clipboard(page);
    expect(link).toMatch(/\/\?topic=b-login-agent$/);

    await page.goto(link);
    await expect(page).toHaveTitle(AGENT_TITLE);
    const opened = page.locator("#topic-b-login-agent h3 button");
    if (wide) await expect(opened).toHaveAttribute("aria-current", "true");
    else await expect(opened).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#topic-b-login-agent")).toBeInViewport();
  });

  test("the topic leaves the address once the viewer searches", async ({ page }) => {
    await page.goto("/?topic=b-login-agent");
    await page.getByRole("searchbox").fill("พิมพ์");
    await expect(page).not.toHaveURL(/topic=/);
  });

  test("a link to an unknown topic just opens the home page", async ({ page }) => {
    const res = await page.goto("/?topic=does-not-exist");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("searchbox")).toBeVisible();
    await expect(page.locator("#topic-b-login-agent h3 button")).toBeVisible();
  });
});

test.describe("Nothing found → report form keeps the search", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.open = () => null; // "แจ้งทีมทาง LINE" opens line://…
    });
  });

  test("the searched words start the problem details", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox").fill("จอฟ้าตอนเปิดโปรแกรม");
    await page.getByRole("link", { name: "ไปที่แบบฟอร์มแจ้งปัญหา" }).click();
    await expect(page).toHaveURL(/\/report\?q=/);
    await expect(page.getByLabel(/^รายละเอียดปัญหา/)).toHaveValue(
      "[ค้นหาแล้วไม่พบ] จอฟ้าตอนเปิดโปรแกรม\n",
    );
  });
});

test.describe("Report history on this device", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.open = () => null;
    });
  });

  test("kept only when remembering, copied again, and cleared when unticked", async ({ page }) => {
    await page.goto("/report");
    await fillReporter(page);
    await page.getByLabel(/^รายละเอียดปัญหา/).fill("เครื่องพิมพ์ไม่ทำงาน");
    await page.getByRole("button", { name: "แจ้งทีมทาง LINE" }).click();
    await expect(page.getByTestId("report-message")).toBeVisible();
    // Not remembering: no history.
    await page.reload();
    await expect(page.getByRole("region", { name: /เรื่องที่เคยแจ้ง/ })).toHaveCount(0);

    await fillReporter(page);
    await page.getByLabel(/^รายละเอียดปัญหา/).fill("เครื่องพิมพ์ไม่ทำงาน");
    await page.getByLabel(/จำข้อมูลผู้แจ้งไว้ในเครื่องนี้/).check();
    await page.getByRole("button", { name: "แจ้งทีมทาง LINE" }).click();
    await expect(page.getByTestId("report-message")).toBeVisible();

    await page.reload();
    const history = page.getByRole("region", { name: /เรื่องที่เคยแจ้ง/ });
    await expect(history).toContainText("เครื่องพิมพ์ไม่ทำงาน");
    await history.getByRole("button", { name: "คัดลอกอีกครั้ง" }).click();
    expect(await clipboard(page)).toContain("รายละเอียดปัญหา : เครื่องพิมพ์ไม่ทำงาน");

    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious.map((v) => [v.id, v.nodes[0]?.target])).toEqual([]);

    await page.getByLabel(/จำข้อมูลผู้แจ้งไว้ในเครื่องนี้/).uncheck();
    await expect(history).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: /เรื่องที่เคยแจ้ง/ })).toHaveCount(0);
  });
});
