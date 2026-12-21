/**
 * Everything known about a Session at the moment it ended (CLUBS-35): its
 * Matches with both line-ups, the Squad Members' baselines before it, and
 * Our Club's state as of its last kick-off. Session recaps are written from
 * it (`app/ai/writers/session.ts`). Nothing after the Session's end is read,
 * so a brief never changes once the Session is over unless a Match joins it.
 */
import type { Db } from "~/db/client";
import type { Job, Outcome } from "~/lib/domain";

import { weQuit } from "./counted";
import { inJob, jobCounts, type WithJob } from "./jobs";
import type { LeadReason } from "./lead-reasons";
import { getMatchDetails, listKickoffs, type MatchDetail } from "./matches";
import {
  type Deviation,
  type DroppedPointsReasons,
  droppedPointsReasons,
  matchAngle,
  type OutcomeSplit,
} from "./outcome-split";
import { getAnalysisAsOf } from "./outcome-split-query";
import type { ResultDrivers } from "./result-drivers";
import { type SessionStandouts, sessionStandouts } from "./session-standouts";
import { groupSessions, type SessionGroup } from "./sessions";
import {
  type LeaderboardRow,
  leaderboardRows,
  type SquadAppearance,
  type SquadTables,
  squadTables,
} from "./squad";
import {
  type AppearanceStats,
  type PlayerTotals,
  type RecordSummary,
  summariseAppearances,
  summariseRecord,
} from "./summaries";

/** How far back a Squad Member's recent baseline reaches. */
export const RECENT_BASELINE_DAYS = 30;

/** How many earlier results set the scene before a Session. */
export const FORM_BEFORE_MATCHES = 10;

/** How many Sessions the club summary looks back over, this one included. */
export const RECENT_SESSIONS = 5;

export interface BriefMatch extends MatchDetail {
  /** 1 for the Session's first Match. */
  place: number;
  /** Against the Wins up to the Session's end; null for a Win, a DNF we quit or too few Wins. */
  droppedPoints: DroppedPointsReasons | null;
  /**
   * Its most unusual stat against every other Match up to the Session's end
   * (`matchAngle`); null for a DNF, whose per-90s over a few minutes say
   * nothing, or with too few Matches.
   */
  angle: Deviation | null;
}

/** What a Squad Member usually did, going into the Session, in one Job they did in it. */
export interface PlayerBaseline {
  playerId: string;
  name: string;
  job: Job;
  /** They had never played before the Session, in any Job. */
  debut: boolean;
  /** Every Appearance in the Job before the Session; null with none. */
  allTime: PlayerTotals | null;
  /** Appearances in the Job in the `RECENT_BASELINE_DAYS` before the Session; null with none. */
  recent: PlayerTotals | null;
  /** The best single-Match rating in the Job before the Session. */
  bestRating: number | null;
  /** The best in the `RECENT_BASELINE_DAYS` before it. */
  bestRecentRating: number | null;
}

export interface RecentSession {
  start: Date;
  matchCount: number;
  record: RecordSummary;
}

/** Our Club as it stood when the Session ended. */
export interface ClubBrief {
  /** Every Competitive Match up to the Session's end. */
  record: RecordSummary;
  split: OutcomeSplit;
  /** What comes before the shots, with our record either way (CLUBS-112). */
  leadReasons: LeadReason[];
  /** The stats that differ most between Wins and Dropped Points, and who shows them most. */
  drivers: ResultDrivers;
  /** The last `FORM_BEFORE_MATCHES` results, this Session's included, oldest first. */
  recentForm: Outcome[];
  /** Current Squad Members' totals over every Match up to the Session's end. */
  squad: SquadTables;
  /** The last `RECENT_SESSIONS` Sessions, newest (this one) first. */
  recentSessions: RecentSession[];
}

export interface SessionBrief {
  session: SessionGroup;
  /** The first recorded Competitive Match's kick-off: how far back anything "recent" can reach. */
  trackedSince: Date;
  record: RecordSummary;
  /** Oldest first. */
  matches: BriefMatch[];
  /** Every Squad Member who played in it, Former ones included. */
  leaderboard: LeaderboardRow[];
  /** One per Squad Member and Job they did in it (CLUBS-107). */
  baselines: PlayerBaseline[];
  /** The `FORM_BEFORE_MATCHES` results before the Session, oldest first. */
  formBefore: Outcome[];
  /**
   * What it did best and worst among the Sessions up to and including it
   * (CLUBS-96); null with too few to rank it.
   */
  standouts: SessionStandouts | null;
  club: ClubBrief;
}

