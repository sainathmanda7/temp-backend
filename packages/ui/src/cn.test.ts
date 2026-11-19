import { cn } from "./cn";

describe("cn", () => {
  it("lets later classes override earlier ones", () => {
    expect(cn("px-5 pt-3", "px-0")).toBe("pt-3 px-0");
    expect(cn("text-ink", "text-bad")).toBe("text-bad");
  });
  it("keeps a colour and a size that look alike", () => {
    expect(cn("text-[13px] text-ink")).toBe("text-[13px] text-ink");
    expect(cn("font-display font-semibold")).toBe("font-display font-semibold");
  });
});
