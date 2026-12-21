/**
 * Turns a `StatsFilter` into SQL over the `matches` table. Every query that
 * counts Matches or Appearances goes through `matchScope`, so the filter means
 * the same thing on every page.
 */
import {
  and,
  between,
  eq,
  gt,
  gte,
  inArray,
  lt,
  ne,
  type SQL,
} from "drizzle-orm";

import { appearances, matches } from "~/db/schema";

import { toMatchKind } from "./convert";
import { dateWindow, MATCH_TYPES, type StatsFilter } from "./filter";

/**
 * The Matches the app ever shows: League and Playoff. The Poll still stores
 * Friendlies (ADR 0003), so every query that ignores the filter (a single
 * Match, an Opponent, a Squad Member, Sessions) still applies this.
 */
export const isShownMatch = inArray(
  matches.matchType,
  MATCH_TYPES.map(toMatchKind),
);

/** Narrows a query beyond the global filter. */
export interface ScopeOptions {
  /** Only Matches against this Opponent. */
  opponentClubId?: string;
  /** The clock for date ranges; defaults to now. */
  now?: Date;
  /** Only Matches kicked off in this window, both ends included, e.g. one Session's. */
  playedBetween?: { start: Date; end: Date };
}

/** The condition selecting the Matches a filter counts. */
export function matchScope(
  filter: StatsFilter,
  { opponentClubId, now = new Date(), playedBetween }: ScopeOptions = {},
): SQL | undefined {
  const { start, end } = dateWindow(filter.dates, now);
  return and(
    inArray(matches.matchType, filter.matchTypes.map(toMatchKind)),
    start ? gte(matches.playedAt, start) : undefined,
    end ? lt(matches.playedAt, end) : undefined,
    opponentClubId ? eq(matches.opponentClubId, opponentClubId) : undefined,
    playedBetween
      ? between(matches.playedAt, playedBetween.start, playedBetween.end)
      : undefined,
  );
}

/**
 * Appearances for Our Club: the side that is not the Opponent. Needs
 * `matches` joined to `appearances`.
 */
export const isOurAppearance = ne(appearances.clubId, matches.opponentClubId);

/** `isPlayedAppearance` (`counted.ts`) in SQL. Needs `appearances`. */
export const isPlayedAppearanceSql: SQL = gt(appearances.secondsPlayed, 0);

/**
 * `isCountedAppearance` (`counted.ts`) in SQL, for either club's
 * Appearances: any with minutes (CLUBS-87).
 */
export const isCountedAppearanceSql: SQL = isPlayedAppearanceSql;
