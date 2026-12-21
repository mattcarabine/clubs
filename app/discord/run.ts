/**
 * Discord Session posts (CLUBS-39), run by the scheduled handler after the
 * Poll and its write-ups: once a Session is over (`isSessionOver`, the same
 * rule as its recap), post it to the squad's channel once.
 *
 * - The post waits for the Session's recap, but at most `RECAP_WAIT_POLLS`
 *   Polls; then it goes without one.
 * - It goes with the back page as its picture (CLUBS-106). One that can't be
 *   drawn is tried again on the next Poll, until it has failed
 *   `MAX_DRAW_FAILURES` times; then the post goes as text.
 * - When Discord refuses a post as it is laid out (a 400), the next plainer
 *   layout goes at once (`sessionLayouts`).
 * - A failed call is retried on later Polls (a 429 not before its
 *   `retry_after`), at most `MAX_POST_ATTEMPTS` times.
 * - Sessions that had already ended when posting was released are never
 *   posted: the first run records them as `skipped`, and the
 *   `RELEASE_BASELINE` row marks that it has run.
 *
 * Never throws, and never touches the Poll's own record.
 */
import { and, eq, isNull, lte, or } from "drizzle-orm";

import { backPageKey, latestWriteup, latestWriteups } from "~/ai/writeups";
import { bulkInsert } from "~/db/bulk";
import { type Db, getDb } from "~/db/client";
import { type SessionPostStatus, sessionPosts } from "~/db/schema";
import { sessionPath } from "~/lib/paths";
import { siteUrl } from "~/lib/site";
import { errorMessage } from "~/lib/text";
import {
  getSessionResults,
  groupSessions,
  isSessionOver,
  type Kickoff,
  listKickoffs,
  listMilestones,
  type MatchSummary,
  type SessionGroup,
  sessionLeadMatch,
} from "~/stats";

import {
  BACK_PAGE_READY,
  BACK_PAGE_SIZE,
  type BackPageInput,
  backPage,
  backPageAlt,
  backPageHtml,
} from "./back-page";
import {
  type PostPicture,
  type SessionLayout,
  sessionLayouts,
} from "./message";
import { drawPicture } from "./picture";
import { postWebhook, type WebhookResult } from "./webhook";

/** Polls a post waits for its recap: 3 Polls, 15 minutes. */
export const RECAP_WAIT_POLLS = 3;
/** Tries before a post gives up; each may go through several layouts. */
export const MAX_POST_ATTEMPTS = 3;
/** Pictures that can't be drawn before a post goes as text. */
const MAX_DRAW_FAILURES = 2;
/**
 * How long an attempt keeps other Polls off its post: longer than drawing
 * and every layout can take, and over by the next Poll.
 */
const LEASE_MS = 4 * 60_000;
/** The `session_posts` row that records the release (no Session has this ID). */
export const RELEASE_BASELINE = "release-baseline";

/** How long one webhook call may take. */
export const DEFAULT_POST_TIMEOUT_MS = 10_000;

type PostRow = typeof sessionPosts.$inferSelect;

export async function runSessionPosts(env: Env): Promise<void> {
  const url = env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.log(JSON.stringify({ event: "discord", status: "skipped" }));
    return;
  }
  try {
    const db = getDb(env.DB);
    const summary = await postSessions(db, {
      url,
      clubName: env.EA_CLUB_NAME,
      now: new Date(),
      timeoutMs: Number(env.DISCORD_TIMEOUT_MS) || DEFAULT_POST_TIMEOUT_MS,
      browser: env.BROWSER_RUN,
    });
    console.log(JSON.stringify({ event: "discord", ...summary }));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "discord",
        status: "failed",
        error: errorMessage(error),
      }),
    );
  }
}

interface PostContext {
  url: string;
  clubName: string;
  now: Date;
  timeoutMs: number;
  /** Draws the back page; without it every post goes as text. */
  browser: BrowserRun | undefined;
}

