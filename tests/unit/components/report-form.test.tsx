// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  HISTORY_STORAGE_KEY,
  ReportForm,
  REPORTER_STORAGE_KEY,
} from "@/components/features/report/report-form";
import { ToastProvider } from "@/components/ui/toast";

const writeText = vi.fn().mockResolvedValue(undefined);
let open: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  open = vi.spyOn(window, "open").mockReturnValue(null);
});
afterEach(() => {
  localStorage.clear();
  writeText.mockClear();
  open.mockRestore();
});

const SEND = "แจ้งทีมทาง LINE";

function setup(props: { topicTitle?: string; topicId?: string; searchQuery?: string } = {}) {
  render(
    <ToastProvider>
      <ReportForm {...props} />
    </ToastProvider>,
  );
}

async function fillReporter() {
  await userEvent.type(screen.getByLabelText(/ชื่อ - สกุล ผู้แจ้ง/), "สมใจ ใจดี");
  await userEvent.type(screen.getByLabelText(/ตำแหน่งงาน/), "พยาบาล");
  await userEvent.type(screen.getByLabelText(/รหัสหน่วยงาน 5 หลัก/), "03562");
  await userEvent.type(screen.getByLabelText(/ชื่อหน่วยงาน/), "รพ.สต.ตัวอย่าง");
  await userEvent.type(screen.getByLabelText(/เบอร์ติดต่อ/), "0812345678");
  await userEvent.type(screen.getByLabelText(/เลข AnyDesk/), "123456789");
}

