import type { Outcome } from "~/lib/domain";

/**
 * A result's fill (ADR 0014): green for a Win and nothing else, with the
 * other two told apart by the rule along their foot. Set the rule's
 * thickness beside it (`border-b-[3px]`), and always say the result in words
 * too.
 */
export const OUTCOME_FILL: Record<Outcome, string> = {
  W: "border-win bg-win text-shale-950",
  D: "border-draw bg-shale-800 text-ink",
  L: "border-loss bg-shale-800 text-ink",
};
