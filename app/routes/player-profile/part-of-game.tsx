import type { ReactNode } from "react";

import { EmptyState, MixBar, SectionHeading, VersusBars } from "~/components";
import {
  EVENT_STAT_GROUPS,
  type EventStatGroup,
  eventStatsIn,
  type PlayerEventProfile,
  type StyleMix,
  type TeamShare,
} from "~/stats/event-stats";

import { shareRows, statRows, type Versus, yardstickNote } from "./figures";

type PartOfGame = {
  groups: readonly EventStatGroup[];
  shares: readonly TeamShare["id"][];
  mixes: readonly { id: StyleMix["id"]; label: string; unit: string }[];
};

/** What each of the three tabs about their game covers; together, every Event Stat. */
export const PARTS = {
  attacking: {
    groups: ["attacking", "onTheBall"],
    shares: ["goals", "shotsOnTarget"],
    mixes: [{ id: "shots", label: "Where they shoot from", unit: "shots" }],
  },
  passing: {
    groups: ["passing"],
    shares: ["ballLost"],
    mixes: [
      { id: "passDirection", label: "Which way they pass", unit: "passes" },
      { id: "passLength", label: "How far they pass", unit: "passes" },
    ],
  },
  defending: {
    groups: ["defending", "discipline"],
    shares: ["ballWon"],
    mixes: [
      { id: "ballWon", label: "Where they win the ball back", unit: "times" },
    ],
  },
} as const satisfies Record<string, PartOfGame>;

export type PartId = keyof typeof PARTS;

/**
 * One part of a squad member's game (CLUBS-115): every figure in it beside a
 * typical opponent doing the same job, then their share of what the team did
 * and how it is spread (where they shoot from, which way they pass).
 */
export function PartOfGameTab({
  part,
  versus,
  events,
  aside,
  children,
}: {
  part: PartId;
  versus: Versus;
  events: PlayerEventProfile | null;
  /** What only this part has, beside the figures. */
  aside?: ReactNode;
  /** What only this part has, across the page under them. */
  children?: ReactNode;
}) {
  const { groups, shares: shareIds, mixes: mixInfo }: PartOfGame = PARTS[part];
  if (!events) {
    return (
      <div className="grid gap-14">
        <EmptyState
          title="No detailed stats in these matches"
          description="EA sent none of the detail behind this for these matches."
        />
        {children}
      </div>
    );
  }
  const shares = shareRows(versus.name, events, shareIds);
  const mixes = mixInfo.flatMap(({ id, ...info }) => {
    const mix = events.mixes.find((m) => m.id === id);
    return mix ? [{ ...mix, ...info }] : [];
  });
  const [lead, ...others] = groups.map((group) => (
    <section key={group} aria-label={groupLabel(group)} className="min-w-0">
      <SectionHeading
        title={groupLabel(group)}
        subtitle={yardstickNote(versus)}
      />
      <VersusBars
        label={groupLabel(group)}
        rows={statRows(versus, events, eventStatsIn(group))}
      />
    </section>
  ));
  return (
    <div className="grid gap-x-18 gap-y-14 lg:grid-cols-2">
      {lead}
      <div className="grid min-w-0 content-start gap-14">
        {others}
        {shares.length > 0 && (
          <section aria-label="Share of the team">
            <SectionHeading
              title="Share of the team"
              subtitle="An even share is what an equal split of our players' minutes would give them."
            />
            <VersusBars label="Share of the team" rows={shares} max={100} />
          </section>
        )}
        {mixes.length > 0 && (
          <div className="grid gap-6">
            {mixes.map((mix) => (
              <MixBar
                key={mix.id}
                label={mix.label}
                note={`of ${mix.total} ${mix.unit}`}
                parts={mix.parts}
              />
            ))}
          </div>
        )}
        {aside}
      </div>
      {children && (
        <div className="grid min-w-0 gap-14 lg:col-span-2">{children}</div>
      )}
    </div>
  );
}

function groupLabel(group: EventStatGroup): string {
  return EVENT_STAT_GROUPS.find(({ id }) => id === group)?.label ?? group;
}
