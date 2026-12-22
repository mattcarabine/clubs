/**
 * A Session (CLUBS-34): one evening's run of Matches, whatever the filter. Its
 * record, its Matches in order, its recap once it is over (CLUBS-35) beside
 * everyone who played, where it ranks among our Sessions, and more numbers
 * folded away.
 */
import { env } from "cloudflare:workers";
import { data } from "react-router";

import { latestWriteup, matchHeadlines } from "~/ai/writeups";
import {
  AiWriteup,
  BackLink,
  DataTable,
  type DataTableColumn,
  Disclosure,
  LineChart,
  LondonTime,
  MatchBlocks,
  PageLede,
  PageTitle,
  PERFORMER_COLUMNS,
  RouteError,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { formatLondonTimeSpan } from "~/lib/london-time";
import { pageMeta } from "~/lib/page-meta";
import { playerPath } from "~/lib/paths";
import { firstSentence, restOfText } from "~/lib/text";
import {
  cumulativePoints,
  getSession,
  recordSentence,
  type UsualComparisonRow,
} from "~/stats";
import { sessionPreview } from "~/stats/link-preview";

import type { Route } from "./+types/session";
import { SessionStandoutsSection } from "./session-standouts";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) {
    return pageMeta({
      title: "A Bloo Bloo — Session not found",
      description: "We have no session at this address.",
      path: location.pathname,
    });
  }
  // CLUBS-35: pass the AI Session recap here once it lands, as
  // sessionPreview's second argument; its first sentence joins the
  // description, unlabelled.
  return pageMeta({
    ...sessionPreview(loaderData.session),
    path: location.pathname,
    type: "article",
  });
}

export async function loader({ params }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const [session, recap] = await Promise.all([
    getSession(db, params.sessionId),
    latestWriteup(db, "session", params.sessionId),
  ]);
  if (!session) throw data("Session not found", { status: 404 });
  return {
    session,
    recap,
    headlines: await matchHeadlines(db, session.matches),
    points: cumulativePoints(session.matches.map((m) => m.outcome)),
  };
}

const USUAL_COLUMNS: DataTableColumn<UsualComparisonRow>[] = [
  { id: "label", header: "Stat", cell: (row) => row.label },
  {
    id: "value",
    header: "This session",
    cell: (row) => row.value,
    align: "right",
  },
  { id: "usual", header: "Usual", cell: (row) => row.usual, align: "right" },
];

export default function Session({ loaderData }: Route.ComponentProps) {
  const { session, recap, headlines, points } = loaderData;
  const { matches, record, players, usual, standouts } = session;
  const story = recap && restOfText(recap.text);
  return (
    <>
      <BackLink to="/">All matches</BackLink>
      <header className="mb-8">
        <p className="mb-2 text-ink-soft text-lg">
          Session on <LondonTime date={session.start} format="day" />,{" "}
          {formatLondonTimeSpan(session.start, session.end)}
        </p>
        <PageTitle>{recordSentence(record)}</PageTitle>
        {recap && <PageLede>{firstSentence(recap.text)}</PageLede>}
        <p className="mt-3 text-ink-muted">
          {record.goalsFor} scored, {record.goalsAgainst} conceded
        </p>
      </header>

      <div className="grid grid-cols-1 gap-12 lg:gap-14">
        <section aria-label="Matches">
          <MatchBlocks matches={matches} headlines={headlines} />
        </section>

        <div
          className={`grid grid-cols-1 gap-12 ${story ? "lg:grid-cols-2" : ""}`}
        >
          {recap && story && (
            <section aria-label="How it went" className="min-w-0">
              <SectionHeading title="How it went" />
              <AiWriteup
                label="Session recap"
                text={story}
                writtenAt={recap.writtenAt}
              />
            </section>
          )}
          <section aria-label="Who played" className="min-w-0">
            <SectionHeading title="Who played" />
            <DataTable
              caption="Who played"
              columns={PERFORMER_COLUMNS}
              rows={players}
              rowKey={(p) => p.playerId}
              rowHref={(p) => playerPath(p.playerId)}
              initialSort={{ columnId: "goalContributions", direction: "desc" }}
            />
          </section>
        </div>

        {standouts && <SessionStandoutsSection standouts={standouts} />}

        <MoreNumbers
          usual={usual}
          // One Match is a one-point chart: say nothing rather than draw it.
          points={points.length > 1 ? points : null}
        />
      </div>
    </>
  );
}

/** The averages beside our usual and the running points, folded away. */
function MoreNumbers({
  usual,
  points,
}: {
  usual: UsualComparisonRow[] | null;
  points: number[] | null;
}) {
  if (!usual && !points) return null;
  return (
    <Disclosure label="More numbers from this session">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        {usual && (
          <section aria-label="Beside our usual" className="min-w-0">
            <SectionHeading
              title="Beside our usual"
              subtitle="This session's averages and those of every match we've played."
            />
            <DataTable
              caption="Beside our usual"
              columns={USUAL_COLUMNS}
              rows={usual}
              rowKey={(row) => row.id}
            />
          </section>
        )}
        {points && (
          <section aria-label="Points as it went" className="min-w-0">
            <SectionHeading
              title="Points as it went"
              subtitle="Three for a win and one for a draw."
            />
            <LineChart
              label="Points as it went"
              labels={points.map((_, i) => `Match ${i + 1}`)}
              series={[{ id: "pts", label: "Points", values: points }]}
              integerTicks
            />
          </section>
        )}
      </div>
    </Disclosure>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <RouteError
      error={error}
      subject="session"
      notFoundDescription="We have no session at this address. It may be from before this site started."
      back={{ to: "/", children: "All matches" }}
    />
  );
}
