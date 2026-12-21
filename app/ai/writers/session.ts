/**
 * The first writer (CLUBS-35): once a Session is over, one call writes its
 * recap, a short report and a headline (CLUBS-43) for each of its Matches,
 * the words on its back page (CLUBS-106) and, for the newest Session, the
 * State of the club. A Match joining the Session later changes its version,
 * so the recap is written again.
 */
import { jobLabel } from "~/lib/domain";
import { formatLondonDate, formatLondonTime } from "~/lib/london-time";
import { formatDecimal, formatPercentage } from "~/lib/number-format";
import {
  type BriefMatch,
  type ClubBrief,
  FEW_WON_BACK,
  type GroupedResults,
  getSessionBrief,
  groupSessions,
  isSessionOver,
  type LeadReason,
  listKickoffs,
  MANY_WON_BACK,
  type PlayerBaseline,
  type PlayerTotals,
  RECENT_BASELINE_DAYS,
  type ReasonRecord,
  type RecordSummary,
  type ResultDriver,
  type SessionBrief,
  type SessionStandout,
  type SessionStandouts,
  SMALL_SAMPLE_MATCHES,
  sessionLeadMatch,
} from "~/stats";
import { revised } from "../config";
import type { GenerateTask, WriteupDraft } from "../generate";
import type { Subject } from "../plan";
import { HOUSE_STYLE } from "../prompts";
import type { AiWriter } from "../queue";
import { promptName } from "../sanitise";
import {
  hasExactly,
  isText,
  type ProseContext,
  proseProblems,
} from "../validate";
import {
  type BackPagePiece,
  backPageKey,
  CLUB_SUBJECT,
  recentWriteups,
} from "../writeups";
import { HEADLINE_RULES, headlineDraft, headlineText } from "./headline";
import {
  daysBetween,
  hasDataGaps,
  lineupInput,
  overallInput,
  proseLabels,
  resultInput,
} from "./inputs";

interface SessionSubject extends Subject {
  /** The newest Session that is over also gets the State of the club. */
  withClub: boolean;
}

export const sessionWriter: AiWriter<SessionSubject> = {
  kind: "session",

  async subjects(db, now) {
    const over = groupSessions(await listKickoffs(db))
      .filter((session) => isSessionOver(session, now))
      .reverse();
    return over.map((session, i) => ({
      subjectKey: session.id,
      version: revised(session.matchIds.join(",")),
      withClub: i === 0,
    }));
  },

  async task(db, subject) {
    const [brief, recaps, matchReports, headlines, backPages, club] =
      await Promise.all([
        getSessionBrief(db, subject.subjectKey),
        recentWriteups(db, "session", RECENT_PIECES.recaps),
        recentWriteups(db, "match", RECENT_PIECES.matchReports),
        recentWriteups(db, "headline", RECENT_PIECES.headlines),
        recentWriteups(db, "back-page", RECENT_PIECES.backPages),
        subject.withClub ? recentWriteups(db, "club", 1) : [],
      ]);
    const recentWriting = {
      recaps,
      matchReports,
      headlines,
      ...(backPages.length > 0 && { backPages }),
      ...(club.length > 0 && { stateOfTheClub: club }),
    };
    return brief && sessionTask(brief, subject, recentWriting);
  },
};

/** How many recent pieces of each kind the writer sees, so it doesn't repeat them. */
const RECENT_PIECES = {
  recaps: 3,
  matchReports: 12,
  headlines: 15,
  // Two pieces each: the last six Sessions' splashes and captions.
  backPages: 12,
};

/** Recent write-ups of the kinds a Session call writes, newest first. */
export interface RecentWriting {
  recaps: string[];
  matchReports: string[];
  headlines: string[];
  /** Splashes and captions together. */
  backPages?: string[];
  stateOfTheClub?: string[];
}

/** What the writer is asked to keep to, a little under what is accepted. */
const ASKED_SPLASH_LENGTH = 18;
const ASKED_CAPTION_LENGTH = 70;

