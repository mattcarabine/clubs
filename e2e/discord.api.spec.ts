/**
 * CLUBS-39 and CLUBS-106: once a Session is over, the Poll posts it to the
 * squad's Discord once, after its recap (or without it after 3 Polls), as a
 * newspaper back page, or as text when there is no picture. Against the fake
 * Discord webhook and a fake Browser Run, whose "picture" is the HTML it was
 * asked to draw: Discord and Cloudflare are never called.
 */
import {
  addCalendarDays,
  formatCalendarWeekday,
  londonDateKey,
} from "../app/lib/london-time.ts";
import type { RecordedPost } from "./fake-discord/control.ts";
import {
  KAB as MILESTONE_KAB,
  LOL as MILESTONE_LOL,
  serveMatch,
} from "./support/milestones.ts";
import { expect, test } from "./support/test.ts";
import {
  type PollRunRow,
  SESSION_CLOCK,
  serveSession,
} from "./support/writeups.ts";

test.use({ pollAt: SESSION_CLOCK });

interface SessionPostRow {
  session_id: string;
  status: string;
  polls_waited: number;
  attempts: number;
  draw_failures: number;
  last_error: string | null;
  posted_at: number | null;
}

interface Part {
  type: number;
  content?: string;
  components?: Part[];
  items?: {
    label?: string;
    components?: Part[];
    media?: { url: string };
    description?: string;
  }[];
  label?: string;
  url?: string;
}

/** Discord's numbers for a post's parts. */
const BUTTON = 2;
const TEXT = 10;
const GALLERY = 12;
const FOLD = 24;

/** Every part of a post, those inside others included, in order. */
function partsOf(post: RecordedPost): Part[] {
  const walk = (part: Part): Part[] => [
    part,
    ...(part.components ?? []).flatMap(walk),
    ...(part.items ?? []).flatMap((i) => (i.components ?? []).flatMap(walk)),
  ];
  return (post.body.components as Part[]).flatMap(walk);
}

function textOf(post: RecordedPost): string {
  return partsOf(post)
    .filter((part) => part.type === TEXT)
    .map((part) => part.content)
    .join("\n\n");
}

const has = (post: RecordedPost, type: number) =>
  partsOf(post).some((part) => part.type === type);

test.beforeEach(async ({ fakeEa, triggerPoll }) => {
  // Only the Matches each test adds.
  await fakeEa.setPayload("clubs/matches", [], "leagueMatch");
  // The release: the first Poll that can post, before any Session ends.
  await triggerPoll();
});

/** An ended Session, won then lost, with everything written about it. */
async function serveWrittenSession(
  fakeEa: Parameters<typeof serveSession>[0],
  fakeAnthropic: { reply(content: unknown): Promise<void> },
  { opponentName }: { opponentName?: string } = {},
): Promise<string[]> {
  const ids = await serveSession(fakeEa, {
    idPrefix: "93540000000000",
    startedMinutesAgo: 120,
    results: ["W", "L", "L"],
    opponentName,
  });
  await fakeAnthropic.reply({
    recap:
      "A split night. Kabeeble scored early.\n\nThe second paragraph is in the fold.",
    matchReports: [
      { matchId: ids[0], report: "Won.", headline: "Kabeeble the hero" },
      { matchId: ids[1], report: "Lost.", headline: "Bloo Bloo undone" },
      { matchId: ids[2], report: "Lost.", headline: "Undone again" },
    ],
    // The best pun is about the Win, on a night we lost.
    backPage: {
      candidates: ids.map((matchId) => ({
        matchId,
        splashes: ["Flame-grilled!", "Burger off!"],
      })),
      matchId: ids[0],
      splash: "Flame-grilled!",
      caption: "Bloos served up again",
    },
    stateOfTheClub: "Fine.",
  });
  return ids;
}

