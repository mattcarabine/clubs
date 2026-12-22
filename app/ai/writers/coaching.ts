/**
 * Coaching notes (CLUBS-44): once a London week is over, the first Poll
 * after 09:00 London on the Monday writes 2 to 4 short points for every
 * Squad Member who played in it, in one call. Only the latest such week is
 * ever a subject, so a release backfills that week and no older one. The
 * version is who played, so notes are written once per player per week; a
 * late Match only rewrites the week when it brings in someone new, and
 * pages show the latest notes per week.
 */
import {
  type CoachingWeek,
  coachingWeek,
  coachingWeekLastMoment,
  latestCoachingWeek,
} from "~/lib/coaching-week";
import { jobLabel } from "~/lib/domain";
import { formatLondonDate } from "~/lib/london-time";
import {
  coachingPlayerIds,
  EVENT_STATS,
  formatEventStat,
  getCoachingBriefs,
  type JobCoachingBrief,
  type PlayerCoachingBrief,
  type SquadAppearance,
} from "~/stats";
import { revised } from "../config";
import type { GenerateTask, WriteupDraft } from "../generate";
import type { Subject } from "../plan";
import { HOUSE_STYLE } from "../prompts";
import type { AiWriter } from "../queue";
import { promptName } from "../sanitise";
import { hasExactly } from "../validate";
import { recentWriteups } from "../writeups";
import {
  appearanceStatsInput,
  overallInput,
  proseLabels,
  recentWritingContext,
  resultInput,
  totalsInput,
} from "./inputs";

/** How many recent players' notes a call sees, so it doesn't repeat them. */
const RECENT_NOTES = 8;

/** The most points one Squad Member's notes may have. */
export const MAX_POINTS = 4;
/** The longest point accepted, in characters. */
export const MAX_POINT_LENGTH = 400;
/** Points are stored one per paragraph, so `paragraphs` splits them again. */
export const POINT_SEPARATOR = "\n\n";

export const coachingWriter: AiWriter = {
  kind: "coaching",

  async subjects(db, now) {
    const week = latestCoachingWeek(now);
    const playerIds = await coachingPlayerIds(db, week);
    if (playerIds.length === 0) return [];
    return [{ subjectKey: week.start, version: revised(playerIds.join(",")) }];
  },

  async task(db, subject) {
    // The subject's key is the week's Monday.
    const week = coachingWeek(subject.subjectKey);
    const [briefs, recent] = await Promise.all([
      getCoachingBriefs(db, week, promptName),
      recentWriteups(db, "coaching", RECENT_NOTES),
    ]);
    return briefs.length ? coachingTask(week, briefs, subject, recent) : null;
  },
};

const INSTRUCTIONS = `Write this week's coaching notes for each Squad Member in the data.
- For these notes you are the club's coach rather than a pundit: encouraging but honest, specific and practical.
- "notes": one entry per Squad Member, using their playerId. "points" holds 2 to 4 short points, each one or two plain sentences: what is working, what to work on, and one concrete focus for next week, e.g. "Conversion fell to 18% while shots rose. Next week: take one more touch."
- The focus ends the last point, in a sentence of its own that starts "Next week:". The profile shows that sentence by itself, so it must make sense alone.
- Name the Squad Member in the third person, by the name in the data, never "you": the whole squad reads every note.
- Ground every point in their numbers: this week's Matches against their recent changes, their form, and their stats in each job ("byJob"), overall and in wins against draws and defeats. Every number must be in the data.
- The squad change jobs from Match to Match: up front, attacking midfield, defensive midfield, defence or in goal. Each of this week's Appearances names its "job", and "jobsThisWeek" has one entry per job, with their recent changes and "detail" in that job alone.
- Judge each Match by the job they did in it, and never set numbers from one job against another: fewer goals in defensive midfield than up front is the job, never a loss of form. "form" already allows for this.
- "detail" sets the finer side of their week (through balls, ball won and lost, poor pass choices, fouls and the like) against their usual in the same job, per 90 minutes unless a percentage. Use it to say what changed in how they played, not just what the scoreline shows, and say each stat in football words.
- Honest means blunt about what went badly, but always about football, never the person, and never about a gap in EA's data.
- Vary the points' openings and phrasing from player to player, and from the recent notes in the background.
- Each point stands alone: no numbering, dashes or bullet characters, and no sign-off.`;

