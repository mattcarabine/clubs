/** Shared domain vocabulary (see CONTEXT.md) used by components and stats. */

/** A Match result from Our Club's point of view. */
export type Outcome = "W" | "D" | "L";

export const OUTCOME_LABEL: Record<Outcome, string> = {
  W: "Win",
  D: "Draw",
  L: "Loss",
};

/** An Outcome as what we did, beside a score: "Won", "Drew", "Lost". */
export const OUTCOME_VERB: Record<Outcome, string> = {
  W: "Won",
  D: "Drew",
  L: "Lost",
};

/**
 * The Match Types the app shows. EA also has Friendlies, which the Poll still
 * stores (ADR 0003) but no page, list, count or stat ever shows.
 */
export type MatchType = "League" | "Playoff";

export type PositionGroup =
  | "Goalkeeper"
  | "Defender"
  | "Midfielder"
  | "Forward";

/** Goalkeeper to Forward: the order every Position Group list and control uses. */
export const POSITION_GROUPS = [
  "Goalkeeper",
  "Defender",
  "Midfielder",
  "Forward",
] as const satisfies readonly PositionGroup[];

export const POSITION_GROUP_ABBR: Record<PositionGroup, string> = {
  Goalkeeper: "GK",
  Defender: "DEF",
  Midfielder: "MID",
  Forward: "FWD",
};

/**
 * What a player did in one Match (docs/adr/0010): their Position Group, with
 * midfield cut in two by EA's Build Type, since one midfielder scores and
 * another wins the ball back. The values double as `?job=` and write-up keys.
 */
export type Job =
  | "forward"
  | "attacking-midfield"
  | "defensive-midfield"
  | "defence"
  | "goalkeeper";

/** Up front to in goal: the order every list of Jobs uses. */
export const JOBS = [
  "forward",
  "attacking-midfield",
  "defensive-midfield",
  "defence",
  "goalkeeper",
] as const satisfies readonly Job[];

/** A Job in the words a page needs. */
export interface JobWords {
  /** Its heading, chip and table label: "Defensive midfield". */
  label: string;
  /** Where in a sentence: "their matches in defensive midfield". */
  where: string;
  /** Who does it: "a typical opposing defensive midfielder". */
  player: string;
}

export const JOB_WORDS: Record<Job, JobWords> = {
  forward: { label: "Up front", where: "up front", player: "forward" },
  "attacking-midfield": {
    label: "Attacking midfield",
    where: "in attacking midfield",
    player: "attacking midfielder",
  },
  "defensive-midfield": {
    label: "Defensive midfield",
    where: "in defensive midfield",
    player: "defensive midfielder",
  },
  defence: { label: "Defence", where: "in defence", player: "defender" },
  goalkeeper: { label: "In goal", where: "in goal", player: "goalkeeper" },
};

/** A Job's label, or what a table calls Appearances with none. */
export function jobLabel(job: Job | null): string {
  return job === null ? "Unknown" : JOB_WORDS[job].label;
}

/** " in defensive midfield", to follow "12 matches"; nothing for every Job together. */
export function inJobWords(job: Job | null): string {
  return job === null ? "" : ` ${JOB_WORDS[job].where}`;
}

/** Hot form or Cold form: a Squad Member's last 5 ratings well above or below their usual. */
export type FormStatus = "hot" | "cold";

export const FORM_STATUS_LABEL: Record<FormStatus, string> = {
  hot: "Hot",
  cold: "Cold",
};
