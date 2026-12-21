/**
 * Turns EA's raw, all-strings responses into typed values. Pure and
 * runtime-agnostic (docs/adr/0005).
 *
 * EA's API is unofficial: any field may be missing, empty or renamed in a
 * future FC version. Missing numbers become 0 (or null where 0 would lie, such
 * as a rating), and malformed entries are skipped rather than failing a Poll.
 * The `match_event_aggregate_*` counters are kept whole as each Appearance's
 * Match Events (`./events.ts`, docs/adr/0009).
 */
import type { EaEndpoint, MatchType } from "./endpoints.ts";
import { type MatchEvents, parseMatchEvents } from "./events.ts";
import type { EaMatch, EaMatchClub, EaPlayerStats } from "./types.ts";

export type MatchResult = "win" | "loss" | "draw";

/** Our name for each EA Match Type (CONTEXT.md). */
export type MatchKind = "league" | "playoff" | "friendly";
const MATCH_KINDS: Record<MatchType, MatchKind> = {
  leagueMatch: "league",
  playoffMatch: "playoff",
  friendlyMatch: "friendly",
};

export const POSITION_GROUPS = [
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
] as const;
export type PositionGroup = (typeof POSITION_GROUPS)[number];

export interface ParsedMatch {
  matchId: string;
  matchType: MatchKind;
  playedAt: Date;
  opponentClubId: string;
  goalsFor: number;
  goalsAgainst: number;
  /** From Our Club's point of view. */
  result: MatchResult;
  dnf: boolean;
  /**
   * The score EA awarded for a Rage Quit, where it differs from the real one
   * in `goalsFor` and `goalsAgainst` (CLUBS-87); null otherwise.
   */
  awardedGoalsFor: number | null;
  awardedGoalsAgainst: number | null;
  clubs: ParsedClub[];
  appearances: ParsedAppearance[];
}

export interface ParsedClub {
  clubId: string;
  name: string | null;
  /** EA's ID for the club's crest image, digits only (see `crestUrl`). */
  crestAssetId: string | null;
}

export interface ParsedAppearance {
  playerId: string;
  clubId: string;
  personaName: string | null;
  positionGroup: PositionGroup | null;
  /** EA's `archetypeid`, the kind of player they built; null when it sent none. */
  buildType: number | null;
  goals: number;
  assists: number;
  shots: number;
  passesMade: number;
  passAttempts: number;
  tacklesMade: number;
  tackleAttempts: number;
  /** Null when EA sent no rating. */
  rating: number | null;
  manOfTheMatch: boolean;
  redCards: number;
  saves: number;
  goalsConceded: number;
  cleanSheet: boolean;
  secondsPlayed: number;
  /** EA's unnamed counters for this Appearance; null when it sent none. */
  events: MatchEvents | null;
}

/**
 * A club's `crestAssetId`, kept only when it is all digits: it goes into an
 * image URL, so anything else is dropped rather than trusted.
 */
export function toCrestAssetId(value: unknown): string | null {
  return typeof value === "string" && /^\d{1,12}$/.test(value) ? value : null;
}

/** EA's `clubs[id].result` codes. Friendlies send 0. */
const RESULT_CODES: Record<string, { result: MatchResult; dnf: boolean }> = {
  "1": { result: "win", dnf: false },
  "2": { result: "loss", dnf: false },
  "4": { result: "draw", dnf: false },
  "16385": { result: "win", dnf: true },
  "10": { result: "loss", dnf: true },
};