interface PostSummary {
  /** Sessions recorded as never to be posted, on the first run. */
  skipped?: number;
  posted: string[];
  waiting: string[];
  failed: string[];
}

async function postSessions(db: Db, ctx: PostContext): Promise<PostSummary> {
  const { now } = ctx;
  const [kickoffs, rows] = await Promise.all([
    listKickoffs(db),
    db.select().from(sessionPosts),
  ]);
  const over = groupSessions(kickoffs).filter((s) => isSessionOver(s, now));
  const byId = new Map(rows.map((row) => [row.sessionId, row]));
  const summary: PostSummary = { posted: [], waiting: [], failed: [] };

  if (!byId.has(RELEASE_BASELINE)) {
    const skipped = [RELEASE_BASELINE, ...over.map((s) => s.id)];
    await bulkInsert(
      db,
      sessionPosts,
      skipped.map((sessionId) => ({
        sessionId,
        status: "skipped" as const,
        // bulkInsert writes every column, so defaults must be given.
        pollsWaited: 0,
        attempts: 0,
        drawFailures: 0,
        createdAt: now,
      })),
    ).onConflictDoNothing();
    return { ...summary, skipped: over.length };
  }

  // Newest first, so a backlog never holds up tonight's post.
  for (const session of over.reverse()) {
    const row = byId.get(session.id);
    if (row && !isDue(row, now)) continue;
    const outcome = await postSession(db, ctx, session, row, kickoffs);
    summary[outcome].push(session.id);
  }
  return summary;
}

function isDue(row: PostRow, now: Date): boolean {
  return (
    row.status === "pending" &&
    (row.nextAttemptAt === null || row.nextAttemptAt <= now)
  );
}

async function postSession(
  db: Db,
  ctx: PostContext,
  group: SessionGroup,
  row: PostRow | undefined,
  kickoffs: readonly Kickoff[],
): Promise<"posted" | "waiting" | "failed"> {
  const { now } = ctx;
  const pollsWaited = row?.pollsWaited ?? 0;
  const save = (values: Partial<PostRow> & { status: SessionPostStatus }) =>
    db
      .insert(sessionPosts)
      .values({ sessionId: group.id, createdAt: now, ...values })
      .onConflictDoUpdate({ target: sessionPosts.sessionId, set: values });

  const recap = await latestWriteup(db, "session", group.id);
  if (!recap && pollsWaited < RECAP_WAIT_POLLS) {
    await save({ status: "pending", pollsWaited: pollsWaited + 1 });
    return "waiting";
  }

  const [session, written, milestones] = await Promise.all([
    getSessionResults(db, group),
    latestWriteups(db, "headline", group.matchIds),
    listMilestones(db, ctx.clubName, { matchIds: group.matchIds, kickoffs }),
  ]);
  const headlines = new Map([...written].map(([id, h]) => [id, h.text]));

  const attempts = (row?.attempts ?? 0) + 1;
  if (!(await claim(db, group.id, { pollsWaited, attempts }))) return "waiting";
  const failedBefore = row?.drawFailures ?? 0;
  const drawn =
    ctx.browser && failedBefore < MAX_DRAW_FAILURES
      ? await drawBackPage(db, ctx.browser, { ...session, headlines })
      : null;
  const drawFailures = failedBefore + (drawn && !drawn.ok ? 1 : 0);
  if (drawn && !drawn.ok && drawFailures < MAX_DRAW_FAILURES) {
    await save({
      status: "pending",
      // The claim counted a try at posting, and none was made.
      attempts: attempts - 1,
      drawFailures,
      lastError: drawn.error,
      nextAttemptAt: null,
    });
    return "waiting";
  }
  const result = await postBest(
    ctx,
    sessionLayouts(
      {
        ...session,
        url: siteUrl(sessionPath(session.id)),
        headlines,
        recap: recap?.text ?? null,
        milestones: milestones.map((m) => m.headline).reverse(),
      },
      drawn?.ok ? drawn : null,
    ),
  );
  if (result.ok) {
    await save({
      status: "posted",
      attempts,
      drawFailures,
      lastError: null,
      nextAttemptAt: null,
      postedAt: new Date(),
    });
    return "posted";
  }
  const gaveUp = attempts >= MAX_POST_ATTEMPTS;
  await save({
    status: gaveUp ? "failed" : "pending",
    attempts,
    drawFailures,
    lastError: result.error,
    nextAttemptAt: result.retryAfterMs
      ? new Date(Date.now() + result.retryAfterMs)
      : null,
  });
  return "failed";
}