const INSTRUCTIONS = `Write about the Session in the data, which has just finished.
- "recap": the Session recap, two to four short paragraphs. Tell the story of the night, then the players who stood out against their own usual numbers in the same job (their baselines, one per job, are in the background) and, after any defeats or draws, what went wrong.
- The squad change jobs from Match to Match: up front, attacking midfield, defensive midfield, defence or in goal. Each player's "job" is what they did in that Match. Judge them by that job, and never set numbers from one job against another: fewer goals in defensive midfield than up front is the job, not a bad night.
- "matchReports": one per Match, using its matchId: a "report" and a "headline".
- A report is two to four sentences. Build it around what made that Match different: its "angle" when it has one (its most unusual stat against our usual), a player, a turning point. No two reports in a Session share an opening or a shape.
- When a Match's "quitBy" is "us", we were outclassed and pulled the plug. Its report is one or two short, brutal sentences: the score, the minute it ended and how thoroughly we were run over. No excuses, no silver linings. Say "outclassed and bailed" in a way none of the recent pieces have.
- When "quitBy" is "opponent", they gave up while we were on top: enjoy it, briefly.
- A player's "detail" holds the finer counts of that Match: shots on target, through balls, dribbles, the ball won and lost, interceptions, fouls and yellow cards. Reach for one where it explains a Match (a midfielder who kept winning the ball back, a forward who kept losing it), in football words. Never list them.
- "againstOurOtherSessions", when present, ranks this Session among the Sessions so far: "didWell" and "didBadly" list the stats in which it was among our best or worst, with the figure this Session and over the others. Work the most telling one or two into the recap in football words ("we have never kept the ball better"). Leave it out when the lists are empty.
- ${HEADLINE_RULES}
- "backPage": the words on the back page of a tabloid the morning after. It leads on one Match, whichever gives the best splash.
  - "splash" is the giant headline: one to three short words, at most ${ASKED_SPLASH_LENGTH} characters in all, the pun a British tabloid would fill half a page with. Play on the Opponent's name, the score or how the Match was won or lost: "Baa humbug!" after a defeat by a club named after sheep, "Cod awful!" for one named after fish that we thrashed.
  - "candidates" comes first: two different splashes for every Match, whatever its result.
  - Then judge them all and pick the best one. The best is a small twist on a phrase everybody knows, is got at a glance without explaining, and is true of that Match's result. Any Match can win, a Win on a losing night included. Only between equals prefer "leadMatch", the Match the night will be remembered for. Never reuse a splash from the recent back pages.
  - "matchId" and "splash" are the pick, and "caption" is about the same Match: one line of at most ${ASKED_CAPTION_LENGTH} characters under its score, saying plainly what happened and naming the Opponent, without repeating a word of the splash. Any score in it is winner first; when the Match was quit, say who quit rather than who won.`;

const CLUB_INSTRUCTIONS = `
- "stateOfTheClub": the State of the club after this Session, two to four short paragraphs: form, why we win and why we lose, and who is carrying the squad ("squad" adds up everything each of them did, "squadByJob" sets them beside others in the same job).
- For why we win and lose, use "whyWeWinAndLose". Lead with "beforeAnyoneShoots" when it has anything, what we do before there is any shot, as games won out of games played when it went well and when it went badly. Then bring in what explains it best: the other findings, the player who shows one most, or who we were up against ("byOpponentHumans", "byOpponentStrength").
- In the State of the club, shots, shots on target, goals, saves, pass completion and ratings are never a reason we win or lose: they are the result again, or make no difference. Conversion (how many shots go in) is worth saying when it is in the findings, as finishing, but after what we do before the shot. "We shoot less when we lose" tells the squad nothing. Say what stops us getting there.
- These are patterns, not proof: say what goes with winning, never that one thing guarantees it. Leave out anything marked "smallSample" unless there is nothing else, and then say it is early days.
- The recent State of the club pieces may explain results by shots. Don't follow them, and don't give the same reason in the same words: pick what this Session bears out or goes against.`;

