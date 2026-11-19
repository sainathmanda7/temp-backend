import { cn } from "./cn";
import { initials } from "./format";

/**
 * Product thumbnail. Until real images come from object storage, each product
 * has a swatch colour with a soft woven texture. Decorative: the product name
 * is always written next to it, so screen readers skip it.
 */
export function ProductThumb({ swatch, size = 36 }: { swatch: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 rounded-md border border-black/5"
      style={{
        width: size,
        height: size,
        backgroundColor: swatch,
        backgroundImage:
          "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.12) 0 2px, transparent 2px 6px), linear-gradient(160deg, rgb(255 255 255 / 0.25), rgb(0 0 0 / 0.12))",
      }}
    />
  );
}

export function Avatar({ name, size = 30, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-md bg-clay-soft font-semibold text-walnut", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}
