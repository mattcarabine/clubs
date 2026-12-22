import type { ReactNode } from "react";

import { MixBar, VersusBars } from "~/components";
import { formatCount, formatPercentage } from "~/lib/number-format";
import {
  formatEventStat,
  type PlayerEventProfile,
  type ShareMix,
} from "~/stats/event-stats";

import { type Versus, yardstickRow } from "./figures";

type GiveawaysProps = {
  events: PlayerEventProfile;
  versus: Versus;
};

const COLUMN_TITLE = "mb-3 font-bold text-ink text-xl leading-tight";

const ballLostMix = (events: PlayerEventProfile) =>
  events.mixes.find((mix) => mix.id === "ballLost");

/** Whether there is anything to show, so the page can leave the heading out too. */
export function hasGiveaways(events: PlayerEventProfile): boolean {
  return events.giveaways !== null || ballLostMix(events) !== undefined;
}

/**
 * "How they give the ball away" (CLUBS-99): passes gone astray beside the
 * ball lost while on it (tackled, or a dribble or touch gone wrong, which EA
 * counts together) and where on the pitch that happens; the failed passes by
 * kind and direction; and how often each kind of pass comes off against a
 * typical opponent in the same job.
 */
export function Giveaways({ events, versus }: GiveawaysProps) {
  const { giveaways } = events;
  const onTheBall = [
    {
      label: "Every time they gave it away",
      mix: giveaways?.overall,
      unit: ["time", "times"],
    },
    {
      label: "Where they lose it on the ball",
      mix: ballLostMix(events),
      unit: ["time", "times"],
    },
  ] as const;
  const passes = [
    {
      label: "Passes that went astray, by kind",
      mix: giveaways?.byLength,
      unit: ["pass", "passes"],
    },
    {
      label: "Passes that went astray, by direction",
      mix: giveaways?.byDirection,
      unit: ["pass", "passes"],
    },
  ] as const;
  const passTypes = giveaways?.passTypes ?? [];
  return (
    <div className="grid gap-8">
      <MixColumn title="How it goes" mixes={onTheBall}>
        <VersusBars
          label="Lost on the ball"
          rows={[
            yardstickRow(versus, {
              ...events.lines.ballLost,
              title: "Lost on the ball",
              description:
                "Times they were tackled or lost a dribble or touch, per 90 minutes",
              format: (value) => formatEventStat("ballLost", value),
            }),
          ]}
        />
      </MixColumn>
      <MixColumn title="Passes that go astray" mixes={passes} />
      {passTypes.length > 0 && (
        <section aria-label="Passes that came off" className="min-w-0">
          <h3 className={COLUMN_TITLE}>Passes that came off</h3>
          <VersusBars
            label="Passes that came off"
            max={100}
            rows={passTypes.map(({ label, ...type }) =>
              yardstickRow(versus, {
                ...type,
                title: label,
                description: `${type.attempted - type.failed} of ${type.attempted} reached a teammate`,
                format: formatPercentage,
              }),
            )}
          />
        </section>
      )}
      <p className="text-ink-muted text-sm">
        Lost on the ball means tackled, or a dribble or touch gone wrong: EA
        counts those together. Less is better.
      </p>
    </div>
  );
}

/** A column of 100% bars, left out when none has anything to share out. */
function MixColumn({
  title,
  mixes,
  children,
}: {
  title: string;
  mixes: readonly {
    label: string;
    mix: ShareMix | null | undefined;
    unit: readonly [string, string];
  }[];
  children?: ReactNode;
}) {
  if (mixes.every(({ mix }) => !mix)) return null;
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className={COLUMN_TITLE}>{title}</h3>
      <div className="grid gap-5">
        {mixes.map(
          ({ label, mix, unit }) =>
            mix && (
              <MixBar
                key={label}
                label={label}
                note={`of ${formatCount(mix.total, unit[0], unit[1])}`}
                parts={mix.parts}
              />
            ),
        )}
        {children}
      </div>
    </section>
  );
}
