import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our custom theme names, otherwise it can't tell
 * that `text-ink` is a colour and `text-[13px]` is a size (and would drop one).
 */
const COLORS = [
  "paper",
  "linen",
  "card",
  "sand",
  "sand-strong",
  "line-input",
  "ink",
  "muted",
  "walnut",
  "walnut-hover",
  "walnut-ink",
  "clay",
  "clay-soft",
  "sage",
  "ok",
  "ok-bg",
  "warn",
  "warn-bg",
  "bad",
  "bad-bg",
  "info",
  "info-bg",
  "white",
  "black",
  "transparent",
  "current",
];

const merge = extendTailwindMerge({
  override: {
    theme: {
      color: COLORS,
      font: ["display", "sans", "mono"],
      shadow: ["pop"],
      radius: ["sm", "md", "lg", "full"],
    },
  },
});

/** Join class names; when two conflict (px-5 vs px-0), the later one wins. */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
