// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TopicImages } from "@/components/features/topic/topic-images";
import { SymptomImage } from "@/components/features/topic/symptom-image";

const IMAGES = [
  { kind: "image" as const, label: "หน้าจอแรก", url: "https://img.example/a.png" },
  { kind: "image" as const, label: "หน้าจอที่สอง", url: "https://img.example/b.png" },
];

const viewer = () => screen.queryByRole("dialog", { name: "ดูรูปขนาดใหญ่" });

describe("image viewer (same page, no new tab)", () => {
  it("opens the picture big on the same page and closes with the ปิด button", async () => {
    render(<TopicImages images={IMAGES} />);
    await userEvent.click(screen.getByRole("img", { name: "หน้าจอแรก" }));
    const dialog = viewer();
    expect(dialog).not.toBeNull();
    expect(dialog!.querySelector("img")).toHaveAttribute("src", "https://img.example/a.png");
    expect(screen.getByRole("button", { name: "ปิด" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");
    await userEvent.click(screen.getByRole("button", { name: "ปิด" }));
    expect(viewer()).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes with Esc", async () => {
    render(<TopicImages images={IMAGES} />);
    await userEvent.click(screen.getByRole("img", { name: "หน้าจอแรก" }));
    await userEvent.keyboard("{Escape}");
    expect(viewer()).toBeNull();
  });

  it("zooms with the ขยาย / ย่อ buttons (no magnifier)", async () => {
    render(<TopicImages images={IMAGES} />);
    await userEvent.click(screen.getByRole("img", { name: "หน้าจอแรก" }));
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ย่อ" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "ขยาย" }));
    expect(screen.getByText("150%")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "ขยาย" }));
    expect(screen.getByText("200%")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "ย่อ" }));
    expect(screen.getByText("150%")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "พอดีจอ" }));
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("moves between pictures with the arrows and shows which one", async () => {
    render(<TopicImages images={IMAGES} />);
    await userEvent.click(screen.getByRole("img", { name: "หน้าจอแรก" }));
    expect(screen.getByText("รูปที่ 1 / 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "รูปถัดไป" }));
    expect(screen.getByText("รูปที่ 2 / 2")).toBeInTheDocument();
    expect(viewer()!.querySelector("img")).toHaveAttribute("src", "https://img.example/b.png");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByText("รูปที่ 1 / 2")).toBeInTheDocument();
  });

  it("the symptom screenshot opens in the viewer too, without arrows for one picture", async () => {
    render(
      <SymptomImage image={{ url: "https://img.example/s.png", caption: "จอขาว" }} title="t" />,
    );
    await userEvent.click(screen.getByRole("img", { name: "จอขาว" }));
    expect(viewer()).not.toBeNull();
    expect(screen.queryByRole("button", { name: "รูปถัดไป" })).toBeNull();
  });

  it("Ctrl+click keeps the browser's open-in-new-tab behaviour", async () => {
    render(<TopicImages images={IMAGES} />);
    const user = userEvent.setup();
    await user.keyboard("{Control>}");
    await user.click(screen.getByRole("img", { name: "หน้าจอแรก" }));
    await user.keyboard("{/Control}");
    expect(viewer()).toBeNull();
  });
});