/** The task for one Session, from its brief. Exported for unit tests. */
export function sessionTask(
  brief: SessionBrief,
  { subjectKey, version, withClub }: SessionSubject,
  recentWriting?: RecentWriting,
): GenerateTask {
  const matchIds = brief.matches.map((m) => m.matchId);
  const trackedDays = daysBetween(brief.trackedSince, brief.session.start);
  const withRecent = trackedDays >= RECENT_BASELINE_DAYS;
  const prose = { trackedDays, dataGaps: brief.matches.some(hasDataGaps) };
  return {
    kind: "session",
    subjectKey,
    version,
    prose,
    prompt: {
      system: HOUSE_STYLE,
      context: {
        squadBaselines: brief.baselines.map((b) =>
          baselineInput(b, withRecent),
        ),
        ...(recentWriting && { recentWriting }),
      },
      instructions: withClub ? INSTRUCTIONS + CLUB_INSTRUCTIONS : INSTRUCTIONS,
    },
    input: {
      session: {
        date: formatLondonDate(brief.session.start, brief.session.end),
        firstKickOff: formatLondonTime(brief.session.start),
        lastKickOff: formatLondonTime(brief.session.end),
        record: recordInput(brief.record),
        resultsBefore: brief.formBefore.join(""),
      },
      matches: brief.matches.map(matchInput),
      leadMatch: sessionLeadMatch(brief.matches)?.matchId,
      sessionLeaderboard: brief.leaderboard.map((row) => ({
        name: promptName(row.name),
        ...totalsInput(row),
      })),
      ...(brief.standouts && {
        againstOurOtherSessions: standoutsInput(brief.standouts),
      }),
      ...(withClub && { club: clubInput(brief.club) }),
    },
    schema: outputSchema(matchIds, withClub),
    writeups: (output) => {
      const drafts = sessionWriteups(output, subjectKey, matchIds, withClub);
      // An unusable reply stays empty, so it is asked for again.
      return drafts.length > 0
        ? [...drafts, ...backPageWriteups(output, matchIds, prose)]
        : drafts;
    },
  };
}

/** The longest recap or State of the club accepted, in characters. */
export const MAX_PIECE_LENGTH = 4_000;
/** The longest Match report accepted. */
export const MAX_REPORT_LENGTH = 1_500;
/** The longest back page splash accepted: past this it cannot be set large. */
export const MAX_SPLASH_LENGTH = 24;

/**
 * The write-ups in a reply, or none unless it fits the schema exactly: no
 * unexpected fields, exactly one report for each of this Session's Matches
 * (a reply that skips some would leave old text showing), `stateOfTheClub`
 * only when it was asked for, and every text non-blank and within its
 * length cap (a headline is cut to fit instead, and a blank one is left to
 * the headline backlog). The back page is `backPageWriteups`'s. Exported for
 * unit tests.
 */
export function sessionWriteups(
  output: unknown,
  sessionId: string,
  matchIds: readonly string[],
  withClub: boolean,
): WriteupDraft[] {
  const fields = withClub
    ? ["recap", "matchReports", "stateOfTheClub"]
    : ["recap", "matchReports"];
  const { backPage: _, ...reply } = Object(output) as Record<string, unknown>;
  if (!hasExactly(reply, fields)) return [];
  const { recap, matchReports, stateOfTheClub } = reply;
  if (!isText(recap, MAX_PIECE_LENGTH) || !Array.isArray(matchReports)) {
    return [];
  }
  const drafts: WriteupDraft[] = [
    { kind: "session", subjectKey: sessionId, text: recap },
  ];
  const reported = new Set<string>();
  for (const report of matchReports) {
    if (
      !hasExactly(report, ["matchId", "report", "headline"]) ||
      typeof report.matchId !== "string" ||
      !matchIds.includes(report.matchId) ||
      reported.has(report.matchId) ||
      !isText(report.report, MAX_REPORT_LENGTH) ||
      // A blank headline is left to the headline backlog.
      typeof report.headline !== "string"
    ) {
      return [];
    }
    reported.add(report.matchId);
    drafts.push(
      { kind: "match", subjectKey: report.matchId, text: report.report },
      headlineDraft(report.matchId, report.headline),
    );
  }
  if (reported.size !== matchIds.length) return [];
  if (withClub) {
    if (!isText(stateOfTheClub, MAX_PIECE_LENGTH)) return [];
    drafts.push({
      kind: "club",
      subjectKey: CLUB_SUBJECT,
      text: stateOfTheClub,
    });
  }
  return drafts;
}

