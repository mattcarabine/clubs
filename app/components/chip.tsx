import type { ComponentProps, ReactNode } from "react";

/**
 * The look of a toggle: what is chosen is brighter, on a white rule. A button
 * that does something, rather than showing what is chosen, is a
 * `buttonClassName`.
 */
export function chipClassName(pressed: boolean): string {
  return [
    "min-h-10 shrink-0 whitespace-nowrap border-b-2 px-3.5 font-semibold text-base transition-colors",
    // The FilterBar's rail would cut off an outer focus ring, so draw it inside.
    "focus-visible:-outline-offset-4",
    "disabled:cursor-not-allowed",
    pressed
      ? "border-ink bg-shale-800 text-ink"
      : "border-transparent bg-shale-900 text-ink-muted hover:bg-shale-800 hover:text-ink",
  ].join(" ");
}

type ChipProps = Pick<
  ComponentProps<"button">,
  "disabled" | "title" | "aria-expanded" | "aria-controls"
> & {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
};

/** A toggle button, e.g. a filter. */
export function Chip({ pressed, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={chipClassName(pressed)}
      {...props}
    />
  );
}

type ChipGroupProps = {
  /** The group's legend, which also names it for screen readers. */
  label: string;
  /** For chips that explain themselves, e.g. "League" and "Playoff". */
  hideLabel?: boolean;
  children: ReactNode;
};

/** A labelled row of chips: one filter in the FilterBar, or a control beside it. */
export function ChipGroup({ label, hideLabel, children }: ChipGroupProps) {
  return (
    <fieldset className="relative shrink-0 sm:min-w-0 sm:shrink">
      <legend
        className={
          hideLabel
            ? "sr-only"
            : "mb-1.5 whitespace-nowrap text-ink-muted text-sm"
        }
      >
        {label}
      </legend>
      {/* Relative, so sr-only text inside stays within the scrolling rail. */}
      <div className="relative flex gap-1 sm:flex-wrap">{children}</div>
    </fieldset>
  );
}
