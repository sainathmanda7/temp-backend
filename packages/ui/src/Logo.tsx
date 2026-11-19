/** Temporary wordmark until a real logo exists: a stylised "m" on a walnut tile. */
export function Logo({ compact = false, size = 24 }: { compact?: boolean; size?: number }) {
  return (
    <span
      className="inline-flex items-center gap-2 text-ink"
      aria-label={compact ? "myntup" : undefined}
      role={compact ? "img" : undefined}
    >
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect x="2" y="2" width="28" height="28" rx="8" fill="var(--walnut)" />
        <path
          d="M9 21v-7.5a2.5 2.5 0 0 1 5 0V21m0-7.5a2.5 2.5 0 0 1 5 0V21m0-7.5a2.5 2.5 0 0 1 5 0V21"
          fill="none"
          stroke="var(--walnut-ink)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {compact ? null : <span className="font-display text-[19px] font-bold tracking-[-0.03em]">myntup</span>}
    </span>
  );
}
