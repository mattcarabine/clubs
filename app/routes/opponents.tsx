import { env } from "cloudflare:workers";
import { Link } from "react-router";

import {
  DataTable,
  type DataTableColumn,
  Disclosure,
  EmptyState,
  FilterBar,
  LondonTime,
  numberColumn,
  OUTCOME_FILL,
  PageHeader,
} from "~/components";
import { getDb } from "~/db/client";
import { OUTCOME_VERB, type Outcome } from "~/lib/domain";
import {
  formatCount,
  formatPercentage,
  formatSigned,
} from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import { opponentPath } from "~/lib/paths";
import {
  isDefaultStatsFilter,
  type OpponentRecord,
  opponentRecords,
  statsFilterFromRequest,
} from "~/stats";

import type { Route } from "./+types/opponents";

export function meta({ location }: Route.MetaArgs) {
  return pageMeta({
    title: "A Bloo Bloo — Opponents",
    description: "Our record against every club we have played.",
    path: location.pathname,
  });
}

export async function loader({ request }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const filter = statsFilterFromRequest(request);
  const opponents = await opponentRecords(db, filter);
  return { filter, opponents };
}

const COLUMNS: DataTableColumn<OpponentRecord>[] = [
  {
    id: "opponent",
    header: "Opponent",
    cell: (o) => (
      // Long club names truncate on phones so the stats stay in view.
      <span className="block max-w-36 truncate sm:max-w-none" title={o.name}>
        {o.name}
      </span>
    ),
    sortValue: (o) => o.name,
    firstSort: "asc",
  },
  numberColumn("played", "P", (o) => o.record.played),
  numberColumn("wins", "W", (o) => o.record.wins),
  numberColumn("draws", "D", (o) => o.record.draws),
  numberColumn("losses", "L", (o) => o.record.losses),
  numberColumn("goalsFor", "GF", (o) => o.record.goalsFor),
  numberColumn("goalsAgainst", "GA", (o) => o.record.goalsAgainst),
  numberColumn(
    "goalDifference",
    "GD",
    (o) => o.record.goalDifference,
    formatSigned,
  ),
  numberColumn(
    "winPercentage",
    "Win %",
    (o) => o.record.winPercentage,
    formatPercentage,
  ),
  {
    id: "lastMet",
    header: "Last met",
    align: "right",
    cell: (o) => <LondonTime date={o.lastMet} format="day" />,
    sortValue: (o) => o.lastMet.getTime(),
  },
];

export default function Opponents({ loaderData }: Route.ComponentProps) {
  const { filter, opponents } = loaderData;
  const metAgain = opponents.filter((o) => o.record.played > 1);
  const metOnce = opponents.filter((o) => o.record.played === 1);
  return (
    <>
      <PageHeader
        title="Opponents"
        subtitle={
          opponents.length > 0
            ? opponentsSummary(opponents, metAgain)
            : undefined
        }
      />
      <FilterBar filter={filter} />

      {opponents.length === 0 && (
        <EmptyState
          title="No opponents yet"
          description={
            isDefaultStatsFilter(filter)
              ? "Clubs show up here once we have played them."
              : "No matches fit these filters. Try more match types or dates."
          }
        />
      )}
      {metAgain.length > 0 && (
        <DataTable
          caption="Clubs we've met more than once"
          columns={COLUMNS}
          rows={metAgain}
          rowKey={(o) => o.clubId}
          rowHref={(o) => opponentPath(o.clubId)}
          initialSort={{ columnId: "played", direction: "desc" }}
        />
      )}
      {metAgain.length === 0 && metOnce.length > 0 && (
        <MetOnce opponents={metOnce} />
      )}
      {/* Most clubs come round only once, so they wait behind the ones that don't. */}
      {metAgain.length > 0 && metOnce.length > 0 && (
        <Disclosure
          label={`${formatCount(metOnce.length, "club", "clubs")} we've met once`}
          className="mt-6"
        >
          <MetOnce opponents={metOnce} />
        </Disclosure>
      )}
    </>
  );
}

/** "74 clubs, 6 of them met more than once." */
function opponentsSummary(
  opponents: readonly OpponentRecord[],
  metAgain: readonly OpponentRecord[],
): string {
  const clubs = formatCount(opponents.length, "club", "clubs");
  if (metAgain.length === 0) return `${clubs}, none met twice so far.`;
  return `${clubs}, ${metAgain.length} of them met more than once.`;
}

/**
 * Clubs met once: a record of one Match is just its result, so each is that
 * result and when it was, the most recent first.
 */
function MetOnce({ opponents }: { opponents: readonly OpponentRecord[] }) {
  return (
    <ul
      aria-label="Clubs we've met once"
      className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3"
    >
      {opponents.map((opponent) => {
        const { goalsFor, goalsAgainst } = opponent.record;
        const outcome = onlyOutcome(opponent);
        return (
          <li key={opponent.clubId} className="border-shale-700 border-t">
            <Link
              to={opponentPath(opponent.clubId)}
              className="group flex items-center gap-3.5 py-2.5"
            >
              <span
                className={`flex h-9 w-16 shrink-0 items-center justify-center border-b-[3px] font-display font-extrabold text-2xl leading-none ${OUTCOME_FILL[outcome]}`}
              >
                {goalsFor}–{goalsAgainst}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-bold leading-snug group-hover:underline">
                  {opponent.name}
                </span>
                <span className="block text-ink-muted text-sm">
                  {OUTCOME_VERB[outcome]},{" "}
                  <LondonTime date={opponent.lastMet} format="day" />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** How the one Match against a club met once went. */
function onlyOutcome({ record }: OpponentRecord): Outcome {
  if (record.wins > 0) return "W";
  return record.draws > 0 ? "D" : "L";
}
