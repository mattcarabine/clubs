/**
 * Analysis's "Over time" (ADR 0008, from Trends): the Division EA has had us
 * in (CLUBS-108) and its Skill Rating, each time they changed. Both are EA's
 * own numbers, so they ignore the filters. `toDivisionSteps` runs in the
 * loader, so dates are formatted once, in London time, on the server.
 */
import {
  ChartFrame,
  EmptyState,
  LineChart,
  LondonTime,
  SectionHeading,
  StepChart,
  type StepChartPoint,
  type StepMarker,
} from "~/components";
import { formatLondonShortDate } from "~/lib/london-time";
import { formatCount, formatSigned } from "~/lib/number-format";
import type { UnlistedDay } from "~/stats";
import type { DivisionMove, DivisionStep } from "~/stats/division-history";
import { type DivisionNumber, divisionName } from "~/stats/divisions";

export interface SkillRatingView {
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

export function OverTimeSection({
  divisionSteps,
  skillRating,
}: {
  divisionSteps: StepChartPoint[];
  skillRating: SkillRatingView;
}) {
  return (
    <section aria-label="Over time" className="flex flex-col gap-6">
      <SectionHeading
        title="Over time"
        subtitle="Our ups and downs, in EA's own numbers. The filters don't change these."
      />
      {/* One reading draws no line, and the Season snapshot names it already. */}
      {divisionSteps.length > 1 && <DivisionChart steps={divisionSteps} />}
      <SkillRatingSection skillRating={skillRating} />
    </section>
  );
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
          title={`Skill rating now ${skillRating.values.at(-1)}`}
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
