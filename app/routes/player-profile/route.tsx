/**
 * A Squad Member's profile (CLUBS-10). Influence (CLUBS-85) is
 * their share of what the team does, what they add and give away beside a
 * typical opponent, and what goes with winning, all from Match Events. Then
 * form charts, "How they play" and best Matches over the filtered
 * Appearances, plus EA's own season and career totals (CLUBS-19) and build
 * history, which the filter does not touch.
 *
 * It is split by Job (CLUBS-107): one overall line, the Jobs side by side,
 * then everything else over one Job at a time, picked with `JobFilter`.
 */
import { env } from "cloudflare:workers";
import { data, Link, useSearchParams } from "react-router";

import { latestWriteups, writeupHistory } from "~/ai/writeups";

import {
  ChartFrame,
  ChartLegend,
  chipClassName,
  EmptyState,
  FilterBar,
  FormBadge,
  JobFilter,
  LineChart,
  LondonTime,
  MilestoneList,
  PageHeader,
  RouteError,
  SectionHeading,
  StackedColumnChart,
  StatGrid,
  StatTile,
} from "~/components";
import { getDb } from "~/db/client";
import { JOB_WORDS, JOBS, type Job } from "~/lib/domain";
import { formatLondonShortDate } from "~/lib/london-time";
import {
  formatCount,
  formatDecimal,
  formatPercentage,
} from "~/lib/number-format";
import { pageMeta } from "~/lib/page-meta";
import {
  comparePath,
  getPlayerProfile,
  listMilestones,
  playerSummaryKey,
  RECENT_WINDOW,
  resolveStatsFilter,
  statsFilterFromRequest,
} from "~/stats";
import { playerPreview } from "~/stats/link-preview";

import type { Route } from "./+types/route";
import { BestMatches } from "./best-matches";
import { BuildPlate, BuildProgression } from "./build";
import { PlayerChoices, playerChoicesSubtitle } from "./choices";
import { COACHING_WEEKS_SHOWN, CoachingNotes } from "./coaching-notes";
import { EaTotals } from "./ea-totals";
import { Giveaways, hasGiveaways } from "./giveaways";
import { Influence } from "./influence";
import { JobTable } from "./job-table";
import { OutcomeSplitPanel } from "./outcome-split-panel";
import { PlayStyle } from "./play-style";
import { PlayerSummary } from "./player-summary";
import { RecentChangesPanel } from "./recent-changes";

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData) {
    return pageMeta({
      title: "A Bloo Bloo — Squad Member not found",
      description: "No Squad Member has this ID.",
      path: location.pathname,
    });
  }
  const { member, overall } = loaderData.profile;
  return pageMeta({
    ...playerPreview(member.name, overall),
    path: location.pathname,
    type: "article",
  });
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <RouteError
      error={error}
      subject="Squad Member"
      notFoundDescription="No Squad Member has this ID. Squad Members appear here after their first Appearance."
      back={{ to: "/squad", children: "Squad" }}
    />
  );
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const db = getDb(env.DB);
  const filter = await resolveStatsFilter(db, statsFilterFromRequest(request));
  const [profile, coachingNotes, written, milestones] = await Promise.all([
    getPlayerProfile(db, params.playerId, filter),
    writeupHistory(db, "coaching", params.playerId, COACHING_WEEKS_SHOWN),
    latestWriteups(
      db,
      "player-summary",
      JOBS.map((job) => playerSummaryKey(params.playerId, job)),
    ),
    listMilestones(db, env.EA_CLUB_NAME, {
      who: { playerId: params.playerId },
      limit: PROFILE_MILESTONES,
    }),
  ]);
  if (!profile) throw data("Not Found", { status: 404 });
  // The Job the page counts, or with no Appearance to count, any written about.
  const { countedJob } = profile;
  const summary =
    (countedJob ? [countedJob] : JOBS).flatMap((job) => {
      const piece = written.get(playerSummaryKey(params.playerId, job));
      return piece ? [{ job, ...piece }] : [];
    })[0] ?? null;
  return {
    clubName: env.EA_CLUB_NAME,
    filter,
    profile,
    coachingNotes,
    summary,
    milestones,
  };
}

/** The latest Milestones a profile shows; the Milestones page has the rest. */
const PROFILE_MILESTONES = 4;

const RATING_SERIES = [
  { id: "rating", label: "Match rating" },
  { id: "rolling", label: "5-Match average" },
] as const;

const CONTRIBUTION_SERIES = [
  { id: "goals", label: "Goals" },
  { id: "assists", label: "Assists" },
] as const;