/** A whole-number stat; anything missing or non-numeric counts as 0. */
export function toInt(value: unknown): number {
  const n = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/** A decimal stat, or null when missing or non-numeric. */
export function toDecimal(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function toPositionGroup(pos: unknown): PositionGroup | null {
  const group = String(pos ?? "").toLowerCase();
  return (POSITION_GROUPS as readonly string[]).includes(group)
    ? (group as PositionGroup)
    : null;
}

/** A Build Type: a positive whole number, or null for anything else. */
export function toBuildType(value: unknown): number | null {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value)
    ? Number(value)
    : null;
}

/**
 * The result of a Match for one club. Uses EA's result code when it has one;
 * Friendlies (code 0) and unknown codes fall back to the score.
 */
export function matchResult(
  club: EaMatchClub,
  opponent: EaMatchClub,
): { result: MatchResult; dnf: boolean } {
  const known = RESULT_CODES[String(club.result ?? "")];
  if (known) return known;
  const dnf = club.winnerByDnf === "1" || opponent.winnerByDnf === "1";
  const goalsFor = toInt(club.goals);
  const goalsAgainst = toInt(opponent.goals);
  if (goalsFor > goalsAgainst) return { result: "win", dnf };
  if (goalsFor < goalsAgainst) return { result: "loss", dnf };
  return { result: "draw", dnf };
}

/**
 * Parses a `clubs/matches` response from Our Club's point of view. Entries
 * without a match ID, without Our Club or without exactly one Opponent are
 * skipped.
 */
export function parseMatches(
  json: unknown,
  matchType: MatchType,
  ourClubId: string,
): ParsedMatch[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((entry) => {
    const match = parseMatch(entry as EaMatch, matchType, ourClubId);
    return match ? [match] : [];
  });
}

function parseMatch(
  match: EaMatch,
  matchType: MatchType,
  ourClubId: string,
): ParsedMatch | null {
  if (!match || typeof match !== "object" || !match.matchId) return null;
  const clubs = match.clubs ?? {};
  const ours = clubs[ourClubId];
  const opponentIds = Object.keys(clubs).filter((id) => id !== ourClubId);
  if (!ours || opponentIds.length !== 1) return null;
  const opponentClubId = opponentIds[0];
  const opponent = clubs[opponentClubId];

  const appearances = withLostMinutes(
    Object.entries(match.players ?? {}).flatMap(([clubId, players]) =>
      Object.entries(players ?? {}).map(([playerId, stats]) =>
        parseAppearance(playerId, clubId, stats ?? {}),
      ),
    ),
  );
  const outcome = matchResult(ours, opponent);
  // EA's score: after a Rage Quit it can be an awarded 3-0, not the real one.
  const eaFor = toInt(ours.goals);
  const eaAgainst = toInt(opponent.goals);
  const realFor = realGoals(match.players?.[ourClubId]);
  const realAgainst = realGoals(match.players?.[opponentClubId]);
  const awarded =
    outcome.dnf &&
    realFor !== null &&
    realAgainst !== null &&
    (realFor !== eaFor || realAgainst !== eaAgainst);

  return {
    matchId: String(match.matchId),
    matchType: MATCH_KINDS[matchType],
    playedAt: new Date(toInt(match.timestamp) * 1000),
    opponentClubId,
    goalsFor: awarded ? realFor : eaFor,
    goalsAgainst: awarded ? realAgainst : eaAgainst,
    ...outcome,
    awardedGoalsFor: awarded ? eaFor : null,
    awardedGoalsAgainst: awarded ? eaAgainst : null,
    clubs: Object.entries(clubs).map(([clubId, club]) => ({
      clubId,
      name: club?.details?.name ?? null,
      crestAssetId: toCrestAssetId(club?.details?.customKit?.crestAssetId),
    })),
    appearances,
  };
}

/**
 * A club's real goals: every player's `SCORE` carries them, even when the
 * club's own `goals` is the 3-0 EA awards after a Rage Quit. Null when no
 * player has one.
 */
function realGoals(
  players: Record<string, EaPlayerStats> | undefined,
): number | null {
  // Every player of a club carries the same value; the highest is the safe
  // reading if one who left early ever carries an older score.
  const scores = Object.values(players ?? {}).flatMap((stats) =>
    /^\d+$/.test(stats?.SCORE ?? "") ? [Number(stats.SCORE)] : [],
  );
  return scores.length ? Math.max(...scores) : null;
}

/**
 * EA sometimes loses a player's minutes and rating (0 seconds, 3.0) but
 * keeps what they did (CLUBS-87). Such a player played, so they get the
 * Match's longest minutes and no rating, rather than reading as a player who
 * never took part.
 */
function withLostMinutes(appearances: ParsedAppearance[]): ParsedAppearance[] {
  const longest = Math.max(0, ...appearances.map((a) => a.secondsPlayed));
  return appearances.map((a) =>
    a.secondsPlayed === 0 && a.passAttempts + a.shots + a.tackleAttempts > 0
      ? { ...a, secondsPlayed: longest, rating: null }
      : a,
  );
}

/** The Match Events EA's named stats equal exactly (checked on production). */
const GOALS_CODE = "214";
const ASSISTS_CODE = "11";
const SHOT_CODES = ["217", "218"];
const PASSES_MADE_CODE = "215";
const PASSES_FAILED_CODE = "216";

/**
 * EA zeroes the named stats of a player who left a Match early but keeps
 * their Match Events (CLUBS-87). Goals, assists and shots are restored from
 * the events that equal them exactly, and passes from the pair that is close
 * (within about four attempts either way). Tackles and saves have no such events, so they
 * stay 0.
 */
function restoreWipedStats(a: ParsedAppearance): ParsedAppearance {
  const { events } = a;
  const wiped =
    a.secondsPlayed > 0 &&
    a.goals + a.assists + a.shots + a.passAttempts + a.tackleAttempts === 0;
  if (!events || !wiped) return a;
  const count = (code: string) => events[code] ?? 0;
  const passesMade = count(PASSES_MADE_CODE);
  return {
    ...a,
    goals: count(GOALS_CODE),
    assists: count(ASSISTS_CODE),
    shots: SHOT_CODES.reduce((total, code) => total + count(code), 0),
    passesMade,
    passAttempts: passesMade + count(PASSES_FAILED_CODE),
  };
}

function parseAppearance(
  playerId: string,
  clubId: string,
  stats: EaPlayerStats,
): ParsedAppearance {
  return restoreWipedStats({
    playerId,
    clubId,
    personaName: stats.playername || null,
    positionGroup: toPositionGroup(stats.pos),
    buildType: toBuildType(stats.archetypeid),
    goals: toInt(stats.goals),
    assists: toInt(stats.assists),
    shots: toInt(stats.shots),
    passesMade: toInt(stats.passesmade),
    passAttempts: toInt(stats.passattempts),
    tacklesMade: toInt(stats.tacklesmade),
    tackleAttempts: toInt(stats.tackleattempts),
    rating: toDecimal(stats.rating),
    manOfTheMatch: toInt(stats.mom) > 0,
    redCards: toInt(stats.redcards),
    saves: toInt(stats.saves),
    goalsConceded: toInt(stats.goalsconceded),
    cleanSheet: toInt(stats.cleansheetsany) > 0,
    secondsPlayed: toInt(stats.secondsPlayed),
    events: parseMatchEvents(stats),
  });
}

/**
 * Season-total entries (members/stats etc.) with numeric strings coerced to
 * numbers and everything else kept as is.
 */
export function coerceStats(
  entry: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(entry).map(([key, value]) => [
      key,
      typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)
        ? Number(value)
        : value,
    ]),
  );
}

