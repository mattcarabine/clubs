import { describe, expect, it } from "vitest";

import type { Job } from "~/lib/domain";

import {
  MIN_SUMMARY_APPEARANCES,
  summaryJobs,
  summarySubjects,
} from "./player-summary-brief";

const at = (iso: string) => new Date(`${iso}Z`);

function played(job: Job | null, times: number) {
  return Array.from({ length: times }, () => ({ job }));
}

describe("summaryJobs", () => {
  it("lists the Jobs done enough, most done first", () => {
    expect(
      summaryJobs([
        ...played("forward", MIN_SUMMARY_APPEARANCES),
        ...played("defensive-midfield", MIN_SUMMARY_APPEARANCES + 2),
        ...played("defence", MIN_SUMMARY_APPEARANCES - 1),
        ...played(null, MIN_SUMMARY_APPEARANCES),
      ]),
    ).toEqual(["defensive-midfield", "forward"]);
  });
});

describe("summarySubjects", () => {
  it("lists Squad Members with enough Appearances in a Job, as of the week they last played", () => {
    const counts = [
      {
        playerId: "2",
        job: "defensive-midfield" as const,
        played: MIN_SUMMARY_APPEARANCES,
        lastPlayedAt: at("2026-11-03T20:00:00"),
      },
      // A later Appearance elsewhere still moves the week on.
      {
        playerId: "2",
        job: "forward" as const,
        played: 1,
        lastPlayedAt: at("2026-11-12T21:00:00"),
      },
      // Five Appearances, but never five in one Job.
      {
        playerId: "1",
        job: "forward" as const,
        played: 3,
        lastPlayedAt: at("2026-11-12T21:00:00"),
      },
      {
        playerId: "1",
        job: "defence" as const,
        played: 2,
        lastPlayedAt: at("2026-11-12T21:00:00"),
      },
      // Enough, but in no Job we can tell.
      {
        playerId: "3",
        job: null,
        played: MIN_SUMMARY_APPEARANCES,
        lastPlayedAt: at("2026-11-12T21:00:00"),
      },
    ];
    expect(summarySubjects(counts)).toEqual([
      { playerId: "2", weekStart: "2026-11-09" },
    ]);
  });

  it("adds up a Job split over several rows, as Build Types split midfield", () => {
    const row = (played: number) => ({
      playerId: "4",
      job: "defensive-midfield" as const,
      played,
      lastPlayedAt: at("2026-11-12T21:00:00"),
    });
    expect(summarySubjects([row(3), row(MIN_SUMMARY_APPEARANCES - 3)])).toEqual(
      [{ playerId: "4", weekStart: "2026-11-09" }],
    );
    expect(summarySubjects([row(1), row(2)])).toEqual([]);
  });
});