export default function PlayerProfile({ loaderData }: Route.ComponentProps) {
  const { clubName, filter, profile, coachingNotes, summary, milestones } =
    loaderData;
  const { member, overall, totals, form, build, career, season } = profile;
  const labels = form.map((p) => formatLondonShortDate(p.playedAt));
  const latestBuild = build.at(-1) ?? null;
  // The Job everything under the picker counts; null when none is known.
  const counted = profile.countedJob;
  const jobs = profile.jobs.map(({ job }) => job);
  // Who the yardstick is: opponents in the one Job counted.
  const against = counted
    ? `typical opposing ${JOB_WORDS[counted].player}`
    : "typical opponent";
  const events = profile.events;

  return (
    <>
      <PageHeader
        title={member.name}
        badge={
          profile.formIndicator && (
            <FormBadge
              status={profile.formIndicator.status}
              detail={profile.formIndicator.text}
            />
          )
        }
        subtitle={
          <>
            {member.personaName && member.personaName !== member.name && (
              <>
                {member.personaName}
                <span aria-hidden className="mx-2 text-shale-600">
                  /
                </span>
              </>
            )}
            Tracking since{" "}
            <LondonTime date={member.trackedSince} format="day" />
            {member.former && (
              <span className="ml-3 bg-shale-800 px-2 py-0.5 text-ink-muted text-sm">
                Former Squad Member
              </span>
            )}
          </>
        }
        aside={
          <div className="flex flex-wrap items-center gap-3">
            <BuildPlate build={latestBuild} />
            <CompareLink playerId={member.playerId} />
          </div>
        }
      />

      <FilterBar filter={filter} />

      {/* The one line that adds every Job together. */}
      <section aria-label="Every match" className="mb-8">
        <StatGrid>
          <StatTile label="Played" value={overall.appearances} featured />
          <StatTile label="Goals" value={overall.goals} />
          <StatTile label="Assists" value={overall.assists} />
          <StatTile label="Man of the match" value={overall.manOfTheMatch} />
        </StatGrid>
      </section>

      {/* With one Job, the sections below already say all of this. */}
      {jobs.length > 1 && (
        <section aria-label="Job by job" className="mb-8">
          <SectionHeading
            title="Job by job"
            subtitle="Each figure is set against a typical opponent doing the same job. Most are per 90 minutes."
          />
          <JobTable jobs={profile.jobs} />
        </section>
      )}

      {/* Not filtered, nor by Job: each week's notes cover that week's Competitive Matches. */}
      <CoachingNotes notes={coachingNotes} />

      {jobs.length > 1 && counted && (
        <div className="mt-10">
          <SectionHeading
            title={`More on ${member.name}`}
            subtitle={`Everything from here on is their ${formatCount(totals.appearances, "match", "matches")} ${JOB_WORDS[counted].where}.`}
          />
          <JobFilter jobs={jobs} value={counted} />
        </div>
      )}

      {form.length > 0 && (
        <section aria-label="Tracked totals" className="mb-8">
          <StatGrid>
            <StatTile
              label="Average rating"
              value={formatDecimal(totals.averageRating)}
              trend={form
                .slice(-10)
                .flatMap((p) => (p.rating === null ? [] : [p.rating]))}
              featured
            />
            <StatTile label="Appearances" value={totals.appearances} />
            <StatTile
              label="Goals + assists"
              value={totals.goalContributions}
            />
            <StatTile
              label="Pass completion"
              value={formatPercentage(totals.passPercentage)}
            />
          </StatGrid>
        </section>
      )}

      {summary && (
        <PlayerSummary name={member.name} job={summary.job} summary={summary} />
      )}

      {form.length > 0 && (
        <section aria-label="Influence" className="mb-8">
          <SectionHeading
            title="Influence"
            subtitle={
              events
                ? `How much of what we do comes from ${member.name}, good and bad, over ${formatCount(events.appearances, "match", "matches")}${counted ? ` ${JOB_WORDS[counted].where}` : ""}`
                : undefined
            }
          />
          {events ? (
            <Influence name={member.name} events={events} against={against} />
          ) : (
            <EmptyState
              title="No detailed stats in these matches"
              description="EA sent none of the detail behind this section for these matches."
            />
          )}
        </section>
      )}

      {form.length === 0 ? (
        <div className="mb-8">
          <EmptyState
            title="No Appearances in these filters"
            description="Widen the Match Types or dates to see this Squad Member's form."
          />
        </div>
      ) : (
        <>
          <section aria-label="Recent changes" className="mb-8">
            <SectionHeading
              title="Recent changes"
              subtitle={`The last ${RECENT_WINDOW} Appearances against the ones before${counted ? `, ${JOB_WORDS[counted].where}` : ""}`}
            />
            <RecentChangesPanel
              name={member.name}
              changes={profile.recentChanges}
            />
          </section>

          {events && hasGiveaways(events) && (
            <section aria-label="How they give the ball away" className="mb-8">
              <SectionHeading
                title="How they give the ball away"
                subtitle="Passes that go astray, and the ball lost when tackled or dribbling"
              />
              <Giveaways events={events} against={against} />
            </section>
          )}

          {events?.choices && (
            <section aria-label="Choices on the ball" className="mb-8">
              <SectionHeading
                title="Choices on the ball"
                subtitle={playerChoicesSubtitle(events.choices, against)}
              />
              <PlayerChoices
                name={member.name}
                choices={events.choices}
                against={against}
              />
            </section>
          )}

          {events && (
            <section aria-label="How they play" className="mb-8">
              <SectionHeading
                title="How they play"
                subtitle={`Each figure beside a ${against}`}
              />
              <PlayStyle events={events} against={against} />
            </section>
          )}

          <div className="mb-8 grid gap-6 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <ChartFrame
                title="Match rating"
                subtitle={`${chartCoverage(form.length, counted)}, with the rolling 5-Match average`}
                legend={<ChartLegend entries={RATING_SERIES} />}
              >
                <LineChart
                  label="Match rating"
                  labels={labels}
                  series={[
                    {
                      ...RATING_SERIES[0],
                      values: form.map((p) => p.rating),
                    },
                    {
                      ...RATING_SERIES[1],
                      values: form.map((p) => p.ratingRolling),
                    },
                  ]}
                  formatValue={formatDecimal}
                  height={260}
                />
              </ChartFrame>
            </div>
            <section aria-label="Best Matches" className="min-w-0">
              <SectionHeading title="Best Matches" subtitle="Top 5 by rating" />
              <BestMatches appearances={profile.bestMatches} />
            </section>
          </div>

          <div className="mb-8 grid gap-6 lg:grid-cols-2">
            <ChartFrame
              title="Goal contributions"
              subtitle={`${totals.goals} goals and ${totals.assists} assists, by Appearance`}
              legend={<ChartLegend entries={CONTRIBUTION_SERIES} mark="box" />}
            >
              <StackedColumnChart
                label="Goal contributions"
                labels={labels}
                series={[
                  {
                    ...CONTRIBUTION_SERIES[0],
                    values: form.map((p) => p.goals),
                  },
                  {
                    ...CONTRIBUTION_SERIES[1],
                    values: form.map((p) => p.assists),
                  },
                ]}
              />
            </ChartFrame>
            <ChartFrame
              title="Pass completion"
              subtitle="Passes completed in each Appearance"
            >
              <LineChart
                label="Pass completion"
                labels={labels}
                series={[
                  {
                    id: "pass",
                    label: "Pass %",
                    values: form.map((p) => p.passPercentage),
                  },
                ]}
                formatValue={formatPercentage}
                height={200}
              />
            </ChartFrame>
          </div>

          <section aria-label="Wins vs draws and defeats" className="mb-8">
            <SectionHeading
              title="Wins vs draws and defeats"
              subtitle={`${chartCoverage(form.length, counted)}, per 90 minutes`}
            />
            <OutcomeSplitPanel
              split={profile.outcomeSplit}
              swing={profile.swing}
              consistency={profile.consistency}
            />
          </section>
        </>
      )}

      {milestones.length > 0 && (
        <section aria-label="Milestones" className="mb-8">
          <SectionHeading
            title="Milestones"
            subtitle="Their latest landmarks and standout performances"
            aside={
              <Link
                to={`/milestones?who=${member.playerId}`}
                className="text-sm text-sound-300 underline-offset-4 hover:underline"
              >
                All their Milestones
              </Link>
            }
          />
          <MilestoneList
            clubName={clubName}
            milestones={milestones}
            showProfile={false}
            className="grid gap-3 lg:grid-cols-2"
          />
        </section>
      )}

      <section aria-label="EA totals" className="mb-8">
        <SectionHeading
          title="EA totals"
          subtitle="EA's own numbers, including Matches from before tracking began"
        />
        <EaTotals
          career={career}
          season={season}
          trackedAppearances={overall.appearances}
        />
      </section>

      <section aria-label="Build progression" className="min-w-0">
        <SectionHeading
          title="Build progression"
          subtitle="Overall and position from EA"
        />
        <BuildProgression history={build} />
      </section>
    </>
  );
}

/** "Compare to…": this Squad Member as A on the compare page, with the filter carried over. */
function CompareLink({ playerId }: { playerId: string }) {
  const [searchParams] = useSearchParams();
  return (
    <Link
      to={comparePath(searchParams, [playerId])}
      className={`${chipClassName(false)} inline-flex items-center`}
    >
      Compare to…
    </Link>
  );
}

/** The Matches the charts cover: "12 matches", or "2 matches up front" when one Job counts. */
function chartCoverage(matchCount: number, counted: Job | null): string {
  const matches = formatCount(matchCount, "match", "matches");
  return counted ? `${matches} ${JOB_WORDS[counted].where}` : matches;
}
