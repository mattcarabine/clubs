import { describe, expect, it } from "vitest";

import type { Job } from "~/lib/domain";

import { ALL_JOBS } from "./filter";
import {
  ATTACKING_BUILD_TYPE,
  chosenJob,
  inJob,
  jobCounts,
  jobOf,
} from "./jobs";

const apps = (...jobs: (Job | null)[]) => jobs.map((job, id) => ({ id, job }));

describe("jobOf", () => {
  it("splits midfielders by Build Type: 9 and up attack, 8 and below defend", () => {
    expect(ATTACKING_BUILD_TYPE).toBe(9);
    expect(jobOf("Midfielder", 8)).toBe("defensive-midfield");
    expect(jobOf("Midfielder", 5)).toBe("defensive-midfield");
    expect(jobOf("Midfielder", 9)).toBe("attacking-midfield");
    expect(jobOf("Midfielder", 13)).toBe("attacking-midfield");
  });

  it("goes by the Position Group alone everywhere else", () => {
    expect(jobOf("Forward", 5)).toBe("forward");
    expect(jobOf("Defender", 12)).toBe("defence");
    expect(jobOf("Goalkeeper", null)).toBe("goalkeeper");
  });

  it("never guesses at a midfielder with no Build Type, or a player with no position", () => {
    expect(jobOf("Midfielder", null)).toBeNull();
    expect(jobOf(null, 9)).toBeNull();
  });
});

describe("jobCounts", () => {
  it("lists the Jobs done, most Appearances first, ties up front first", () => {
    expect(
      jobCounts(
        apps(
          "defence",
          "defensive-midfield",
          null,
          "forward",
          "defensive-midfield",
        ),
      ),
    ).toEqual([
      { job: "defensive-midfield", appearances: 2 },
      { job: "forward", appearances: 1 },
      { job: "defence", appearances: 1 },
    ]);
  });
});

describe("inJob", () => {
  it("keeps one Job's Appearances, or all of them for null", () => {
    const all = apps("forward", null, "defence", "forward");
    expect(inJob(all, "forward").map((a) => a.id)).toEqual([0, 3]);
    expect(inJob(all, null)).toEqual(all);
  });
});

describe("chosenJob", () => {
  const offered: Job[] = ["defensive-midfield", "forward"];

  it("is the one picked when it is on offer, or else the first", () => {
    expect(chosenJob(offered, "forward")).toBe("forward");
    expect(chosenJob(offered, undefined)).toBe("defensive-midfield");
    expect(chosenJob(offered, "goalkeeper")).toBe("defensive-midfield");
    expect(chosenJob([], "forward")).toBeNull();
  });

  it('counts every Job for "all" only where the page allows it', () => {
    expect(chosenJob(offered, ALL_JOBS)).toBe("defensive-midfield");
    expect(chosenJob(offered, ALL_JOBS, { allowAll: true })).toBeNull();
  });
});
