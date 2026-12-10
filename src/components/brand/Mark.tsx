/**
 * The AID-Lab mark: ∴ ("therefore") held in brackets.
 *
 * Brackets are machine syntax: a record, an array, an annotation. ∴ is the
 * oldest notation for a conclusion drawn from premises, and three points are
 * the smallest network that isn't a line. The conclusion (top) is the accent;
 * the two premises it rests on are ink. See docs/brand.md for construction.
 *
 * Drawn on a 24-unit grid: 2-unit strokes, 3-unit points, 4-unit bracket arms.
 */
export function Mark({
  size = 24,
  title = "AID-Lab",
  mono = false,
  className = "",
}: {
  size?: number;
  title?: string | null;
  /** One color, for places the accent can't go (favicons on dark tabs, print). */
  mono?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title ?? undefined}
      className={className}
    >
      <path
        d="M6 3H2v18h4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
      <path
        d="M18 3h4v18h-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
      />
      <circle cx="12" cy="8" r="1.75" fill={mono ? "currentColor" : "var(--color-signal)"} />
      <circle cx="8" cy="15.5" r="1.75" fill="currentColor" />
      <circle cx="16" cy="15.5" r="1.75" fill="currentColor" />
    </svg>
  );
}

/** "AID—LAB": the mark's brackets set the rhythm; the dash is a measured gap. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-ink ${className}`}>
      <Mark size={22} title={null} />
      <span className="font-sans text-[0.95rem] font-semibold tracking-[0.14em]">
        AID
        <span
          className="mx-[0.2em] inline-block h-[2px] w-[0.7em] translate-y-[-0.28em] bg-signal align-middle"
          aria-hidden
        />
        <span className="sr-only">-</span>LAB
      </span>
    </span>
  );
}
