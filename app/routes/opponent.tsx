import { env } from "cloudflare:workers";
import { data } from "react-router";
import { matchHeadlines } from "~/ai/writeups";
import {
  BackLink,
  DataTable,
  EmptyState,
  FilterBar,
  LondonTime,
  MatchRow,
  MoreLink,
  PageHeader,
  PERFORMER_COLUMNS,
  RecordStrip,
  RouteError,
  SectionHeading,
} from "~/components";
import { getDb } from "~/db/client";
import { formatCount } from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import { playerPath } from "~/lib/paths";
import {
  getOpponent,
  listMatches,
  type OpponentDetail,
  squadLeaderboard,
  statsFilterFromRequest,
  summariseRecord,
} from "~/stats";
import { opponentPreview } from "~/stats/link-preview";

import type { Route } from "./+types/opponent";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) {
    return pageMeta({
      title: "A Bloo Bloo — Opponent not found",
      description: "We have not played a club at this address.",
      path: location.pathname,
    });
  }
  const { clubName, opponent, record } = loaderData;
  return pageMeta({
    ...opponentPreview(clubName, opponent.name, record),
    path: location.pathname,
    type: "article",
  });
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const filter = statsFilterFromRequest(request);
  const scope = { opponentClubId: params.clubId };
  const [opponent, matches, performers] = await Promise.all([
    getOpponent(db, params.clubId),
    listMatches(db, filter, scope),
    // Everyone who has played them counts, including Former Squad Members.
    squadLeaderboard(db, filter, { ...scope, includeFormer: true }),
  ]);
  if (!opponent) throw data("Not Found", { status: 404 });
  return {
    clubName: env.EA_CLUB_NAME,
    filter,
    opponent,
    matches,
    headlines: await matchHeadlines(db, matches),
    record: summariseRecord(matches),
    performers,
  };
}

export default function Opponent({ loaderData }: Route.ComponentProps) {
  const { filter, opponent, matches, headlines, record, performers } =
    loaderData;
  const firstMet = matches.at(-1)?.playedAt;
  return (
    <>
      <BackLink to="/opponents">All opponents</BackLink>
      <PageHeader
        title={opponent.name}
        subtitle={
          firstMet &&
          (matches.length === 1 ? (
            <>
              Met once, on <LondonTime date={firstMet} format="day" />
            </>
          ) : (
            <>
              {formatCount(matches.length, "match", "matches")} since{" "}
              <LondonTime date={firstMet} format="day" />
            </>
          ))
        }
        aside={
          opponent.latestRating && (
            <LatestRating rating={opponent.latestRating} />
          )
        }
      />
      <FilterBar filter={filter} />

      {matches.length === 0 ? (
        <EmptyState
          title="No matches against them"
          description="Nothing against them fits these filters. Try more match types or dates."
          action={<MoreLink to="/opponents">Back to all opponents</MoreLink>}
        />
      ) : (
        <>
          {/* The record of one match is its result, which is right below. */}
          {matches.length > 1 && (
            <section aria-label="Our record against them" className="mb-10">
              <RecordStrip record={record} />
            </section>
          )}
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
            <section aria-label="Matches" className="min-w-0">
              <SectionHeading title="Every meeting" />
              <ol className="divide-y divide-shale-700 border-shale-700 border-y">
                {matches.map((match) => (
                  <li key={match.matchId}>
                    <MatchRow
                      match={match}
                      headline={headlines[match.matchId]}
                      title={
                        <LondonTime date={match.playedAt} format="moment" />
                      }
                    />
                  </li>
                ))}
              </ol>
            </section>

            {/* Stays in view beside a long Match list on desktop. */}
            <section
              aria-label="Who played"
              className="min-w-0 lg:sticky lg:top-24 lg:self-start"
            >
              <SectionHeading
                title="Who played"
                subtitle="Most goals and assists against them first."
              />
              <DataTable
                caption="Who played"
                columns={PERFORMER_COLUMNS}
                rows={performers}
                rowKey={(p) => p.playerId}
                rowHref={(p) => playerPath(p.playerId)}
                initialSort={{
                  columnId: "goalContributions",
                  direction: "desc",
                }}
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}

/** The Opponent Rating at our latest rated Match against them, for the header. */
function LatestRating({
  rating,
}: {
  rating: NonNullable<OpponentDetail["latestRating"]>;
}) {
  return (
    <p className="flex items-baseline gap-2">
      <span className="text-ink-muted text-sm">Skill rating</span>
      <span className="font-display font-extrabold text-2xl text-ink tabular leading-none">
        {rating.skillRating}
      </span>
      <span className="text-ink-muted text-sm">
        at <LondonTime date={rating.playedAt} format="day" />
      </span>
    </p>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <RouteError
      error={error}
      subject="opponent"
      notFoundDescription="We have no match against a club at this address."
      back={{ to: "/opponents", children: "All opponents" }}
    />
  );
}
