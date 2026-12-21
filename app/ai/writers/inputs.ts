/** Prompt input shapes shared by the writers. */
import { jobLabel, type Outcome } from "~/lib/domain";
import { formatDecimal, formatPercentage } from "~/lib/number-format";
import {
  type AppearanceStats,
  ballLost,
  ballWon,
  type EventCounts,
  isPlayedAppearance,
  type MatchAppearance,
  type PlayerTotals,
  quitBy,
  weQuit,
} from "~/stats";

import { promptClub, promptName } from "../sanitise";

/** How Our Club is named in prompts, as in the house style. */
export const OUR_CLUB = "A Bloo Bloo";

/** One Appearance's stats, from minutes played on, as a prompt shows them. */
export function appearanceStatsInput(
  a: Omit<AppearanceStats, "positionGroup">,
) {
  return {
    minutes: Math.round(a.secondsPlayed / 60),
    goals: a.goals,
    assists: a.assists,
    shots: a.shots,
    passes: `${a.passesMade}/${a.passAttempts}`,
    tackles: `${a.tacklesMade}/${a.tackleAttempts}`,
    rating: formatDecimal(a.rating),
    manOfTheMatch: a.manOfTheMatch,
    ...(a.saves > 0 && { saves: a.saves }),
    ...(a.redCards > 0 && { redCards: a.redCards }),
  };
}

/** The one line that adds every job up (ADR 0011): no rates or ratings, which mean different things in each. */
export function overallInput(
  totals: Pick<
    PlayerTotals,
    "appearances" | "goals" | "assists" | "manOfTheMatch"
  >,
) {
  return {
    appearances: totals.appearances,
    goals: totals.goals,
    assists: totals.assists,
    manOfTheMatch: totals.manOfTheMatch,
  };
}

/** The finer counts of one Appearance, from its Match Events (CLUBS-94). */
function detailInput(counts: EventCounts) {
  return {
    shotsOnTarget: counts.shotsOnTarget,
    throughBalls: counts.throughBalls,
    dribbles: counts.dribbles,
    ballWon: ballWon(counts),
    interceptions: counts.interceptions,
    ballLost: ballLost(counts),
    foulsConceded: counts.foulsConceded,
    ...(counts.yellowCards > 0 && { yellowCards: counts.yellowCards }),
  };
}

/** The Match fields a result needs. */
export interface ResultFields {
  goalsFor: number;
  goalsAgainst: number;
  outcome: Outcome;
  dnf: boolean;
  opponent: { name: string };
}

/**
 * A Match's result as every prompt gives it (CLUBS-48): the score winner
 * first with who won it, so a defeat is never written our way round, and
 * for a DNF who quit (`quitBy`) rather than the label, with the score as it
 * stood and who led.
 */
export function resultInput(match: ResultFields) {
  const high = Math.max(match.goalsFor, match.goalsAgainst);
  const low = Math.min(match.goalsFor, match.goalsAgainst);
  const opponent = promptName(match.opponent.name);
  const winner = { W: OUR_CLUB, L: opponent, D: null }[match.outcome];
  let score = winner ? `${high}-${low} to ${winner}` : `${high}-${low} draw`;
  if (match.dnf) {
    // The score when it stopped (CLUBS-87): the side EA gave the Match to
    // may have been level or behind, so say who led, not who won.
    const leader =
      match.goalsFor === match.goalsAgainst
        ? null
        : match.goalsFor > match.goalsAgainst
          ? OUR_CLUB
          : opponent;
    score = leader
      ? `${high}-${low} to ${leader} when it ended`
      : `${high}-${low}, level when it ended`;
  }
  return {
    opponent,
    score,
    ourGoals: match.goalsFor,
    theirGoals: match.goalsAgainst,
    result: { W: "we won", D: "a draw", L: "we lost" }[match.outcome],
    ...(match.dnf && { quitBy: quitBy(match) }),
  };
}

/**
 * Both line-ups with EA's data gaps taken out (`~/stats` counted.ts): a
 * player who dropped out (no minutes, a 3.0) is named in `droppedOut`
 * without stats. Our side of a DNF we quit has its stats like any other
 * (CLUBS-91): the Poll restores what EA wipes, bar tackles and saves. A
 * player read with their Match Events carries the finer counts as `detail`.
 * `endedAtMinute` is when a DNF stopped.
 */
export function lineupInput(
  match: ResultFields & { appearances: readonly MatchAppearance[] },
) {
  const played = match.appearances.filter(isPlayedAppearance);
  const who = (a: MatchAppearance) => ({
    club: promptClub(a.isOurClub, match.opponent.name),
    name: promptName(a.name),
  });
  const statsFor = (a: MatchAppearance) => ({
    ...who(a),
    job: jobLabel(a.job),
    ...appearanceStatsInput(a),
    ...(a.detail && { detail: detailInput(a.detail) }),
  });
  const droppedOut = match.appearances
    .filter((a) => !isPlayedAppearance(a))
    .map(who);
  return {
    ...(match.dnf && { endedAtMinute: endMinute(played) }),
    appearances: played.map(statsFor),
    ...(droppedOut.length > 0 && { droppedOut }),
  };
}

/**
 * Whether a Match's stats have gaps: a player who dropped out, or a DNF we
 * quit, where the tackles and saves of whoever left are still zeroed
 * (`ProseContext.dataGaps`).
 */
export function hasDataGaps(
  match: ResultFields & { appearances: readonly MatchAppearance[] },
): boolean {
  return weQuit(match) || !match.appearances.every(isPlayedAppearance);
}

/**
 * A sentence from `~/stats` with its site labels in football words, so the
 * model isn't handed the labels the house style keeps out of prose.
 */
export function proseLabels(text: string): string {
  return text
    .replace(/\bDropped Points\b/g, "draws and defeats")
    .replace(/\bSquad Members\b/g, "players")
    .replace(/\bSquad Member\b/g, "player");
}

/**
 * The prompt context that shows a writer its recent pieces of one kind,
 * under `recentWriting` (HOUSE_STYLE); nothing when there are none.
 */
export function recentWritingContext(
  name: string,
  pieces: readonly string[],
): { context?: { recentWriting: Record<string, readonly string[]> } } {
  return pieces.length > 0
    ? { context: { recentWriting: { [name]: pieces } } }
    : {};
}

const DAY_MS = 86_400_000;

/** Days from one moment to a later one, e.g. `ProseContext.trackedDays`. */
export function daysBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / DAY_MS;
}

/** The minute a Match stopped: its longest Appearance. */
function endMinute(appearances: readonly MatchAppearance[]): number {
  return Math.round(
    Math.max(0, ...appearances.map((a) => a.secondsPlayed)) / 60,
  );
}

/** A Squad Member's totals, as every writer hands them over. */
export function totalsInput(totals: PlayerTotals) {
  return {
    appearances: totals.appearances,
    minutes: totals.minutes,
    goals: totals.goals,
    assists: totals.assists,
    shots: totals.shots,
    averageRating: formatDecimal(totals.averageRating),
    manOfTheMatch: totals.manOfTheMatch,
    passPercentage: formatPercentage(totals.passPercentage),
    tacklePercentage: formatPercentage(totals.tacklePercentage),
    goalsPer90: formatDecimal(totals.goalsPer90, 2),
    assistsPer90: formatDecimal(totals.assistsPer90, 2),
    shotsPer90: formatDecimal(totals.shotsPer90, 2),
  };
}
