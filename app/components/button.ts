/** What a button that does something looks like, for buttons and links alike. */
const BUTTON_FILL = {
  /** The one thing to do next: Apply, Done, Compare. */
  primary: "bg-ink text-shale-950 hover:bg-ink-soft",
  quiet: "bg-shale-800 text-ink hover:bg-shale-700",
} as const;

/**
 * The button look. A toggle that shows what is chosen is a `Chip` instead:
 * neither uses green, which on this site means a good result.
 */
export function buttonClassName(
  kind: keyof typeof BUTTON_FILL = "quiet",
): string {
  return [
    "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-4 font-semibold text-base transition-colors",
    "disabled:cursor-not-allowed disabled:bg-shale-800 disabled:text-ink-muted",
    BUTTON_FILL[kind],
  ].join(" ");
}
