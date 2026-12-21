/**
 * How Our Club's Division has moved (CLUBS-108), read only from EA's own
 * numbers: the season leaderboard's `currentDivision` and its count of
 * relegations. Nothing is worked out from Matches. Pure and client-safe.
 */
import { snapshotNumber } from "~/ea/parse";

import { type DivisionNumber, toDivisionNumber } from "./divisions";
import type { SnapshotPoint } from "./snapshots";

/**
 * Why the Division changed. `reset`: EA moved us down without counting a
 * relegation, as it does when a Season's Playoffs begin.
 */
export type DivisionMove = "promotion" | "relegation" | "reset";

export interface DivisionStep {
  /** When the first Snapshot in this Division was taken. */
  at: Date;
  division: DivisionNumber;
  /** Null for the first step: tracking began here. */
  move: DivisionMove | null;
}

/** How soon EA's right totals follow old ones. */
const STALE_WITHIN_MS = 24 * 60 * 60 * 1000;

interface Reading {
  at: Date;
  division: DivisionNumber;
  relegations: number;
  gamesPlayed: number;
}

/** Each change of Division in Our Club's leaderboard Snapshots (oldest first), starting with the first known one. */
export function divisionHistory(
  snapshots: readonly SnapshotPoint[],
): DivisionStep[] {
  const steps: DivisionStep[] = [];
  let previous: Reading | null = null;
  for (const reading of withoutStale(snapshots.flatMap(toReading))) {
    if (reading.division !== previous?.division) {
      steps.push({
        at: reading.at,
        division: reading.division,
        move: previous && moveBetween(previous, reading),
      });
    }
    previous = reading;
  }
  return steps;
}

function toReading({ takenAt, stats }: SnapshotPoint): Reading[] {
  const division = toDivisionNumber(snapshotNumber(stats, "currentDivision"));
  if (division === null) return [];
  return [
    {
      at: takenAt,
      division,
      relegations: snapshotNumber(stats, "relegations") ?? 0,
      gamesPlayed: snapshotNumber(stats, "gamesPlayed") ?? 0,
    },
  ];
}

/**
 * EA now and then serves totals from a few Matches ago for some minutes, then
 * the right ones again (18 and 25 Nov 2026). Readings below a games played
 * that is back within a day are dropped; a real Season reset stays down for
 * weeks.
 */
function withoutStale(readings: readonly Reading[]): Reading[] {
  const kept: Reading[] = [];
  for (const [i, reading] of readings.entries()) {
    const played = kept.at(-1)?.gamesPlayed ?? 0;
    const stale =
      reading.gamesPlayed < played &&
      readings
        .slice(i + 1)
        .some(
          (later) =>
            later.at.getTime() - reading.at.getTime() < STALE_WITHIN_MS &&
            later.gamesPlayed >= played,
        );
    if (!stale) kept.push(reading);
  }
  return kept;
}

/** Divisions count down as they get better: 1 is Elite. */
function moveBetween(from: Reading, to: Reading): DivisionMove {
  if (to.division < from.division) return "promotion";
  return to.relegations > from.relegations ? "relegation" : "reset";
}
