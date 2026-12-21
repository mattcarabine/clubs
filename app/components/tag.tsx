import type { ReactNode } from "react";

type TagProps = {
  children: ReactNode;
  /** `label` names a factor or stat; `warning` flags a caveat such as "Small sample". */
  tone?: "label" | "warning";
};

const TONE = {
  label: "bg-shale-800 text-ink-soft",
  warning: "bg-shale-700 text-ink",
} as const;

/** A small tag beside a finding: its factor or stat, or a caveat. */
export function Tag({ children, tone = "label" }: TagProps) {
  return (
    <span
      className={`inline-block whitespace-nowrap px-1.5 py-0.5 font-semibold text-xs leading-tight ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}

/** Says in words that a figure rests on few Matches or Appearances. */
export function SmallSampleTag() {
  return <Tag tone="warning">Small sample</Tag>;
}

/** Says in words that a Win Chance comes from the Elo-style estimate, not a fit to our results. */
export function EstimateTag() {
  return <Tag tone="warning">Estimate</Tag>;
}
