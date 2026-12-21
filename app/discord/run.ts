/**
 * Discord Session posts (CLUBS-39), run by the scheduled handler after the
 * Poll and its write-ups: once a Session is over (`isSessionOver`, the same
 * rule as its recap), post it to the squad's channel once.
 *
 * - The post waits for the Session's recap, but at most `RECAP_WAIT_POLLS`
 *   Polls; then it goes without one.
 * - It goes with the back page as its picture (CLUBS-106). One that can't be
 *   drawn is tried again on the next Poll, `MAX_DRAW_ATTEMPTS` times in all;
 *   then the post goes as text.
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
import { backPageKey, latestWriteup, latestWriteups } from "~/ai/writeups";
import { bulkInsert } from "~/db/bulk";
import { type Db, getDb } from "~/db/client";
import { type SessionPostStatus, sessionPosts } from "~/db/schema";
import { sessionPath } from "~/lib/paths";
import { siteUrl } from "~/lib/site";
import { errorMessage } from "~/lib/text";
import {
  getMatchDetails,
  getSession,
  groupSessions,
  isSessionOver,
  listKickoffs,
  listMilestones,
  type SessionGroup,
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
/** Webhook calls before a post gives up. */
export const MAX_POST_ATTEMPTS = 3;
/** Attempts that wait for the picture before the post goes as text. */
export const MAX_DRAW_ATTEMPTS = 2;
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
        createdAt: now,
      })),
    ).onConflictDoNothing();
    return { ...summary, skipped: over.length };
  }

  // Newest first, so a backlog never holds up tonight's post.
  for (const session of over.reverse()) {
    const row = byId.get(session.id);
    if (row && !isDue(row, now)) continue;
    const outcome = await postSession(db, ctx, session, row);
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

  const splashKey = backPageKey(group.id, "splash");
  const captionKey = backPageKey(group.id, "caption");
  const [session, matches, written, milestones, words] = await Promise.all([
    getSession(db, group.id),
    getMatchDetails(db, group.matchIds),
    latestWriteups(db, "headline", group.matchIds),
    listMilestones(db, ctx.clubName, { matchIds: group.matchIds }),
    latestWriteups(db, "back-page", [splashKey, captionKey]),
  ]);
  if (!session) return "waiting";
  const headlines = new Map([...written].map(([id, h]) => [id, h.text]));

  const attempts = (row?.attempts ?? 0) + 1;
  // Leased first: an overlapping Poll sees it waiting.
  await save({
    status: "pending",
    pollsWaited,
    attempts,
    nextAttemptAt: new Date(now.getTime() + LEASE_MS),
  });
  let picture: PostPicture | null = null;
  if (ctx.browser) {
    const drawn = await drawBackPage(ctx.browser, {
      ...session,
      matches,
      headlines,
      splash: words.get(splashKey)?.text ?? null,
      caption: words.get(captionKey)?.text ?? null,
    });
    if (drawn.ok) {
      picture = drawn;
    } else if (attempts < MAX_DRAW_ATTEMPTS) {
      await save({
        status: "pending",
        attempts,
        lastError: drawn.error,
        nextAttemptAt: null,
      });
      return "waiting";
    }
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
      picture,
    ),
  );
  if (result.ok) {
    await save({
      status: "posted",
      attempts,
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
    lastError: result.error,
    nextAttemptAt: result.retryAfterMs
      ? new Date(now.getTime() + result.retryAfterMs)
      : null,
  });
  return "failed";
}

/** The Session's back page, drawn and described in words. */
async function drawBackPage(
  browser: BrowserRun,
  input: BackPageInput,
): Promise<({ ok: true } & PostPicture) | { ok: false; error: string }> {
  const page = backPage(input);
  if (!page) return { ok: false, error: "No Matches to draw a back page of" };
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
