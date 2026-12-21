/**
 * Lead Reasons (CLUBS-112, ADR 0013): the two things a club does before any
 * shot that go with our results, shown first under Analysis's "Why we win,
 * why we lose". Each is our Win % in the Matches it went well against the
 * Matches it went badly, which says more than two averages a point apart.
 * A pattern in the Matches so far, not proof: the page says so. Pure.
 */
import { per90, percentage } from "./formulas";
import {
  type ClubMatchDetail,
  MIN_SPLIT_MATCHES,
  SMALL_SAMPLE_MATCHES,
  type SplitMatch,
} from "./outcome-split";

/**
 * Winning the ball back this often per 90 is a lot, and under `FEW_WON_BACK`
 * is little: about the top and bottom third of our Matches when the pattern
 * was tested (ADR 0013).
 */
export const MANY_WON_BACK = 10;
export const FEW_WON_BACK = 8;

/** A Rage Quit sooner than this says too little about how either club played. */
export const MIN_REASON_SECONDS = 20 * 60;

/** Our record in the Matches on one side of a Lead Reason. */
export interface ReasonRecord {
  played: number;
  wins: number;
  winPercentage: number;
}

export interface LeadReason {
  id: "one-on-ones" | "won-back";
  /** The Matches in which it went well. */
  good: ReasonRecord;
  /** The Matches in which it went badly. */
  bad: ReasonRecord;
  /** Either side has fewer than `SMALL_SAMPLE_MATCHES` Matches. */
  smallSample: boolean;
}

type Side = "good" | "bad";

/** The share of a club's one-on-ones it won: a defender beaten, not the ball lost. */
function oneOnOneShare({
  defendersBeaten,
  ballLost,
}: ClubMatchDetail): number | null {
  return percentage(defendersBeaten, defendersBeaten + ballLost);
}

/** Which side of each Lead Reason a Match falls on; null for neither. */
const SIDE_OF: Record<LeadReason["id"], (match: SplitMatch) => Side | null> = {
  "one-on-ones": ({ ours, opponent }) => {
    if (!ours?.detail || !opponent?.detail) return null;
    const own = oneOnOneShare(ours.detail);
    const theirs = oneOnOneShare(opponent.detail);
    if (own === null || theirs === null || own === theirs) return null;
    return own > theirs ? "good" : "bad";
  },
  "won-back": ({ ours, secondsPlayed }) => {
    if (!ours?.detail) return null;
    const wonBack = per90(ours.detail.wonBack, secondsPlayed);
    if (wonBack === null) return null;
    if (wonBack >= MANY_WON_BACK) return "good";
    return wonBack < FEW_WON_BACK ? "bad" : null;
  },
};

function recordOf(matches: readonly SplitMatch[]): ReasonRecord {
  const wins = matches.filter((m) => m.outcome === "W").length;
  return {
    played: matches.length,
    wins,
    winPercentage: percentage(wins, matches.length) ?? 0,
  };
}

/** The Lead Reasons with `MIN_SPLIT_MATCHES` Matches on both sides, in page order. */
export function leadReasons(matches: readonly SplitMatch[]): LeadReason[] {
  const long = matches.filter((m) => m.secondsPlayed >= MIN_REASON_SECONDS);
  return (["one-on-ones", "won-back"] as const).flatMap((id) => {
    const on = (side: Side) =>
      recordOf(long.filter((m) => SIDE_OF[id](m) === side));
    const good = on("good");
    const bad = on("bad");
    const fewest = Math.min(good.played, bad.played);
    if (fewest < MIN_SPLIT_MATCHES) return [];
    return [{ id, good, bad, smallSample: fewest < SMALL_SAMPLE_MATCHES }];
  });
}