/** The task for one week, from its briefs. Exported for unit tests. */
export function coachingTask(
  week: CoachingWeek,
  briefs: readonly PlayerCoachingBrief[],
  { subjectKey, version }: Subject,
  recentNotes: readonly string[] = [],
): GenerateTask {
  const playerIds = briefs.map((b) => b.playerId);
  return {
    kind: "coaching",
    subjectKey,
    version,
    prompt: {
      system: HOUSE_STYLE,
      ...recentWritingContext("coachingNotes", recentNotes),
      instructions: INSTRUCTIONS,
    },
    input: {
      week: {
        from: formatLondonDate(week.from, week.from),
        to: formatLondonDate(coachingWeekLastMoment(week), week.from),
      },
      squadMembers: briefs.map(briefInput),
    },
    schema: outputSchema(playerIds),
    writeups: (output) => coachingWriteups(output, playerIds),
  };
}

/**
 * One write-up per Squad Member, keyed by player ID, or none unless the
 * reply fits the schema exactly: one entry for each Squad Member in the
 * input and no one else, each with 1 to `MAX_POINTS` points within
 * `MAX_POINT_LENGTH`. Exported for unit tests.
 */
export function coachingWriteups(
  output: unknown,
  playerIds: readonly string[],
): WriteupDraft[] {
  if (!hasExactly(output, ["notes"]) || !Array.isArray(output.notes)) {
    return [];
  }
  const drafts = new Map<string, WriteupDraft>();
  for (const note of output.notes) {
    if (
      !hasExactly(note, ["playerId", "points"]) ||
      typeof note.playerId !== "string" ||
      !playerIds.includes(note.playerId) ||
      drafts.has(note.playerId) ||
      !Array.isArray(note.points)
    ) {
      return [];
    }
    const points = note.points.map((point: unknown) =>
      typeof point === "string" ? point.replace(/\s+/g, " ").trim() : "",
    );
    if (
      points.length === 0 ||
      points.length > MAX_POINTS ||
      points.some((p) => !p || p.length > MAX_POINT_LENGTH)
    ) {
      return [];
    }
    drafts.set(note.playerId, {
      kind: "coaching",
      subjectKey: note.playerId,
      text: points.join(POINT_SEPARATOR),
    });
  }
  return drafts.size === playerIds.length ? [...drafts.values()] : [];
}

function outputSchema(playerIds: readonly string[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["notes"],
    properties: {
      notes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["playerId", "points"],
          properties: {
            playerId: { type: "string", enum: [...playerIds] },
            points: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
  };
}

function briefInput(brief: PlayerCoachingBrief) {
  return {
    playerId: brief.playerId,
    name: brief.name,
    thisWeek: {
      totals: overallInput(brief.weekTotals),
      appearances: brief.week.map(appearanceInput),
    },
    jobsThisWeek: brief.jobsInWeek.map(jobInput),
    form: brief.formIndicator
      ? `${brief.formIndicator.status === "hot" ? "Well above" : "Well below"} their usual ratings: ${brief.formIndicator.text}`
      : brief.formReady
        ? "Rating close to their usual"
        : "Too few Matches in the jobs they did yet to say",
    byJob: brief.byJob.map(({ job, totals, outcomeSplit }) => ({
      job: jobLabel(job),
      ...totalsInput(totals),
      inWinsAgainstTheRest: {
        inWins: totalsInput(outcomeSplit.wins),
        inDrawsAndDefeats: totalsInput(outcomeSplit.dropped),
      },
    })),
    allTime: overallInput(brief.allTime),
  };
}

/** What they did in one job this week, beside how they usually do it. */
function jobInput({
  job,
  weekTotals,
  recentChanges: { ready, improving, dropping },
  detail,
}: JobCoachingBrief) {
  return {
    job: jobLabel(job),
    totals: totalsInput(weekTotals),
    recentChanges: ready
      ? {
          improving: improving.map(changeInput),
          droppingOff: dropping.map(changeInput),
        }
      : "Not enough Appearances in this job yet to compare",
    ...(detail && {
      detail: detail.map(({ id, week, usual }) => ({
        stat: EVENT_STATS[id].label,
        thisWeek: formatEventStat(id, week),
        usual: formatEventStat(id, usual),
      })),
    }),
  };
}

function changeInput(change: { text: string; smallSample: boolean }) {
  const text = proseLabels(change.text);
  return change.smallSample
    ? { change: text, smallSample: true }
    : { change: text };
}

function appearanceInput(a: SquadAppearance) {
  return {
    date: formatLondonDate(a.playedAt, a.playedAt),
    matchType: a.matchType,
    ...resultInput({ ...a, opponent: { name: a.opponentName } }),
    job: jobLabel(a.job),
    ...appearanceStatsInput(a),
  };
}
