/**
 * Our Club's headline totals from EA's `clubs/overallStats` Snapshots: the
 * W/D/L record and skill rating, with its last change. Pure, so a
 * loader fetches `clubSnapshots(db)` once and passes the rows in.
 */
import { type SnapshotPoint, snapshotNumber } from "./snapshots";
import { skillRatingHistory } from "./trends";

export interface ClubSnapshotSummary {
  wins: number | null;
  draws: number | null;
  losses: number | null;
  skillRating: number | null;
  /** Change since the previous Snapshot with a different rating, or null with none. */
  skillRatingChange: number | null;
}

/** Summarises the latest Snapshot (with history); null before the first. */
export function summariseClubSnapshots(
  points: readonly SnapshotPoint[],
): ClubSnapshotSummary | null {
  const latest = points.at(-1);
  if (!latest) return null;
  const read = (key: string) => snapshotNumber(latest.stats, key);

  const skillRating = read("skillRating");
  const previous = skillRatingHistory(points).at(-2);

  return {
    wins: read("wins"),
    draws: read("ties"),
    losses: read("losses"),
    skillRating,
    skillRatingChange:
      skillRating !== null && previous !== undefined
        ? skillRating - previous.skillRating
        : null,
  };
}
