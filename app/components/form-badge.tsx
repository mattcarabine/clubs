import { FORM_STATUS_LABEL, type FormStatus } from "~/lib/domain";

type FormBadgeProps = {
  status: FormStatus;
  /** What it compares, shown as the tooltip: "Last 5: 8.1 avg vs 7.3 usual". */
  detail: string;
  /** On phones, just the arrow, so a pinned table column stays narrow. */
  compact?: boolean;
};

const STYLE: Record<FormStatus, { colour: string; arrow: string }> = {
  hot: { colour: "bg-rave", arrow: "▲" },
  cold: { colour: "bg-cold", arrow: "▼" },
};

/**
 * Hot form or Cold form (CLUBS-40): a small square badge with an arrow and the
 * word, never colour alone. The comparison behind it is the tooltip and is
 * read out after the word.
 */
export function FormBadge({ status, detail, compact = false }: FormBadgeProps) {
  const { colour, arrow } = STYLE[status];
  const label = FORM_STATUS_LABEL[status];
  return (
    <span
      title={detail}
      className={`relative inline-flex h-5 shrink-0 items-center gap-1 px-1.5 font-semibold text-shale-950 text-xs leading-none ${colour}`}
    >
      <span aria-hidden className="text-[0.625rem]">
        {arrow}
      </span>
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>
        {label}
      </span>
      <span className="sr-only">: {detail}</span>
    </span>
  );
}
