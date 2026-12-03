/** The Squad Member profile query (CLUBS-10): tracked form plus EA's own build, season and career totals. */
import type { Db } from "~/db/client";
import type { PositionGroup } from "~/lib/domain";

import {
  type EaCareerTotals,
  type EaSeasonTotals,
  eaCareerTotals,
  eaSeasonTotals,
} from "./ea-totals";
import {
  type PlayerEventProfile,
  playerEventProfile,
  positionTotals,
} from "./event-stats";
import type { StatsFilter } from "./filter";
import {
  type PlayerOutcomeSplit,
  playerOutcomeSplit,
  playerRatingProfile,
  type Swing,
} from "./outcome-split";
import {
  type BuildChange,
  bestAppearances,
  buildHistory,
  type FormPoint,
  formSeries,
  type PositionGroupSplit,
  positionGroupSplit,
} from "./player";
import { countedPosition, inPosition, mainPosition } from "./positions";
import type { Consistency } from "./rating-context";
import {
  type FormIndicator,
  formIndicator,
  type RecentChanges,
  recentChanges,
} from "./recent-change";
import { memberSnapshots } from "./snapshots";
import {
  getSquadMember,
  opponentEventAppearances,
  type SquadAppearance,
  type SquadMember,
  squadAppearances,
} from "./squad";
import { type PlayerTotals, summariseAppearances } from "./summaries";

export interface PlayerProfile {
  member: SquadMember;
  /** Totals over the filtered Appearances, in the Main Position when asked. */
  totals: PlayerTotals;
  /** One point per counted Appearance (filtered, and in the Main Position when asked), oldest first. */
  form: FormPoint[];
  /**
   * Every Position Group played in the filtered Matches, whatever
   * "Main position only" says: the overview the Main Position comes from.
   */
  positionGroups: PositionGroupSplit[];
  /** Where they play now among the filtered Matches (CLUBS-82, CLUBS-104), or null. */
  mainPosition: PositionGroup | null;
  /**
   * The one Position Group the stats below count: their Main Position, or the
   * one picked on the page. Null when every Appearance counts.
   */
  countedPosition: PositionGroup | null;
  /** The 5 highest-rated counted Appearances, best first. */
  bestMatches: SquadAppearance[];
  /** Wins against Dropped Points over the counted Appearances. */
  outcomeSplit: PlayerOutcomeSplit;
  /** Our record when they rate above their own average against below it (CLUBS-70), same Appearances. */
  swing: Swing;
  /** Their Floor and Spread over the same Appearances (CLUBS-74). */
  consistency: Consistency;
  /**
   * Their Event Stats over the same Appearances (CLUBS-85): Influence, the
   * Yardstick, team shares and Result Movers. Null with no Match Events.
   */
  events: PlayerEventProfile | null;
  /** The last 10 counted Appearances against the ones before (CLUBS-37). */
  recentChanges: RecentChanges;
  /** Hot or Cold form over the same Appearances (CLUBS-40), or null for neither. */
  formIndicator: FormIndicator | null;
  /** Build changes from `members/stats` Snapshots, oldest first; not filtered. */
  build: BuildChange[];
  /** The latest `members/career/stats` Snapshot, or null before the first; not filtered. */
  career: EaCareerTotals | null;
  /** The latest `members/stats` Snapshot (this Season), or null before the first; not filtered. */
  season: EaSeasonTotals | null;
}

export interface PlayerProfileOptions {
  /**
   * Count only Appearances in their Main Position (default: every
   * Appearance). Pass `filter.mainPositionOnly`.
   */
  mainPositionOnly?: boolean;
  /**
   * Count this Position Group in place of their Main Position, when they
   * have an Appearance there (CLUBS-104). Pass `filter.position`.
   */
  position?: PositionGroup;
}

/** A Squad Member's profile, or null when the ID has never appeared for Our Club. */
export async function getPlayerProfile(
  db: Db,
  playerId: string,
  filter: StatsFilter,
  { mainPositionOnly = false, position }: PlayerProfileOptions = {},
): Promise<PlayerProfile | null> {
  const [member, team, opponents, seasonSnapshots, careerSnapshots] =
    await Promise.all([
      getSquadMember(db, playerId),
      // Every teammate's too: the team shares set theirs against the team's.
      squadAppearances(db, filter, { withEvents: true }),
      opponentEventAppearances(db, filter),
      memberSnapshots(db, playerId, "members/stats"),
      memberSnapshots(db, playerId, "members/career/stats"),
    ]);
  if (!member) return null;
  const own = team.filter((a) => a.playerId === playerId);
  const counted = countedPosition(own, mainPositionOnly, position);
  const ownSelected = inPosition(own, counted);
  // Match Events never leave the loader: everything else reads plain rows.
  const plain = (rows: readonly SquadAppearance[]) =>
    rows.map(({ events: _, ...rest }) => rest);
  const appearances = plain(own);
  const selected = plain(ownSelected);
  const latestCareer = careerSnapshots.at(-1);
  const latestSeason = seasonSnapshots.at(-1);
  return {
    member,
    totals: summariseAppearances(selected),
    form: formSeries(selected),
    positionGroups: positionGroupSplit(appearances),
    mainPosition: mainPosition(appearances),
    countedPosition: counted,
    bestMatches: bestAppearances(selected),
    outcomeSplit: playerOutcomeSplit(appearances, selected),
    ...playerRatingProfile(selected),
    events: playerEventProfile(ownSelected, team, positionTotals(opponents)),
    recentChanges: recentChanges(selected, member.name),
    formIndicator: formIndicator(selected),
    build: buildHistory(seasonSnapshots),
    career: latestCareer ? eaCareerTotals(latestCareer) : null,
    season: latestSeason ? eaSeasonTotals(latestSeason) : null,
  };
}