test("an ended Session is posted once, as a back page with the write-up folded away and a button to its page", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPollWithBrowser,
  page,
  db,
}) => {
  const ids = await serveWrittenSession(fakeEa, fakeAnthropic);
  await triggerPollWithBrowser();

  // The splash came with the recap: no call of its own.
  const calls = await fakeAnthropic.requests();
  const sessionCalls = calls.filter((c) => c.raw.includes("matchReports"));
  expect(sessionCalls).toHaveLength(1);

  const posts = await fakeDiscord.requests();
  expect(posts).toHaveLength(1);
  const [post] = posts;
  expect(post.path).toContain("with_components=true");
  expect(post.body.allowed_mentions).toEqual({ parse: [] });
  const parts = post.body.components as Part[];
  expect(parts.map((part) => part.type)).toEqual([GALLERY, FOLD, 1]);

  const [picture] = parts[0].items ?? [];
  expect(picture.media?.url).toBe("attachment://back-page.png");
  expect(picture.description).toContain("Flame-grilled!");
  expect(post.files).toMatchObject([
    { field: "files[0]", name: "back-page.png", type: "image/png" },
  ]);

  const [fold] = parts[1].items ?? [];
  expect(fold.label).toBe("The write-up");
  expect(textOf(post)).toContain("The second paragraph is in the fold.");
  expect(partsOf(post).find((part) => part.type === BUTTON)).toMatchObject({
    label: "Full session",
    url: `https://clubs.marabine.co.uk/sessions/${ids[0]}`,
  });
  // No label says who wrote it.
  expect(JSON.stringify(post.body)).not.toMatch(/claude|anthropic|\bAI\b/i);

  // The picture itself, laid out as Browser Run would see it.
  await page.route(/fonts\.g/, (route) => route.abort());
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.setContent(post.files[0].text);
  await expect(page.locator("body[data-ready]")).toBeVisible();
  const rows = await db.rows<{
    match_id: string;
    played_at: number;
    goals_for: number;
    goals_against: number;
  }>("matches");
  const first = rows.find(
    (r) => r.match_id === ids[0],
  ) as (typeof rows)[number];
  const morningAfter = formatCalendarWeekday(
    addCalendarDays(londonDateKey(new Date(first.played_at)), 1),
  );
  await expect(page.locator("header")).toContainText(morningAfter);
  await expect(page.locator("header")).toContainText("Won 1 · Lost 2");
  await expect(page.locator("h1")).toHaveText("Flame-grilled!");
  await expect(page.locator(".caption")).toHaveText("Bloos served up again");
  // It leads on the Match its splash is about, though the night was lost.
  await expect(page.locator(".score")).toHaveText(
    `${first.goals_for}–${first.goals_against}`,
  );
  await expect(page.locator(".star")).toContainText("Kabeeble");
  await expect(page.locator(".results .name")).toHaveCount(3);

  // A further Poll posts nothing more.
  await triggerPollWithBrowser();
  expect(await fakeDiscord.requests()).toHaveLength(1);
  const [row] = await db
    .rows<SessionPostRow>("session_posts")
    .then((all) => all.filter((r) => r.session_id === ids[0]));
  expect(row).toMatchObject({ status: "posted", attempts: 1 });
  expect(row.posted_at).not.toBeNull();
});

test("a reply without a usable splash keeps its recap, and the back page carries a plain one", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPollWithBrowser,
}) => {
  const [id] = await serveSession(fakeEa, {
    idPrefix: "93540100000000",
    startedMinutesAgo: 120,
    results: ["L"],
  });
  await fakeAnthropic.reply({
    recap: "A bad night.",
    matchReports: [{ matchId: id, report: "Lost.", headline: "Bloos undone" }],
    backPage: {
      candidates: [],
      matchId: id,
      splash: "A splash far too long to set",
      caption: "Whatever",
    },
    stateOfTheClub: "Fine.",
  });
  await triggerPollWithBrowser();

  const [post] = await fakeDiscord.requests();
  expect(textOf(post)).toContain("A bad night.");
  expect(post.files[0].text).toContain(">Beaten!<");
  // Its headline stands in for the caption.
  expect(post.files[0].text).toContain(">Bloos undone<");
});

test("a late Match that has the Session written up again leads the back page when the new splash is about it", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPollWithBrowser,
}) => {
  const reply = (ids: string[], matchId: string, splash: string) => ({
    recap: "A bad night.",
    matchReports: ids.map((id) => ({
      matchId: id,
      report: "Lost.",
      headline: "Bloos undone",
    })),
    backPage: { candidates: [], matchId, splash, caption: "Bloos undone" },
    stateOfTheClub: "Fine.",
  });
  const [first] = await serveSession(fakeEa, {
    idPrefix: "93540200000000",
    startedMinutesAgo: 180,
    results: ["L"],
  });
  await fakeAnthropic.reply(reply([first], first, "Old news!"));
  // Written up, but not posted yet: its picture couldn't be drawn.
  await triggerPollWithBrowser({ fail: true });
  expect(await fakeDiscord.requests()).toHaveLength(0);

  const [late] = await serveSession(fakeEa, {
    idPrefix: "93540300000000",
    startedMinutesAgo: 150,
    results: ["L"],
  });
  await fakeAnthropic.reply(reply([first, late], late, "Late show!"));
  await triggerPollWithBrowser();

  const [post] = await fakeDiscord.requests();
  expect(post.files[0].text).toContain(">Late show!<");
  expect(post.files[0].text).not.toContain("Old news!");
});

