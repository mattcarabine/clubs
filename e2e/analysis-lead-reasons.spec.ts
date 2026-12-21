/**
 * CLUBS-112: "Why we win, why we lose" leads with one-on-ones and winning the
 * ball back, and shooting is never a reason.
 */
import { whyWeWin } from "./support/analysis.ts";
import { lasting, loss, OUR_CLUB_ID, win } from "./support/match-builders.ts";
import {
  bare,
  KABEEBLE,
  OPPONENT_ID,
  playing,
  THEIR_MIDFIELDER,
} from "./support/match-events.ts";
import { daysAgo, record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every figure is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

/** EA's codes: a defender beaten, the ball lost in midfield, an interception, the ball won in the middle third. */
const BEATEN = 112;
const LOST = 106;
const INTERCEPTION = 6;
const WON_MIDDLE = 109;

/** One Match: how many of 10 one-on-ones we won (they win half), and how often we won the ball back. */
function built(body: ReturnType<typeof win>, beaten: number, wonBack: number) {
  const match = playing(lasting(bare(body), 90), OUR_CLUB_ID, KABEEBLE, {
    [BEATEN]: beaten,
    [LOST]: 10 - beaten,
    [INTERCEPTION]: wonBack - 1,
    [WON_MIDDLE]: 1,
  });
  return playing(match, OPPONENT_ID, THEIR_MIDFIELDER, {
    [BEATEN]: 5,
    [LOST]: 5,
  });
}

/** `each` good Matches, all but one won, then `each` bad ones, all but one lost; the last `end` days ago. */
function goodThenBad(each: number, end = 1) {
  return Array.from({ length: 2 * each }, (_, i) => {
    const good = i < each;
    const odd = i % each === 0;
    const result = good === odd ? loss : win;
    return built(
      result(daysAgo(end + 2 * each - 1 - i)),
      good ? 8 : 2,
      good ? 12 : 4,
    );
  });
}

test("the section leads with our win % either side of one-on-ones and winning the ball back", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, goodThenBad(10));

  await page.goto("/analysis");
  const section = whyWeWin(page);
  const oneOnOnes = section.getByRole("region", { name: "One-on-ones" });
  await expect(oneOnOnes).toContainText(
    "How often the player on the ball beats a defender instead of losing it.",
  );
  await expect(oneOnOnes).toContainText(
    /Better at it than them\s*90% won\s*9 of 10 matches/,
  );
  await expect(oneOnOnes).toContainText(
    /Worse at it than them\s*10% won\s*1 of 10 matches/,
  );
  await expect(oneOnOnes).not.toContainText("Small sample");

  const wonBack = section.getByRole("region", {
    name: "Winning the ball back",
  });
  await expect(wonBack).toContainText(/10 or more\s*90% won\s*9 of 10 matches/);
  await expect(wonBack).toContainText(/Under 8\s*10% won\s*1 of 10 matches/);

  // They come before the panels, which never give shooting as a reason.
  await expect(section.getByRole("heading", { level: 3 }).first()).toHaveText(
    "One-on-ones",
  );
  await expect(
    section.getByRole("listitem").filter({ hasText: /shots|conversion/i }),
  ).toHaveCount(0);

  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a few matches say small sample, and the filters apply", async ({
  page,
  fakeEa,
  triggerPoll,
}) => {
  await record(fakeEa, triggerPoll, [...goodThenBad(6, 60), ...goodThenBad(6)]);

  await page.goto("/analysis");
  const oneOnOnes = whyWeWin(page).getByRole("region", { name: "One-on-ones" });
  await expect(oneOnOnes).toContainText("10 of 12 matches");
  await expect(oneOnOnes).not.toContainText("Small sample");

  await page.goto("/analysis?range=30d");
  await expect(oneOnOnes).toContainText("5 of 6 matches");
  await expect(oneOnOnes).toContainText("Small sample");
});