/**
 * The back page's words in a reply, stored by the Match the writer picked for
 * its splash (CLUBS-109), which the page then leads on. They never cost a
 * Session its recap: a piece that is missing, too long or breaks the house
 * style is left out here, where a recap would be sent back, and the picture
 * makes do (`app/discord/back-page.ts`). Without a splash about one of this
 * Session's Matches there is no caption either. The candidates are only there
 * to make the writer compare, so they are not stored.
 * Exported for unit tests.
 */
export function backPageWriteups(
  output: unknown,
  matchIds: readonly string[],
  prose?: ProseContext,
): WriteupDraft[] {
  const { backPage } = Object(output) as Record<string, unknown>;
  if (!hasExactly(backPage, ["candidates", "matchId", "splash", "caption"])) {
    return [];
  }
  const { matchId, splash, caption } = backPage;
  if (typeof matchId !== "string" || !matchIds.includes(matchId)) return [];
  const drafts = (
    piece: BackPagePiece,
    raw: unknown,
    maxLength: number,
  ): WriteupDraft[] => {
    if (!isText(raw, maxLength)) return [];
    const text = headlineText(raw);
    if (proseProblems(text, prose).length > 0) return [];
    const subjectKey = backPageKey(matchId, piece);
    return [{ kind: "back-page", subjectKey, text }];
  };
  const headline = drafts("splash", splash, MAX_SPLASH_LENGTH);
  return headline.length > 0
    ? [...headline, ...drafts("caption", caption, MAX_REPORT_LENGTH)]
    : [];
}

function outputSchema(matchIds: readonly string[], withClub: boolean) {
  const text = { type: "string" };
  const matchId = { type: "string", enum: [...matchIds] };
  return {
    type: "object",
    additionalProperties: false,
    required: [
      "recap",
      "matchReports",
      "backPage",
      ...(withClub ? ["stateOfTheClub"] : []),
    ],
    properties: {
      recap: text,
      matchReports: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["matchId", "report", "headline"],
          properties: {
            matchId,
            report: text,
            headline: text,
          },
        },
      },
      backPage: {
        type: "object",
        additionalProperties: false,
        // The candidates first, so every Match has its puns before the pick.
        required: ["candidates", "matchId", "splash", "caption"],
        properties: {
          candidates: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["matchId", "splashes"],
              properties: {
                matchId,
                splashes: { type: "array", items: text },
              },
            },
          },
          matchId,
          splash: text,
          caption: text,
        },
      },
      ...(withClub && { stateOfTheClub: text }),
    },
  };
}

function matchInput(match: BriefMatch) {
  return {
    matchId: match.matchId,
    placeInSession: match.place,
    kickOff: formatLondonTime(match.playedAt),
    matchType: match.matchType,
    ...resultInput(match),
    ourSkillRating: match.skillRatings.ours,
    opponentSkillRating: match.skillRatings.opponent,
    ...(match.angle && { angle: match.angle.text }),
    // Why we dropped points: this Match against our typical Win.
    againstATypicalWin: match.droppedPoints?.deviations.map((d) =>
      proseLabels(d.text),
    ),
    ...lineupInput(match),
  };
}

function totalsInput(totals: PlayerTotals) {
  return {
    appearances: totals.appearances,
    goals: totals.goals,
    assists: totals.assists,
    shots: totals.shots,
    averageRating: formatDecimal(totals.averageRating),
    manOfTheMatch: totals.manOfTheMatch,
    passPercentage: formatPercentage(totals.passPercentage),
    tacklePercentage: formatPercentage(totals.tacklePercentage),
  };
}

/** A player's baseline in one job; the last-30-days figures only once tracking covers 30 days. */
function baselineInput(baseline: PlayerBaseline, withRecent: boolean) {
  const per90s = (totals: PlayerTotals | null) =>
    totals && {
      ...totalsInput(totals),
      goalsPer90: formatDecimal(totals.goalsPer90, 2),
      assistsPer90: formatDecimal(totals.assistsPer90, 2),
    };
  return {
    name: promptName(baseline.name),
    job: jobLabel(baseline.job),
    beforeThisSession:
      per90s(baseline.allTime) ??
      (baseline.debut ? "Debut" : "First time in this job"),
    bestRatingBefore: formatDecimal(baseline.bestRating),
    ...(withRecent && {
      last30Days: per90s(baseline.recent),
      bestRatingLast30Days: formatDecimal(baseline.bestRecentRating),
    }),
  };
}

