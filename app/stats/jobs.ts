/**
 * Jobs (CLUBS-107, docs/adr/0010): what a player did in one Match, so every
 * Match is judged as what it was, whoever moved where. It is their Position
 * Group, with midfield cut in two by EA's Build Type.
 *
 * Jobs replace the Main Position (CLUBS-82, CLUBS-104), which gave each
 * Squad Member one position and left out every Match they played elsewhere.
 * Once the squad changed places from Match to Match it flipped back and
 * forth, and half of what they did was hidden.
 */
import { JOBS, type Job, type PositionGroup } from "~/lib/domain";

import { ALL_JOBS, type StatsFilter } from "./filter";
import { groupBy } from "./summaries";

/**
 * Midfielders with this Build Type and above play attacking midfield, those
 * below it defensive midfield (the owner's cut, checked against what opposing
 * midfielders with each type do: docs/adr/0010). EA names none of them.
 */
export const ATTACKING_BUILD_TYPE = 9;

const JOB_OF_GROUP: Record<Exclude<PositionGroup, "Midfielder">, Job> = {
  Forward: "forward",
  Defender: "defence",
  Goalkeeper: "goalkeeper",
};

/**
 * The Job an Appearance was in, or null when EA sent no position, or a
 * midfielder with no Build Type: a guess would judge them as the wrong kind.
 */
export function jobOf(
  positionGroup: PositionGroup | null,
  buildType: number | null,
): Job | null {
  if (positionGroup === null) return null;
  if (positionGroup !== "Midfielder") return JOB_OF_GROUP[positionGroup];
  if (buildType === null) return null;
  return buildType >= ATTACKING_BUILD_TYPE
    ? "attacking-midfield"
    : "defensive-midfield";
}

/** Fewer Appearances than this in a Job are marked "Small sample", or left out of Analysis (ADR 0012). */
export const SMALL_JOB_SAMPLE = 10;

export function isSmallJobSample(appearances: number): boolean {
  return appearances < SMALL_JOB_SAMPLE;
}

/** Anything done in one Job, or in none we can tell. */
export type WithJob = { job: Job | null };

/** How many Appearances were in one Job. */
export interface JobCount {
  job: Job;
  appearances: number;
}

/**
 * The Jobs these Appearances were in, most Appearances first; a tie keeps
 * the order of `JOBS`. Appearances with no Job are left out.
 */
export function jobCounts(appearances: readonly WithJob[]): JobCount[] {
  const byJob = groupBy(appearances, (a) => a.job);
  return JOBS.flatMap((job) => {
    const own = byJob.get(job);
    return own ? [{ job, appearances: own.length }] : [];
  }).sort((a, b) => b.appearances - a.appearances);
}

/** The Appearances in one Job; all of them for null. */
export function inJob<Row extends WithJob>(
  appearances: readonly Row[],
  job: Job | null,
): Row[] {
  return job === null
    ? [...appearances]
    : appearances.filter((a) => a.job === job);
}

/**
 * The Job a page counts: the one picked (`?job=`) when it is on offer, or
 * else the first offered. Null counts every Job together: when there is none
 * to offer, or under `allowAll` when "all" is picked.
 */
export function chosenJob(
  offered: readonly Job[],
  picked: StatsFilter["job"],
  { allowAll = false }: { allowAll?: boolean } = {},
): Job | null {
  if (allowAll && picked === ALL_JOBS) return null;
  return offered.find((job) => job === picked) ?? offered[0] ?? null;
}
