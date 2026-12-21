/**
 * CLUBS-112: the State of the club is written from what comes before the
 * shots, the same reasons Analysis gives, and never from the shots.
 */
import { promptText } from "./support/fake-anthropic.ts";
import { goodThenBad } from "./support/lead-reasons.ts";
import { withShots } from "./support/match-builders.ts";
import { record } from "./support/record.ts";
import { expect, test } from "./support/test.ts";

test("the State of the club is given one-on-ones and winning the ball back as reasons, never shots", async ({
  fakeEa,
  fakeAnthropic,
  triggerPoll,
}) => {
  for (const variant of ["leagueMatch", "playoffMatch", "friendlyMatch"]) {
    await fakeEa.setPayload("clubs/matches", [], variant);
  }
  // Three times the shots in the good half, which used to be the top finding.
  const builds = goodThenBad(10).map((body, i) =>
    withShots(body, i < 10 ? 15 : 5),
  );
  await record(fakeEa, triggerPoll, builds);

  const prompts = (await fakeAnthropic.requests())
    .map(({ body }) => promptText(body))
    .filter((text) => text.includes('"whyWeWinAndLose"'));
  const prompt = prompts.at(-1) ?? "";
  const data = /<data>\n(.*)\n<\/data>/s.exec(prompt)?.[1] ?? "null";
  const { club } = JSON.parse(data);

  // Nothing else in it says why we win: no findings, no after a result.
  expect(Object.keys(club).sort()).toEqual([
    "allTimeRecord",
    "last10Results",
    "recentSessions",
    "squad",
    "squadByJob",
    "whyWeWinAndLose",
  ]);
  const wentWell = { played: 10, won: 9, winPercentage: "90%" };
  const wentBadly = { played: 10, won: 1, winPercentage: "10%" };
  expect(club.whyWeWinAndLose.beforeAnyoneShoots).toMatchObject([
    {
      what: expect.stringContaining("One-on-ones"),
      wentWell,
      wentBadly,
      smallSample: false,
    },
    {
      what: expect.stringContaining("Winning the ball back"),
      wentWell,
      wentBadly,
      smallSample: false,
    },
  ]);
  const { moreOfInWins, moreOfInDrawsAndDefeats } = club.whyWeWinAndLose;
  expect(moreOfInWins).toContainEqual(
    expect.objectContaining({
      finding: expect.stringContaining("interceptions"),
      whoShowsItMost: expect.objectContaining({ name: "Kabeeble" }),
    }),
  );
  expect(moreOfInDrawsAndDefeats).not.toHaveLength(0);
  expect(JSON.stringify(club.whyWeWinAndLose)).not.toMatch(
    /shots per 90|shots on target/i,
  );
});