/** A numeric field of a Snapshot, or null when EA sent none or a non-number. */
export function snapshotNumber(
  stats: Record<string, unknown>,
  key: string,
): number | null {
  const value = stats[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Endpoints whose responses are EA's running totals, kept as Snapshots. */
export const SNAPSHOT_ENDPOINTS = [
  "members/stats",
  "members/career/stats",
  "clubs/overallStats",
  "currentSeasonLeaderboard/search",
] as const satisfies readonly EaEndpoint[];
export type SnapshotEndpoint = (typeof SNAPSHOT_ENDPOINTS)[number];

export function isSnapshotEndpoint(
  endpoint: string,
): endpoint is SnapshotEndpoint {
  return (SNAPSHOT_ENDPOINTS as readonly string[]).includes(endpoint);
}

export interface SnapshotEntry {
  subject: "member" | "club";
  /** The member's persona name (EA gives no player ID here) or the club ID. */
  subjectKey: string;
  stats: Record<string, unknown>;
}

/**
 * The per-Squad-Member or per-club totals in a Snapshot endpoint's response.
 * Club endpoints can list other clubs (the leaderboard search matches by
 * name), so only Our Club's entry is kept.
 */
export function parseSnapshotEntries(
  endpoint: SnapshotEndpoint,
  json: unknown,
  ourClubId: string,
): SnapshotEntry[] {
  if (endpoint === "members/stats" || endpoint === "members/career/stats") {
    const members = (json as { members?: unknown } | null)?.members;
    if (!Array.isArray(members)) return [];
    return members.flatMap(
      (member: Record<string, unknown> | null): SnapshotEntry[] => {
        if (typeof member?.name !== "string" || !member.name) return [];
        return [
          {
            subject: "member",
            subjectKey: member.name,
            stats: coerceStats(member),
          },
        ];
      },
    );
  }
  if (!Array.isArray(json)) return [];
  const ours = json.find(
    (club: Record<string, unknown> | null) =>
      String(club?.clubId) === ourClubId,
  );
  if (!ours) return [];
  // `clubInfo` is kit and crest details, not totals; the Raw Payload keeps it.
  const { clubInfo: _clubInfo, ...totals } = ours as Record<string, unknown>;
  return [
    { subject: "club", subjectKey: ourClubId, stats: coerceStats(totals) },
  ];
}

/**
 * Each club's `skillRating` in a `clubs/overallStats` response, keyed by club
 * ID. Clubs without a usable rating are left out.
 */
export function parseSkillRatings(json: unknown): Map<string, number> {
  const ratings = new Map<string, number>();
  if (!Array.isArray(json)) return ratings;
  for (const club of json as (Record<string, unknown> | null)[]) {
    const rating = toDecimal(club?.skillRating);
    if (club?.clubId != null && rating !== null) {
      ratings.set(String(club.clubId), rating);
    }
  }
  return ratings;
}