test("a picture that can't be drawn is tried again on the next Poll, then the post goes as text", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPollWithBrowser,
  db,
}) => {
  const ids = await serveWrittenSession(fakeEa, fakeAnthropic);
  await triggerPollWithBrowser({ fail: true });
  expect(await fakeDiscord.requests()).toHaveLength(0);

  await triggerPollWithBrowser({ fail: true });
  const posts = await fakeDiscord.requests();
  expect(posts).toHaveLength(1);
  const [post] = posts;
  expect(post.files).toEqual([]);
  const text = textOf(post);
  expect(text).toContain("## Won 1, lost 2");
  expect(text).toContain("**Kabeeble** was star of the night: 2 goals");
  expect(text).toMatch(
    new RegExp(
      `🟩 \\*\\*W \\d–\\d\\*\\* \\[.*\\]\\(https://clubs\\.marabine\\.co\\.uk/matches/${ids[0]}\\)`,
    ),
  );
  expect(text).toContain("-# Bloo Bloo undone");
  const labels = partsOf(post)
    .flatMap((part) => part.items ?? [])
    .map((item) => item.label);
  expect(labels).toEqual(["Results", "Player ratings", "The write-up"]);
  // Failed drawings don't use up the post's webhook calls.
  const rows = await db.rows<SessionPostRow>("session_posts");
  expect(rows.find((r) => r.session_id === ids[0])).toMatchObject({
    status: "posted",
    attempts: 1,
    draw_failures: 2,
  });
});

test("a layout Discord refuses is swapped at once for the next plainer one", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPollWithBrowser,
  db,
}) => {
  const [sessionId] = await serveWrittenSession(fakeEa, fakeAnthropic);
  await fakeDiscord.failNext(400, { count: 2 });
  await triggerPollWithBrowser();

  const posts = await fakeDiscord.requests();
  expect(posts.map((post) => [post.files.length, has(post, FOLD)])).toEqual([
    [1, true],
    [1, false],
    [0, false],
  ]);
  // In the open there is only room for the recap's opening.
  expect(textOf(posts[1])).toContain("A split night.");
  expect(textOf(posts[1])).not.toContain("The second paragraph");
  const rows = await db.rows<SessionPostRow>("session_posts");
  expect(rows.find((r) => r.session_id === sessionId)).toMatchObject({
    status: "posted",
    attempts: 1,
  });
});

test("with no recap after 3 Polls, the post goes out without one", async ({
  fakeEa,
  fakeAnthropic,
  fakeDiscord,
  triggerPoll,
}) => {
  await serveSession(fakeEa, {
    idPrefix: "93541000000000",
    startedMinutesAgo: 120,
    results: ["W"],
  });
  await fakeAnthropic.failNext(500, { count: 10 });

  for (let poll = 1; poll <= 3; poll++) {
    await triggerPoll();
    expect(await fakeDiscord.requests(), `Poll ${poll}`).toHaveLength(0);
  }
  await triggerPoll();
  const posts = await fakeDiscord.requests();
  expect(posts).toHaveLength(1);
  // Just the record, the star, the results and the ratings.
  expect(textOf(posts[0])).toContain("## Won 1");
  expect(JSON.stringify(posts[0].body)).not.toContain("The write-up");
});

test("a Discord 500 leaves the Poll ok and is retried on the next Poll", async ({
  fakeEa,
  fakeDiscord,
  triggerPoll,
  db,
}) => {
  const [sessionId] = await serveSession(fakeEa, {
    idPrefix: "93542000000000",
    startedMinutesAgo: 120,
    results: ["D"],
  });
  await fakeDiscord.failNext(500);
  await triggerPoll();
  expect(await fakeDiscord.requests()).toHaveLength(1);

  await triggerPoll();
  expect(await fakeDiscord.requests()).toHaveLength(2);
  const runs = await db.rows<PollRunRow>("poll_runs");
  expect(runs.every((r) => r.status === "ok")).toBe(true);
  const rows = await db.rows<SessionPostRow>("session_posts");
  expect(rows.find((r) => r.session_id === sessionId)).toMatchObject({
    status: "posted",
    attempts: 2,
  });
});

test("a 429 is retried no sooner than its retry_after", async ({
  fakeEa,
  fakeDiscord,
  triggerPoll,
}) => {
  await serveSession(fakeEa, {
    idPrefix: "93543000000000",
    startedMinutesAgo: 120,
    results: ["W"],
  });
  await fakeDiscord.failNext(429, { retryAfter: 2 });
  await triggerPoll();
  // Still inside the 2 seconds Discord asked for.
  await triggerPoll();
  expect(await fakeDiscord.requests()).toHaveLength(1);

  await new Promise((resolve) => setTimeout(resolve, 2_100));
  await triggerPoll();
  expect(await fakeDiscord.requests()).toHaveLength(2);
});

