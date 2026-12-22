import type { ReactNode } from "react";

import { NO_VALUE } from "~/lib/number-format";

/** Good and bad are for us; `plain` only describes; `other` is what it is set against. */
export type VersusTone = "good" | "bad" | "plain" | "other";

const FILL: Record<VersusTone, string> = {
  good: "bg-rave",
  bad: "bg-loss",
  plain: "bg-sound-300",
  other: "bg-shale-600",
};

export type VersusBar = {
  /** Who or what the bar is: a squad member, "Typical forward". */
  label: string;
  value: number | null;
  /** The figure as shown. */
  text: string;
  /** After the figure, quieter: "of 40". */
  note?: string;
  tone: VersusTone;
};

export type VersusRow = {
  id: string;
  /** Sentence case: "Defenders beaten". */
  title: string;
  /** What the figure means, as the row's tooltip. */
  description?: string;
  /** Beside the title: a `StandingWord` or a `SmallSampleTag`. */
  aside?: ReactNode;
  bars: readonly VersusBar[];
};

type VersusBarsProps = {
  /** Names the list for screen readers. */
  label: string;
  rows: readonly VersusRow[];
  /** What a full bar is, e.g. 100 for shares; by default each row's biggest figure, and no bar for a figure on its own. */
  max?: number;
};

/**
 * Figures set side by side (CLUBS-115): each row is a stat, with one bar for
 * the squad member and one for what they are set against, both named and both
 * with their figure, so nothing has to be looked up in a key.
 */
export function VersusBars({ label, rows, max }: VersusBarsProps) {
  return (
    <ul
      aria-label={label}
      // One grid for every row, so all the bars are drawn to the same width.
      className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] divide-y divide-shale-700 border-shale-600 border-t sm:grid-cols-[9rem_minmax(0,1fr)_auto]"
    >
      {rows.map(({ id, title, description, aside, bars }) => {
        const full = max ?? fullBar(bars);
        return (
          <li
            key={id}
            title={description}
            data-versus={id}
            className="col-span-full grid grid-cols-subgrid py-4"
          >
            <p className="col-span-full mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-semibold">
              {title}
              {aside}
            </p>
            {bars.map((bar, i) => (
              <p
                key={bar.label}
                className="col-span-full grid grid-cols-subgrid items-center gap-x-3 py-0.5 text-sm"
              >
                <span
                  className={`wrap-anywhere leading-tight ${i === 0 ? "text-ink" : "text-ink-soft"}`}
                >
                  {bar.label}
                </span>
                <span aria-hidden className="h-3.5">
                  <span
                    className={`block h-full ${FILL[bar.tone]}`}
                    style={{ width: `${barWidth(bar.value, full)}%` }}
                  />
                </span>
                <span className="min-w-14 text-right text-base tabular">
                  <span
                    className={i === 0 ? "font-bold text-ink" : "text-ink-soft"}
                  >
                    {bar.value === null ? NO_VALUE : bar.text}
                  </span>
                  {bar.note && (
                    <span className="text-ink-muted"> {bar.note}</span>
                  )}
                </span>
              </p>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The row's biggest figure, or 0 (so no bar at all) for a figure on its own:
 * a bar with nothing beside it would always be full, whatever it was.
 */
function fullBar(bars: readonly VersusBar[]): number {
  return bars.length > 1 ? Math.max(...bars.map((bar) => bar.value ?? 0)) : 0;
}

function barWidth(value: number | null, full: number): number {
  return value === null || full <= 0 ? 0 : Math.min(100, (value / full) * 100);
}