/** A Session's brief by its ID, or null when no Session starts with that Match. Seven queries. */
export async function getSessionBrief(
  db: Db,
  sessionId: string,
): Promise<SessionBrief | null> {
  const sessions = groupSessions(await listKickoffs(db));
  const index = sessions.findIndex((s) => s.id === sessionId);
  const session = sessions[index];
  if (!session) return null;

  const [analysis, details] = await Promise.all([
    getAnalysisAsOf(db, session.end),
    // With each player's finer counts, for the write-up's input (CLUBS-94).
    getMatchDetails(db, session.matchIds, { detail: true }),
  ]);
  const start = session.start.getTime();
  const wins = analysis.matches
    .filter((m) => m.outcome === "W")
    .map((m) => analysis.performance(m.matchId));
  const matches = details.map((match, i): BriefMatch => {
    const performance = analysis.performance(match.matchId);
    const others = analysis.matches
      .filter((m) => m.matchId !== match.matchId)
      .map((m) => analysis.performance(m.matchId));
    return {
      ...match,
      place: i + 1,
      droppedPoints:
        match.outcome === "W" || weQuit(match)
          ? null
          : droppedPointsReasons(performance, wins),
      angle: match.dnf ? null : matchAngle(performance, others),
    };
  });

  const inSession = new Set(session.matchIds);
  const sessionAppearances = analysis.squad.filter((a) =>
    inSession.has(a.matchId),
  );
  const before = analysis.squad.filter((a) => a.playedAt.getTime() < start);
  const leaderboard = leaderboardRows(sessionAppearances, {
    includeFormer: true,
  });
  const earlier = analysis.matches.filter((m) => m.playedAt.getTime() < start);
  // Only Matches the analysis covers: a Friendly has no performance.
  const covered = new Set(analysis.matches.map((m) => m.matchId));
  const performances = (ids: readonly string[]) =>
    ids.filter((id) => covered.has(id)).map((id) => analysis.performance(id));

  return {
    session,
    trackedSince: analysis.matches[0]?.playedAt ?? session.start,
    record: summariseRecord(matches),
    matches,
    leaderboard,
    baselines: leaderboard.flatMap((row) =>
      playerBaselines(
        row,
        jobCounts(
          sessionAppearances.filter((a) => a.playerId === row.playerId),
        ).map(({ job }) => job),
        before.filter((a) => a.playerId === row.playerId),
        start,
      ),
    ),
    formBefore: earlier.slice(-FORM_BEFORE_MATCHES).map((m) => m.outcome),
    standouts: sessionStandouts(
      performances(session.matchIds),
      sessions.slice(0, index).map((s) => performances(s.matchIds)),
    ),
    club: {
      record: summariseRecord(analysis.matches),
      split: analysis.split,
      leadReasons: analysis.leadReasons,
      drivers: analysis.drivers,
      recentForm: analysis.matches
        .slice(-FORM_BEFORE_MATCHES)
        .map((m) => m.outcome),
      squad: squadTables(analysis.squad),
      recentSessions: sessions
        .slice(Math.max(0, index + 1 - RECENT_SESSIONS), index + 1)
        .reverse()
        .map((s) => {
          const ids = new Set(s.matchIds);
          return {
            start: s.start,
            matchCount: s.matchIds.length,
            record: summariseRecord(
              analysis.matches.filter((m) => ids.has(m.matchId)),
            ),
          };
        }),
    },
  };
}

/**
 * One Squad Member's baseline in each of these Jobs, from their Appearances
 * before the Session (oldest first): a night in defensive midfield is never
 * held against their goals up front. Exported for unit tests.
 */
export function playerBaselines(
  { playerId, name }: Pick<LeaderboardRow, "playerId" | "name">,
  jobs: readonly Job[],
  before: readonly (Pick<SquadAppearance, keyof AppearanceStats | "playedAt"> &
    WithJob)[],
  sessionStart: number,
): PlayerBaseline[] {
  const since = sessionStart - RECENT_BASELINE_DAYS * 86_400_000;
  return jobs.map((job) => {
    const did = inJob(before, job);
    const recent = did.filter((a) => a.playedAt.getTime() >= since);
    return {
      playerId,
      name,
      job,
      debut: before.length === 0,
      allTime: did.length ? summariseAppearances(did) : null,
      recent: recent.length ? summariseAppearances(recent) : null,
      bestRating: best(did.map((a) => a.rating)),
      bestRecentRating: best(recent.map((a) => a.rating)),
    };
  });
}

function best(ratings: readonly (number | null)[]): number | null {
  const rated = ratings.filter((r): r is number => r !== null);
  return rated.length ? Math.max(...rated) : null;
}