test("a post gives up after 3 failed attempts", async ({
  fakeEa,
  fakeDiscord,
  triggerPoll,
  db,
}) => {
  const [sessionId] = await serveSession(fakeEa, {
    idPrefix: "93544000000000",
    startedMinutesAgo: 120,
    results: ["L"],
  });
  await fakeDiscord.failNext(500, { count: 5 });
  for (let poll = 1; poll <= 5; poll++) await triggerPoll();

  expect(await fakeDiscord.requests()).toHaveLength(3);
  const rows = await db.rows<SessionPostRow>("session_posts");
  const row = rows.find((r) => r.session_id === sessionId);
  expect(row).toMatchObject({ status: "failed", attempts: 3 });
  expect(row?.last_error).toContain("500");
  const runs = await db.rows<PollRunRow>("poll_runs");
  expect(runs.every((r) => r.status === "ok")).toBe(true);
});

test("the post lists the Session's Milestones by headline (CLUBS-36)", async ({
  fakeEa,
  fakeDiscord,
  triggerPoll,
}) => {
  // Two hours before the clock these specs Poll at.
  const minutesAgo = (Date.now() - SESSION_CLOCK.getTime()) / 60_000 + 120;
  await serveMatch(fakeEa, "93546000000001", minutesAgo, [
    { player: MILESTONE_KAB, goals: 3 },
    { player: MILESTONE_LOL, rating: 10 },
  ]);
  await triggerPoll();

  const [post] = await fakeDiscord.requests();
  expect(textOf(post)).toContain(
    "**Milestones**\nKabeeble — Hat\\-trick\nLoltown95 — Perfect rating",
  );
});

test("an Opponent's name cannot format, link or ping in the post, nor add markup to the picture", async ({
  fakeEa,
  fakeDiscord,
  triggerPoll,
  triggerPollWithBrowser,
}) => {
  await serveSession(fakeEa, {
    idPrefix: "93545000000000",
    startedMinutesAgo: 120,
    results: ["W"],
    opponentName: "@everyone **[win](https://evil.example)**",
  });
  await triggerPoll();
  const [text] = await fakeDiscord.requests();
  expect(text.body.allowed_mentions).toEqual({ parse: [] });
  expect(textOf(text)).toContain(
    "@​everyone \\*\\*\\[win\\]\\(https\\://evil.example\\)\\*\\*",
  );
  expect(textOf(text)).not.toContain("@everyone");

  await serveSession(fakeEa, {
    idPrefix: "93545100000000",
    startedMinutesAgo: 60,
    results: ["W"],
    opponentName: "<img src=x onerror=alert(1)>",
  });
  await triggerPollWithBrowser();
  const [, picture] = await fakeDiscord.requests();
  expect(picture.files[0].text).toContain("&lt;img src=x onerror=alert(1)&gt;");
  expect(picture.files[0].text).not.toContain("<img");
});

test.describe("release", () => {
  test("Sessions that ended before release are never posted; the next one is", async ({
    request,
    fakeEa,
    fakeDiscord,
    triggerPoll,
    db,
  }) => {
    // Start again from before the release, with two past Sessions.
    expect((await request.post("/__test/reset")).ok()).toBe(true);
    const past = [
      await serveSession(fakeEa, {
        idPrefix: "93546000000000",
        startedMinutesAgo: 3 * 24 * 60,
        results: ["W", "D"],
      }),
      await serveSession(fakeEa, {
        idPrefix: "93546100000000",
        startedMinutesAgo: 24 * 60,
        results: ["L"],
      }),
    ];
    await triggerPoll();
    await triggerPoll();
    expect(await fakeDiscord.requests()).toHaveLength(0);
    const rows = await db.rows<SessionPostRow>("session_posts");
    expect(
      rows
        .filter((r) => r.session_id !== "release-baseline")
        .map((r) => [r.session_id, r.status]),
    ).toEqual(past.map(([id]) => [id, "skipped"]));

    const [next] = await serveSession(fakeEa, {
      idPrefix: "93546200000000",
      startedMinutesAgo: 120,
      results: ["W"],
    });
    await triggerPoll();
    const posts = await fakeDiscord.requests();
    expect(posts).toHaveLength(1);
    expect(JSON.stringify(posts[0].body)).toContain(`/sessions/${next}`);
  });
});

test("without the webhook secret nothing is posted and the Poll is ok", async ({
  fakeEa,
  fakeDiscord,
  triggerPollWithoutDiscord,
  db,
}) => {
  await serveSession(fakeEa, {
    idPrefix: "93547000000000",
    startedMinutesAgo: 120,
    results: ["W"],
  });
  await triggerPollWithoutDiscord();
  await triggerPollWithoutDiscord();

  expect(await fakeDiscord.requests()).toHaveLength(0);
  const runs = await db.rows<PollRunRow>("poll_runs");
  expect(runs.map((r) => r.status)).toEqual(["ok", "ok", "ok"]);
  // Only the release baseline from beforeEach: nothing was queued.
  const rows = await db.rows<SessionPostRow>("session_posts");
  expect(rows.map((r) => r.session_id)).toEqual(["release-baseline"]);
});
