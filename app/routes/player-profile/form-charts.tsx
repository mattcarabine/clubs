/** The match-by-match charts on the Attacking, Passing and Matches tabs. */
import {
  ChartFrame,
  ChartLegend,
  LineChart,
  StackedColumnChart,
} from "~/components";
import { formatLondonShortDate } from "~/lib/london-time";
import {
  formatCount,
  formatDecimal,
  formatPercentage,
} from "~/lib/number-format";
import type { FormPoint, PlayerProfile } from "~/stats";

const RATING_SERIES = [
  { id: "rating", label: "Match rating" },
  { id: "rolling", label: "5-match average" },
] as const;

const CONTRIBUTION_SERIES = [
  { id: "goals", label: "Goals" },
  { id: "assists", label: "Assists" },
] as const;

const labels = (form: readonly FormPoint[]) =>
  form.map((p) => formatLondonShortDate(p.playedAt));

export function RatingChart({
  form,
  coverage,
}: {
  form: readonly FormPoint[];
  /** What it counts: "40 matches up front". */
  coverage: string;
}) {
  return (
    <ChartFrame
      title="Match rating"
      subtitle={`${coverage}, with their average over 5 matches`}
      legend={<ChartLegend entries={RATING_SERIES} />}
    >
      <LineChart
        label="Match rating"
        labels={labels(form)}
        series={[
          { ...RATING_SERIES[0], values: form.map((p) => p.rating) },
          { ...RATING_SERIES[1], values: form.map((p) => p.ratingRolling) },
        ]}
        formatValue={formatDecimal}
        height={300}
      />
    </ChartFrame>
  );
}

export function GoalContributionsChart({
  profile: { form, totals },
}: {
  profile: PlayerProfile;
}) {
  return (
    <ChartFrame
      title="Goals and assists"
      subtitle={`${formatCount(totals.goals, "goal", "goals")} and ${formatCount(totals.assists, "assist", "assists")}, match by match`}
      legend={<ChartLegend entries={CONTRIBUTION_SERIES} mark="box" />}
    >
      <StackedColumnChart
        label="Goals and assists"
        labels={labels(form)}
        series={[
          { ...CONTRIBUTION_SERIES[0], values: form.map((p) => p.goals) },
          { ...CONTRIBUTION_SERIES[1], values: form.map((p) => p.assists) },
        ]}
      />
    </ChartFrame>
  );
}

export function PassCompletionChart({ form }: { form: readonly FormPoint[] }) {
  return (
    <ChartFrame
      title="Pass completion"
      subtitle="Passes completed, match by match"
    >
      <LineChart
        label="Pass completion"
        labels={labels(form)}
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
  );
}