function recordInput(record: RecordSummary) {
  return {
    played: record.played,
    won: record.wins,
    drawn: record.draws,
    lost: record.losses,
    goalsFor: record.goalsFor,
    goalsAgainst: record.goalsAgainst,
    points: record.points,
    winPercentage: formatPercentage(record.winPercentage),
  };
}

/** Where the Session ranks among the Sessions so far, stat by stat. */
function standoutsInput({ well, badly, sessions }: SessionStandouts) {
  const list = (standouts: readonly SessionStandout[]) =>
    standouts.map((s) => ({
      stat: s.label,
      thisSession: s.value,
      otherSessions: s.usual,
      standing: s.standing,
    }));
  return {
    sessionsCompared: sessions,
    didWell: list(well),
    didBadly: list(badly),
  };
}

/** The Lead Reasons in the pundit's words, for `whyWeWinAndLoseInput`. */
const LEAD_REASON_WORDS: Record<
  LeadReason["id"],
  { what: string; good: string; bad: string }
> = {
  "one-on-ones": {
    what: "One-on-ones: how often the player on the ball beats a defender instead of losing it",
    good: "games in which we were better at it than the opponents",
    bad: "games in which we were worse at it than the opponents",
  },
  "won-back": {
    what: "Winning the ball back: interceptions, plus balls won in midfield and the final third, per 90 minutes",
    good: `games with ${MANY_WON_BACK} or more`,
    bad: `games with under ${FEW_WON_BACK}`,
  },
};

/**
 * What separates our Wins from our Dropped Points, as Analysis shows it: what
 * happens before anyone shoots, then who we are up against. No shooting,
 * which only says the result again (ADR 0013).
 */
function whyWeWinAndLoseInput({ leadReasons, drivers, split }: ClubBrief) {
  const record = (
    games: string,
    { played, wins, winPercentage }: ReasonRecord,
  ) => ({
    games,
    played,
    won: wins,
    winPercentage: formatPercentage(winPercentage),
  });
  const groups = (results: GroupedResults) =>
    results.groups.map((group) => ({
      ...record(group.label, group),
      smallSample: group.played < SMALL_SAMPLE_MATCHES,
    }));
  const reasons = (list: readonly ResultDriver[]) =>
    list.map(({ text, wins, dropped, smallSample, player }) => ({
      finding: text,
      inWins: wins,
      inDrawsAndDefeats: dropped,
      smallSample,
      ...(player && {
        whoShowsItMost: {
          name: promptName(player.name),
          job: jobLabel(player.job),
          inWins: player.wins,
          inDrawsAndDefeats: player.dropped,
        },
      }),
    }));
  return {
    beforeAnyoneShoots: leadReasons.map(({ id, good, bad, smallSample }) => ({
      what: LEAD_REASON_WORDS[id].what,
      wentWell: record(LEAD_REASON_WORDS[id].good, good),
      wentBadly: record(LEAD_REASON_WORDS[id].bad, bad),
      smallSample,
    })),
    moreOfInWins: reasons(drivers.win),
    moreOfInDrawsAndDefeats: reasons(drivers.lose),
    byOpponentHumans: groups(split.byHumans),
    byOpponentStrength: groups(split.byStrength),
  };
}

function clubInput(club: ClubBrief) {
  return {
    allTimeRecord: recordInput(club.record),
    last10Results: club.recentForm.join(""),
    whyWeWinAndLose: club.split.ready
      ? whyWeWinAndLoseInput(club)
      : "Not enough wins and draws or defeats yet to compare",
    squad: club.squad.overall.map((row) => ({
      name: promptName(row.name),
      ...overallInput(row),
      form: row.formIndicator
        ? `${row.formIndicator.status === "hot" ? "well above" : "well below"} their usual ratings lately`
        : null,
    })),
    squadByJob: club.squad.jobs.map(({ job, rows }) => ({
      job: jobLabel(job),
      players: rows.map((row) => ({
        name: promptName(row.name),
        ...totalsInput(row),
      })),
    })),
    recentSessions: club.recentSessions.map((s) => ({
      date: formatLondonDate(s.start, s.start),
      ...recordInput(s.record),
    })),
  };
}
