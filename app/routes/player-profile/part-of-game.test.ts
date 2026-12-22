import { expect, test } from "vitest";

import { EVENT_STAT_IDS, eventStatsIn } from "~/stats/event-stats";

import { PARTS } from "./part-of-game";

test("between them the tabs show every stat we have on a squad member, once", () => {
  const shown = Object.values(PARTS).flatMap(({ groups }) =>
    groups.flatMap((group) => eventStatsIn(group)),
  );
  expect([...shown].sort()).toEqual([...EVENT_STAT_IDS].sort());
});
