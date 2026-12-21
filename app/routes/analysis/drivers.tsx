/**
 * Analysis's "Why we win, why we lose". First the Lead Reasons (CLUBS-112),
 * what a club does before any shot, as our Win % when it went well and when
 * it went badly. Then "Why we win" and "Why we lose" (CLUBS-95): up to three
 * stats each, the ones that differ most between Wins and Dropped Points, with the
 * figures either side and the Squad Member who shows it most. The full table
 * of stats (CLUBS-93) folds away underneath.
 */
import { Link } from "react-router";

import { EmptyState, SectionHeading, SmallSampleTag, Tag } from "~/components";
import { JOB_WORDS } from "~/lib/domain";
import { formatCount, formatPercentage } from "~/lib/number-format";
import { playerJobPath } from "~/lib/paths";
import {
  FEW_WON_BACK,
  type LeadReason,
  MANY_WON_BACK,
  type ReasonRecord,
} from "~/stats/lead-reasons";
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

const LEAD_REASONS: Record<
  LeadReason["id"],
  { title: string; meaning: string; good: string; bad: string }
> = {
  "one-on-ones": {
    title: "One-on-ones",
    meaning:
      "How often the player on the ball beats a defender instead of losing it.",
    good: "Better at it than them",
    bad: "Worse at it than them",
  },
  "won-back": {
    title: "Winning the ball back",
    meaning:
      "Interceptions, plus balls won in the middle and final thirds, per 90 minutes.",
    good: `${MANY_WON_BACK} or more`,
    bad: `Under ${FEW_WON_BACK}`,
  },
};

export function DriversSection({
  leadReasons,
  drivers,
  performance,
}: {
  leadReasons: readonly LeadReason[];
  drivers: ResultDrivers;
  performance: readonly PerformanceRow[];
}) {
  const hasLead = leadReasons.length > 0;
  return (
    <section aria-label="Why we win and lose">
      <SectionHeading
        title="Why we win, why we lose"
        subtitle="What goes with our wins, starting before anyone shoots, and who shows it most. A pattern in these matches, not proof."
      />
      {hasLead && (
        <div
          className={`mb-4 grid gap-4 lg:gap-x-6 ${leadReasons.length > 1 ? "lg:grid-cols-2" : ""}`}
        >
          {leadReasons.map((reason) => (
            <LeadReasonCard key={reason.id} reason={reason} />
          ))}
        </div>
      )}
      <DriverPanels drivers={drivers} hasLead={hasLead} />
      <ShotsLine performance={performance} />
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

function LeadReasonCard({ reason }: { reason: LeadReason }) {
  const { title, meaning, good, bad } = LEAD_REASONS[reason.id];
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-3 border-rave border-t-2 bg-shale-900 px-4 py-3"
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display font-bold text-2xl text-ink uppercase tracking-wide">
            {title}
          </h3>
          {reason.smallSample && <SmallSampleTag />}
        </div>
        <p className="text-ink-soft text-sm">{meaning}</p>
      </div>
      <dl className="grid grid-cols-2 gap-4">
        <ReasonSide label={good} record={reason.good} rule="border-win" />
        <ReasonSide label={bad} record={reason.bad} rule="border-loss" />
      </dl>
    </section>
  );
}

function ReasonSide({
  label,
  record,
  rule,
}: {
  label: string;
  record: ReasonRecord;
  rule: string;
}) {
  return (
    <div className={`min-w-0 border-l-2 pl-3 ${rule}`}>
      <dt className="text-ink-soft text-sm">{label}</dt>
      <dd>
        <span className="block font-display font-extrabold text-4xl text-ink leading-none">
          {formatPercentage(record.winPercentage)} won
        </span>
        <span className="text-ink-muted text-sm">
          {record.wins} of {formatCount(record.played, "match", "matches")}
        </span>
      </dd>
    </div>
  );
}

/**
 * Shots, named as part of the result and never as a reason (CLUBS-112).
 * Nothing unless we take clearly more in Wins.
 */
function ShotsLine({
  performance,
}: {
  performance: readonly PerformanceRow[];
}) {
  const shots = performance.find((row) => row.id === "shots");
  // Only when we take clearly more in wins: the other way round is no result.
  const more = shots?.ours.gap?.startsWith("+") && !shots.ours.level;
  if (!shots || !more || shots.opponent.gap === null) return null;
  const { ours, opponent } = shots;
  return (
    <p className="mt-3 text-ink-soft text-sm">
      Shots are part of the result, not a reason for it: we take {ours.wins} per
      90 minutes in wins and {ours.dropped} in draws and defeats. Opponents take{" "}
      {opponent.wins} and {opponent.dropped}.
    </p>
  );
}

function DriverPanels({
  drivers,
  hasLead,
}: {
  drivers: ResultDrivers;
  /** The Lead Reasons are above, so an empty pair of panels needs no words. */
  hasLead: boolean;
}) {
  if (drivers.win.length === 0 && drivers.lose.length === 0) {
    if (hasLead) return null;
    return (
      <EmptyState
        title="No clear reasons yet"
        description="Nothing before the shots separates our wins from our draws and defeats in these matches. More matches may show something."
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
