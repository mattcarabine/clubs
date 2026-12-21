/**
 * Analysis's "Why we win" and "Why we lose" (CLUBS-95): up to three stats
 * each, the ones that differ most between Wins and Dropped Points, with the
 * figures either side and the Squad Member who shows it most. The full table
 * of stats (CLUBS-93) folds away underneath.
 */
import { Link } from "react-router";

import { EmptyState, SectionHeading, SmallSampleTag, Tag } from "~/components";
import { JOB_WORDS } from "~/lib/domain";
import { playerJobPath } from "~/lib/paths";
import type { PerformanceRow } from "~/stats/outcome-split";
import type { ResultDriver, ResultDrivers } from "~/stats/result-drivers";

import { OutcomeTables } from "./outcome-table";

const PANELS = {
  win: {
    title: "Why we win",
    rule: "border-win",
    empty: "Nothing we do stands out in our wins yet.",
  },
  lose: {
    title: "Why we lose",
    rule: "border-loss",
    empty: "Nothing stands out in our draws and defeats yet.",
  },
} as const;

export function DriversSection({
  drivers,
  performance,
}: {
  drivers: ResultDrivers;
  performance: readonly PerformanceRow[];
}) {
  return (
    <section aria-label="Why we win and lose">
      <SectionHeading
        title="Why we win, why we lose"
        subtitle="What changes most between our wins and our draws and defeats, and who shows it most. A pattern in these matches, not proof."
      />
      <DriverPanels drivers={drivers} />
      <details className="mt-4">
        <summary className="cursor-pointer font-display font-bold text-ink-soft text-lg uppercase tracking-wide hover:text-ink">
          Every stat, wins vs draws and defeats
        </summary>
        <p className="mt-2 mb-3 text-ink-muted text-sm">
          What we and our opponents do differently when we win, biggest
          differences first. Counts are per 90 minutes, and the gap is wins
          minus draws and defeats.
        </p>
        <OutcomeTables performance={performance} />
      </details>
    </section>
  );
}

function DriverPanels({ drivers }: { drivers: ResultDrivers }) {
  if (drivers.win.length === 0 && drivers.lose.length === 0) {
    return (
      <EmptyState
        title="No clear reasons yet"
        description="Nothing separates our wins from our draws and defeats in these matches. More matches may show something."
      />
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-x-6">
      {(["win", "lose"] as const).map((side) => (
        <section
          key={side}
          aria-label={PANELS[side].title}
          className={`min-w-0 border-t-2 bg-shale-900 ${PANELS[side].rule}`}
        >
          <h3 className="px-4 pt-3 font-display font-bold text-2xl text-ink uppercase tracking-wide">
            {PANELS[side].title}
          </h3>
          {drivers[side].length > 0 ? (
            <ol>
              {drivers[side].map((driver) => (
                <DriverItem key={driver.id} driver={driver} />
              ))}
            </ol>
          ) : (
            <p className="px-4 py-3 text-ink-soft text-sm">
              {PANELS[side].empty}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

function DriverItem({ driver }: { driver: ResultDriver }) {
  const { player } = driver;
  return (
    <li className="flex flex-col gap-2 border-shale-700 border-b px-4 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <Tag>
          {driver.club === "opponent" ? "Opponents: " : ""}
          {driver.label}
        </Tag>
        {driver.smallSample && <SmallSampleTag />}
      </div>
      <p className="font-semibold text-ink">{driver.text}.</p>
      <Figures wins={driver.wins} dropped={driver.dropped} />
      {player && (
        <p className="text-ink-soft text-sm">
          <Link
            to={playerJobPath(player.playerId, player.job)}
            className="font-semibold text-sound-300 hover:underline"
          >
            {player.name}
          </Link>{" "}
          shows it most {JOB_WORDS[player.job].where}: {player.wins} in wins,{" "}
          {player.dropped} in draws and defeats.
        </p>
      )}
    </li>
  );
}

/** The figure in Wins and in Dropped Points, each named. */
function Figures({ wins, dropped }: { wins: string; dropped: string }) {
  return (
    <dl className="flex gap-6 tabular">
      {(
        [
          ["Wins", wins],
          ["Draws and defeats", dropped],
        ] as const
      ).map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-2">
          <dd className="font-display font-extrabold text-3xl text-ink leading-none">
            {value}
          </dd>
          <dt className="font-display font-bold text-ink-muted text-sm uppercase tracking-wide">
            {label}
          </dt>
        </div>
      ))}
    </dl>
  );
}
