/**
 * Analysis's "Ups and downs" (CLUBS-110), which leads the page: where EA has
 * us now, then its Skill Rating (CLUBS-59) and Division (CLUBS-108) each time
 * they changed. All of it is EA's own numbers and includes Matches from before
 * tracking began, so it ignores the filters. `toDivisionSteps` runs in the
 * loader, so dates are formatted once, in London time, on the server.
 */
import {
  ChartFrame,
  EmptyState,
  LineChart,
  LondonTime,
  SectionHeading,
  type StatDelta,
  StatGrid,
  StatTile,
  StepChart,
  type StepChartPoint,
  type StepMarker,
} from "~/components";
import { formatLondonShortDate } from "~/lib/london-time";
import {
  formatCount,
  formatOptional,
  formatSigned,
  NO_VALUE,
} from "~/lib/number-format";
import type { ClubSnapshotSummary, UnlistedDay } from "~/stats";
import type { DivisionMove, DivisionStep } from "~/stats/division-history";
import { type DivisionNumber, divisionName } from "~/stats/divisions";

interface SkillRatingView {
  labels: string[];
  values: number[];
  /** Matches EA counted but never listed (CLUBS-90), by London day, oldest first. */
  unlisted: UnlistedDay[];
}

/** Best Division last, so the best is at the top of the chart. */
const DIVISION_LEVELS: readonly DivisionNumber[] = [6, 5, 4, 3, 2, 1];

const MOVE_MARKER: Record<DivisionMove, StepMarker> = {
  promotion: "up",
  relegation: "down",
  reset: "reset",
};

const MARKER_LABELS: Record<StepMarker, string> = {
  up: "Promotion",
  down: "Relegation",
  reset: "Moved by EA as a season ended",
};

/** The Division history as the chart draws it. */
export function toDivisionSteps(
  history: readonly DivisionStep[],
): StepChartPoint[] {
  return history.map(({ at, division, move }) => {
    const marker = move ? MOVE_MARKER[move] : undefined;
    return {
      label: formatLondonShortDate(at),
      level: DIVISION_LEVELS.indexOf(division),
      marker,
      note: marker ? MARKER_LABELS[marker] : "First reading",
    };
  });
}

export function UpsAndDownsSection({
  club,
  division,
  divisionSteps,
  skillRating,
}: {
  /** EA's club totals; null before the first Poll that has them. */
  club: ClubSnapshotSummary | null;
  /** Null until EA's season leaderboard says. */
  division: DivisionNumber | null;
  divisionSteps: StepChartPoint[];
  skillRating: SkillRatingView;
}) {
  // One reading draws no line, and its number is in the tiles already.
  const divisionMoved = divisionSteps.length > 1;
  const sideBySide = divisionMoved && skillRating.values.length > 1;
  return (
    <section aria-label="Ups and downs" className="mb-8 flex flex-col gap-3">
      <SectionHeading
        title="Ups and downs"
        subtitle="Where we are now and how we got here, in EA's own numbers. The filters don't change these."
      />
      {club && <CurrentNumbers club={club} division={division} />}
      <div className={`grid gap-3 ${sideBySide ? "lg:grid-cols-2" : ""}`}>
        <SkillRatingSection skillRating={skillRating} />
        {divisionMoved && <DivisionChart steps={divisionSteps} />}
      </div>
    </section>
  );
}

function CurrentNumbers({
  club,
  division,
}: {
  club: ClubSnapshotSummary;
  division: DivisionNumber | null;
}) {
  return (
    <StatGrid columns={3}>
      <StatTile
        label="Skill rating"
        value={formatOptional(club.skillRating)}
        featured
        delta={skillRatingDelta(club.skillRatingChange)}
      />
      <StatTile
        label="Now in"
        value={
          // Smaller on phones, so "Division 4" stays on one line.
          <span className="whitespace-nowrap text-4xl sm:text-5xl">
            {division ? divisionName(division) : NO_VALUE}
          </span>
        }
      />
      <StatTile
        label="Won, drawn, lost"
        value={[club.wins, club.draws, club.losses]
          .map(formatOptional)
          .join("-")}
      />
    </StatGrid>
  );
}

/** The skill rating's last move, or nothing when it has not moved. */
function skillRatingDelta(change: number | null): StatDelta | undefined {
  if (change === null || change === 0) return undefined;
  return {
    text: `${formatSigned(change)} since last change`,
    tone: change > 0 ? "positive" : "negative",
  };
}

function DivisionChart({ steps }: { steps: StepChartPoint[] }) {
  return (
    <section aria-label="Division" className="min-w-0">
      <ChartFrame title="Our division">
        <StepChart
          label="Division over time"
          levels={DIVISION_LEVELS.map(divisionName)}
          points={steps}
          endLabel="Now"
          markerLabels={MARKER_LABELS}
        />
      </ChartFrame>
    </section>
  );
}

function SkillRatingSection({ skillRating }: { skillRating: SkillRatingView }) {
  return (
    <section aria-label="Skill rating" className="min-w-0">
      {skillRating.values.length === 0 ? (
        <EmptyState
          title="No skill rating yet"
          description="The rating appears once we've picked up EA's club totals."
        />
      ) : (
        <ChartFrame
          title="Skill rating"
          subtitle={skillRatingChange(skillRating.values)}
        >
          {skillRating.values.length > 1 ? (
            <LineChart
              label="Skill rating over time"
              labels={skillRating.labels}
              series={[
                { id: "sr", label: "Skill rating", values: skillRating.values },
              ]}
              includeZero={false}
              formatTick={String}
              integerTicks
            />
          ) : (
            <p className="text-ink-soft text-sm">
              The line starts once EA's rating changes.
            </p>
          )}
          <UnlistedNote days={skillRating.unlisted} />
        </ChartFrame>
      )}
    </section>
  );
}

/** Why the rating moved with no match to show for it. */
function UnlistedNote({ days }: { days: readonly UnlistedDay[] }) {
  if (days.length === 0) return null;
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <p className="mt-3 text-ink-muted text-sm">
      EA counted {formatCount(total, "match", "matches")} it never listed, so{" "}
      {total === 1 ? "it is" : "they are"} missing from this site:{" "}
      {days.map(({ day, count, ratingChange }, i) => (
        <span key={day.getTime()}>
          {i > 0 && ", "}
          {count} on <LondonTime date={day} format="day" />
          {ratingChange !== null && ` (rating ${formatSigned(ratingChange)})`}
        </span>
      ))}
      .
    </p>
  );
}

function skillRatingChange(values: readonly number[]): string {
  if (values.length < 2) return "One reading so far";
  const change = values[values.length - 1] - values[0];
  return `${formatSigned(change)} since ${values[0]}`;
}
