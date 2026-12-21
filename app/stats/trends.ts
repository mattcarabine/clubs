/**
 * Line-up records and the Skill Rating history (CLUBS-13): pure roll-ups the
 * Analysis page shows.
 */
import { type SnapshotPoint, snapshotNumber } from "./snapshots";
import { groupBy, type RecordInput, summariseRecord } from "./summaries";

/** The fields of an Appearance for Our Club that line-ups need. */
export interface LineupAppearance extends RecordInput {
  matchId: string;
  playerId: string;
  name: string;
  /** `SquadAppearance.teammateDroppedOut`: who played the Match is not known. */
  teammateDroppedOut: boolean;
}

/** One set of Squad Members who played together, and how they got on. */
export interface LineupRecord {
  /** The sorted player IDs, joined: stable across name changes. */
  key: string;
  /** Names in alphabetical order. */
  names: string[];
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalDifference: number;
  winPercentage: number | null;
}

/** Line-ups need this many Matches together before they are shown. */
export const MIN_LINEUP_MATCHES = 3;

/**
 * Groups Our Club's Appearances by Match, then Matches by the exact set of
 * Squad Members who played, keeping sets with at least `minMatches` Matches.
 * A Match a teammate dropped out of is in none (CLUBS-103). Most Matches
 * first, then best win %.
 */
export function lineupRecords(
  appearances: readonly LineupAppearance[],
  minMatches = MIN_LINEUP_MATCHES,
): LineupRecord[] {
  const whole = appearances.filter((a) => !a.teammateDroppedOut);
  const lineups = [...groupBy(whole, (a) => a.matchId).values()].map((apps) => {
    const players = [...apps].sort((a, b) =>
      a.playerId.localeCompare(b.playerId),
    );
    return {
      key: players.map((p) => p.playerId).join("+"),
      names: players.map((p) => p.name),
      match: apps[0],
    };
  });

  return [...groupBy(lineups, (l) => l.key).entries()]
    .filter(([, matches]) => matches.length >= minMatches)
    .map(([key, matches]): LineupRecord => {
      const record = summariseRecord(matches.map((l) => l.match));
      return {
        key,
        // The latest Match carries each Squad Member's current name.
        names: [...matches[matches.length - 1].names].sort((a, b) =>
          a.localeCompare(b),
        ),
        played: record.played,
        wins: record.wins,
        draws: record.draws,
        losses: record.losses,
        goalDifference: record.goalDifference,
        winPercentage: record.winPercentage,
      };
    })
    .sort(
      (a, b) =>
        b.played - a.played ||
        (b.winPercentage ?? 0) - (a.winPercentage ?? 0) ||
        a.key.localeCompare(b.key),
    );
}

/** One club Snapshot's skill rating. */
export interface SkillRatingPoint {
  takenAt: Date;
  skillRating: number;
}

/**
 * EA's club skill rating each time it changed, oldest first. Snapshots that
 * repeat the previous rating (other totals changed) are dropped, so the chart
 * has one point per change rather than one per Poll.
 */
export function skillRatingHistory(
  snapshots: readonly SnapshotPoint[],
): SkillRatingPoint[] {
  const history: SkillRatingPoint[] = [];
  for (const { takenAt, stats } of snapshots) {
    const skillRating = snapshotNumber(stats, "skillRating");
    if (skillRating === null || skillRating === history.at(-1)?.skillRating) {
      continue;
    }
    history.push({ takenAt, skillRating });
  }
  return history;
}
