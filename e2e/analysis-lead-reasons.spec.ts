/**
 * CLUBS-112: "Why we win, why we lose" leads with one-on-ones and winning the
 * ball back, and shooting is never a reason.
 */
import { whyWeWin } from "./support/analysis.ts";
import { goodThenBad } from "./support/lead-reasons.ts";
import { record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

test.beforeEach(async ({ fakeEa }) => {
  // Only the Matches each test adds, so every figure is exact.
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
});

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

  // They come before the panels.
  await expect(section.getByRole("heading", { level: 3 }).first()).toHaveText(
    "One-on-ones",
  );

  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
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