describe("ReportForm", () => {
  it("suggests public-health positions but accepts any typed title", async () => {
    setup();
    const position = screen.getByLabelText(/ตำแหน่งงาน/);
    expect(position).toHaveAttribute("list", "position-options");
    expect(document.querySelectorAll("#position-options option").length).toBeGreaterThan(10);
    await userEvent.type(position, "ตำแหน่งอื่น");
    expect(position).toHaveValue("ตำแหน่งอื่น");
  });

  it("prefills details from the topic", () => {
    setup({ topicTitle: "ขอ Authen Code ไม่ได้" });
    expect(screen.getByLabelText(/^รายละเอียดปัญหา/)).toHaveValue("[หัวข้อ] ขอ Authen Code ไม่ได้\n");
  });

  it("prefills details from a search that found nothing", () => {
    setup({ searchQuery: "  จอฟ้า   ตอนเปิดโปรแกรม " });
    expect(screen.getByLabelText(/^รายละเอียดปัญหา/)).toHaveValue(
      "[ค้นหาแล้วไม่พบ] จอฟ้า ตอนเปิดโปรแกรม\n",
    );
  });

  it("keeps recent reports on this device only when remembering, and clears them when unticked", async () => {
    setup();
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "เครื่องค้าง");
    // Not remembering: nothing is kept.
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("region", { name: /เรื่องที่เคยแจ้ง/ })).toBeNull();

    const remember = screen.getByLabelText(/จำข้อมูลผู้แจ้งไว้ในเครื่องนี้/);
    await userEvent.click(remember);
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    const saved = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY)!);
    expect(saved).toHaveLength(1);
    expect(saved[0].message).toContain("เครื่องค้าง");
    const history = screen.getByRole("region", { name: /เรื่องที่เคยแจ้ง/ });
    expect(history).toHaveTextContent("เครื่องค้าง");

    writeText.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "คัดลอกอีกครั้ง" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("เครื่องค้าง"));

    await userEvent.click(remember);
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("region", { name: /เรื่องที่เคยแจ้ง/ })).toBeNull();
  });

  it("shows a live draft of the message while typing, without a copy button", async () => {
    setup({ topicTitle: "พิมพ์สติกเกอร์ยาไม่ออก" });
    const draft = screen.getByTestId("report-draft");
    expect(draft).toHaveTextContent("ชื่อ - สกุล ผู้แจ้ง: …");
    await userEvent.type(screen.getByLabelText(/ชื่อ - สกุล ผู้แจ้ง/), "สมใจ");
    expect(screen.getByTestId("report-draft")).toHaveTextContent("ชื่อ - สกุล ผู้แจ้ง: สมใจ");
    expect(screen.queryByRole("button", { name: "คัดลอกข้อความ" })).toBeNull();
  });

  it("shows field errors without losing typed input", async () => {
    setup();
    await userEvent.type(screen.getByLabelText(/รหัสหน่วยงาน 5 หลัก/), "123");
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    const unit = screen.getByLabelText(/รหัสหน่วยงาน 5 หลัก/);
    expect(unit).toHaveValue("123");
    expect(unit).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("รหัสหน่วยงานต้องเป็นตัวเลข 5 หลัก")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("กรุณาตรวจสอบ");
    expect(screen.getByLabelText(/ชื่อ - สกุล ผู้แจ้ง/)).toHaveFocus();
  });

  it("generates the standard message and copies it", async () => {
    setup({ topicTitle: "พิมพ์สติกเกอร์ยาไม่ออก" });
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "เครื่องไม่ตอบสนอง");
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    const preview = screen.getByTestId("report-message");
    expect(preview).toHaveTextContent("ชื่อ - สกุล ผู้แจ้ง: สมใจ ใจดี");
    expect(preview).toHaveTextContent("รหัสหน่วยงาน 5 หลัก : 03562");
    expect(preview).toHaveTextContent("อีเมล : -");
    await userEvent.click(screen.getByRole("button", { name: "คัดลอกข้อความ" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("[หัวข้อ] พิมพ์สติกเกอร์ยาไม่ออก"));
    // Copied once when LINE opened, and again by the copy button.
    expect(writeText).toHaveBeenCalledTimes(2);
    expect((await screen.findAllByText("คัดลอกแล้ว")).length).toBeGreaterThan(0);
  });

  it("sending a report started from a topic logs it once with that topicId", async () => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
    setup({ topicTitle: "พิมพ์สติกเกอร์ยาไม่ออก", topicId: "b-print" });
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "เครื่องไม่ตอบสนอง");
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    const reports = () =>
      sendBeacon.mock.calls.filter(([, b]) => JSON.parse(b as string).kind === "report");
    expect(reports()).toHaveLength(1);
    expect(JSON.parse(reports()[0]![1] as string)).toMatchObject({
      kind: "report",
      channel: "line",
      topicId: "b-print",
    });
    await userEvent.click(screen.getByRole("button", { name: "คัดลอกข้อความ" }));
    expect(reports()).toHaveLength(1); // one log per finished message
  });

  async function sendToLine() {
    setup();
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "เครื่องไม่ตอบสนอง");
    expect(screen.queryByText("เปิด LINE พร้อมข้อความแล้ว ✓")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: SEND }));
  }

  it("one click on a PC opens the LINE app chat (line://ti/p/), copies the message, and shows the PC steps", async () => {
    await sendToLine();
    const [url, target] = open.mock.calls[0]!;
    expect(target).toBe("_self");
    expect(url).toBe("line://ti/p/%40977tcqko");
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("เครื่องไม่ตอบสนอง"));
    expect(await screen.findByText("เปิด LINE พร้อมข้อความแล้ว ✓")).toBeInTheDocument();
    expect(screen.getByTestId("report-message")).toHaveTextContent("เครื่องไม่ตอบสนอง");
    expect(screen.getByText(/คลิกช่องพิมพ์ แล้วกด Ctrl \+ V/)).toBeInTheDocument();
    expect(screen.getByText(/Always allow/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "หรือกดเพิ่มเพื่อนที่นี่" })).toHaveAttribute(
      "href",
      "https://line.me/R/ti/p/%40977tcqko",
    );
    // The green button in the preview can open LINE again.
    await userEvent.click(screen.getByRole("link", { name: /เปิด LINE พร้อมข้อความ/ }));
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("one click on a phone opens the line.me link (which hands off to the LINE app)", async () => {
    const ua = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone)");
    await sendToLine();
    expect(String(open.mock.calls[0]![0]).startsWith("https://line.me/R/oaMessage/")).toBe(true);
    expect(decodeURIComponent(String(open.mock.calls[0]![0]).split("?")[1]!)).toContain(
      "เครื่องไม่ตอบสนอง",
    );
    expect(open.mock.calls[0]![1]).toBe("_blank");
    // On a phone the message is already in the chat's input box.
    expect(await screen.findByText(/ข้อความอยู่ในช่องพิมพ์แล้ว/)).toBeInTheDocument();
    ua.mockRestore();
  });

  it("does not open LINE while required fields are missing", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    expect(open).not.toHaveBeenCalled();
  });

  it("fills the unit name from a 5-digit unit code, keeping it editable", async () => {
    const unit = {
      code: "06157",
      name: "รพ.สต.บ้านดอนธรรม",
      tambon: "ใหม่พัฒนา",
      amphoe: "เกาะคา",
      province: "ลำปาง",
      active: true,
    };
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/06157")
        ? Response.json(unit)
        : Response.json({ error: "not_found" }, { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    setup();
    await userEvent.type(screen.getByLabelText(/รหัสหน่วยงาน 5 หลัก/), "06157");
    expect(await screen.findByText(/พบหน่วยงาน/)).toBeInTheDocument();
    expect(screen.getByText(/อ.เกาะคา จ.ลำปาง/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^ชื่อหน่วยงาน/)).toHaveValue("รพ.สต.บ้านดอนธรรม");
    expect(fetchMock).toHaveBeenCalledWith("/api/units/06157");

    const code = screen.getByLabelText(/รหัสหน่วยงาน 5 หลัก/);
    // Removing the code removes the name we filled in.
    await userEvent.clear(code);
    expect(screen.getByLabelText(/^ชื่อหน่วยงาน/)).toHaveValue("");

    await userEvent.type(code, "99998");
    expect(await screen.findByText(/ไม่พบรหัสนี้/)).toBeInTheDocument();

    // A name the caller typed is never cleared.
    await userEvent.type(screen.getByLabelText(/^ชื่อหน่วยงาน/), "พิมพ์เอง");
    await userEvent.clear(code);
    expect(screen.getByLabelText(/^ชื่อหน่วยงาน/)).toHaveValue("พิมพ์เอง");
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  });

  it("remembers reporter fields (not details) only when ticked", async () => {
    setup();
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "ลับ");
    await userEvent.click(screen.getByLabelText(/จำข้อมูลผู้แจ้งไว้ในเครื่องนี้/));
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    const saved = JSON.parse(localStorage.getItem(REPORTER_STORAGE_KEY)!);
    expect(saved).toMatchObject({ fullName: "สมใจ ใจดี", unitCode: "03562" });
    expect(saved.details).toBeUndefined();
  });

  it("restores remembered reporter fields and forgets them when unticked", async () => {
    localStorage.setItem(
      REPORTER_STORAGE_KEY,
      JSON.stringify({
        fullName: "จำไว้",
        position: "",
        unitCode: "",
        unitName: "",
        phone: "",
        email: "",
        anydesk: "",
      }),
    );
    setup();
    expect(screen.getByLabelText(/ชื่อ - สกุล ผู้แจ้ง/)).toHaveValue("จำไว้");
    const remember = screen.getByLabelText(/จำข้อมูลผู้แจ้งไว้ในเครื่องนี้/);
    expect(remember).toBeChecked();
    await userEvent.click(remember);
    expect(localStorage.getItem(REPORTER_STORAGE_KEY)).toBeNull();
  });

  it("selects the message for manual copy when the clipboard is blocked", async () => {
    // Blocked both when LINE opens and when the copy button is pressed.
    writeText.mockRejectedValueOnce(new Error("denied")).mockRejectedValueOnce(new Error("denied"));
    setup();
    await fillReporter();
    await userEvent.type(screen.getByLabelText(/^รายละเอียดปัญหา/), "x");
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    await userEvent.click(screen.getByRole("button", { name: "คัดลอกข้อความ" }));
    expect((await screen.findAllByText(/เลือกข้อความไว้ให้แล้ว/)).length).toBeGreaterThan(0);
    expect(window.getSelection()?.toString()).toContain("ชื่อ - สกุล ผู้แจ้ง");
  });
});