/**
 * Leases a post to this Poll for `LEASE_MS`, or says it isn't ours: another
 * Poll may have taken or posted it since the rows were read, as working
 * through several Sessions can outlast the gap between Polls.
 */
async function claim(
  db: Db,
  sessionId: string,
  values: Pick<PostRow, "pollsWaited" | "attempts">,
): Promise<boolean> {
  const now = new Date();
  const lease = {
    ...values,
    status: "pending" as const,
    nextAttemptAt: new Date(now.getTime() + LEASE_MS),
  };
  const claimed = await db
    .insert(sessionPosts)
    .values({ sessionId, createdAt: now, ...lease })
    .onConflictDoUpdate({
      target: sessionPosts.sessionId,
      set: lease,
      setWhere: and(
        eq(sessionPosts.status, "pending"),
        or(
          isNull(sessionPosts.nextAttemptAt),
          lte(sessionPosts.nextAttemptAt, now),
        ),
      ),
    })
    .returning({ sessionId: sessionPosts.sessionId });
  return claimed.length > 0;
}

/**
 * The Session's back page, drawn and described in words. It leads on the
 * Match its splash is about (the latest, when a late Match had the Session
 * written up again), or without one on `sessionLeadMatch`'s.
 */
async function drawBackPage(
  db: Db,
  browser: BrowserRun,
  session: Omit<BackPageInput, "lead" | "splash" | "caption">,
): Promise<({ ok: true } & PostPicture) | { ok: false; error: string }> {
  const words = await latestWriteups(
    db,
    "back-page",
    session.matches.flatMap(({ matchId }) => [
      backPageKey(matchId, "splash"),
      backPageKey(matchId, "caption"),
    ]),
  );
  const splashOf = (match: MatchSummary) =>
    words.get(backPageKey(match.matchId, "splash"));
  const writtenAt = (match: MatchSummary) =>
    splashOf(match)?.writtenAt.getTime() ?? 0;
  const [splashed] = session.matches
    .filter(splashOf)
    .sort((a, b) => writtenAt(b) - writtenAt(a));
  const lead = splashed ?? sessionLeadMatch(session.matches);
  if (!lead) return { ok: false, error: "No Matches to draw a back page of" };
  const page = backPage({
    ...session,
    lead,
    splash: splashOf(lead)?.text ?? null,
    caption: words.get(backPageKey(lead.matchId, "caption"))?.text ?? null,
  });
  const picture = await drawPicture(
    browser,
    backPageHtml(page),
    BACK_PAGE_SIZE,
    BACK_PAGE_READY,
  );
  if (picture.ok) return { ...picture, alt: backPageAlt(page) };
  logProblem("picture-failed", picture.error);
  return picture;
}

/** Posts the first layout Discord doesn't refuse (a 400), best first. */
async function postBest(
  { url, timeoutMs }: PostContext,
  layouts: readonly SessionLayout[],
): Promise<WebhookResult> {
  let result: WebhookResult = { ok: false, error: "Nothing to post" };
  for (const { body, file } of layouts) {
    result = await postWebhook(url, body, timeoutMs, file);
    if (result.ok || result.status !== 400) return result;
    logProblem("layout-refused", result.error);
  }
  return result;
}

/** What went wrong with a post that still goes ahead another way. */
function logProblem(status: string, error: string): void {
  console.error(JSON.stringify({ event: "discord", status, error }));
}
