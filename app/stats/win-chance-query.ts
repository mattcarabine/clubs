/**
 * Win Chance from D1 (CLUBS-30). The curve is always fitted over every rated
 * Competitive Match (the default filter), so a Match's Win Chance is the same
 * wherever it is read.
 */
import type { Db } from "~/db/client";

import { DEFAULT_STATS_FILTER } from "./filter";
import { listMatches, type MatchSummary } from "./matches";
import { ratingGap } from "./skill-rating";
import {
  type MatchWinChance,
  matchWinChance,
  ratedResults,
  type WinChanceModel,
  winChanceModel,
} from "./win-chance";

/** The curve over every rated Competitive Match. */
async function getWinChanceModel(db: Db): Promise<WinChanceModel> {
  return winChanceModel(
    ratedResults(await listMatches(db, DEFAULT_STATS_FILTER)),
  );
}

/** A Match's Win Chance before kick-off, or null (with no query) when it is unrated. */
export async function getMatchWinChance(
  db: Db,
  match: Pick<MatchSummary, "skillRatings" | "outcome">,
): Promise<MatchWinChance | null> {
  if (ratingGap(match.skillRatings) === null) return null;
  return matchWinChance(await getWinChanceModel(db), match);
}
