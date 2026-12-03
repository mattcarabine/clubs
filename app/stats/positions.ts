/**
 * Main Position (CLUBS-82, CLUBS-104): the Position Group a Squad Member
 * plays now, which is the one most of their latest Appearances were in,
 * among the Matches the filters select. With "Main position only" on (the
 * default), their stats count only their Appearances there, so a midfielder
 * is judged as a midfielder and a forward as a forward.
 *
 * It was the group played most of all until CLUBS-104: a forward who moved
 * to midfield then stayed a forward, with every Appearance since left out,
 * until the new position caught up.
 *
 * It replaces picking Position Groups by hand (CLUBS-23), which never made
 * two Squad Members comparable when each plays somewhere different. A
 * profile alone can show one of their other positions (`countedPosition`).
 */
import type { PositionGroup } from "~/lib/domain";

/**
 * How many of a Squad Member's latest Appearances decide their Main
 * Position: about a Session or two, so a change of position shows within a
 * week and one Match filling in elsewhere changes nothing.
 */
export const MAIN_POSITION_WINDOW = 10;

type Positioned = { positionGroup: PositionGroup | null };

/**
 * The Position Group most of the latest `MAIN_POSITION_WINDOW` of these
 * Appearances (one Squad Member's, oldest first) were in. A tie goes to the
 * group played in most recently. Appearances with no position never decide
 * it, nor take a place among the latest; null when none has one.
 */
export function mainPosition(
  appearances: readonly Positioned[],
): PositionGroup | null {
  const latest: PositionGroup[] = [];
  for (let i = appearances.length - 1; i >= 0; i--) {
    const { positionGroup } = appearances[i];
    if (positionGroup === null) continue;
    latest.push(positionGroup);
    if (latest.length === MAIN_POSITION_WINDOW) break;
  }
  const counts = new Map<PositionGroup, number>();
  for (const positionGroup of latest) {
    counts.set(positionGroup, (counts.get(positionGroup) ?? 0) + 1);
  }
  const most = Math.max(...counts.values());
  // Newest first, so a tie goes to the group played in most recently.
  return (
    latest.find((positionGroup) => counts.get(positionGroup) === most) ?? null
  );
}

/** Each Squad Member's Main Position, from Our Club's Appearances (oldest first). */
export function mainPositions(
  appearances: readonly (Positioned & { playerId: string })[],
): Map<string, PositionGroup | null> {
  const byPlayer = new Map<string, Positioned[]>();
  for (const appearance of appearances) {
    const own = byPlayer.get(appearance.playerId);
    if (own) own.push(appearance);
    else byPlayer.set(appearance.playerId, [appearance]);
  }
  return new Map(
    [...byPlayer].map(([playerId, own]) => [playerId, mainPosition(own)]),
  );
}

/**
 * The one Position Group whose Appearances count for a Squad Member, or
 * null for every Appearance. With `mainOnly` it is their Main Position, or
 * `picked` (a profile's `?positions=forward`, CLUBS-104) when they have an
 * Appearance there; null too when none of their Appearances has a position.
 */
export function countedPosition(
  appearances: readonly Positioned[],
  mainOnly: boolean,
  picked?: PositionGroup,
): PositionGroup | null {
  if (!mainOnly) return null;
  if (
    picked !== undefined &&
    appearances.some((a) => a.positionGroup === picked)
  ) {
    return picked;
  }
  return mainPosition(appearances);
}

/** The Appearances in one Position Group; all of them for null. */
export function inPosition<Row extends Positioned>(
  appearances: readonly Row[],
  positionGroup: PositionGroup | null,
): Row[] {
  return positionGroup === null
    ? [...appearances]
    : appearances.filter((a) => a.positionGroup === positionGroup);
}

/**
 * One Squad Member's Appearances that count: with `mainOnly`, those in their
 * Main Position (all of them when none has a position); otherwise all.
 */
export function inMainPosition<Row extends Positioned>(
  appearances: readonly Row[],
  mainOnly: boolean,
): Row[] {
  return inPosition(appearances, countedPosition(appearances, mainOnly));
}
