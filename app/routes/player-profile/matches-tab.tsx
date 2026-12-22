import { SectionHeading, StatGrid, StatTile } from "~/components";
import { inJobWords } from "~/lib/domain";
import {
  formatCount,
  formatDecimal,
  formatPercentage,
} from "~/lib/number-format";
import { type PlayerProfile, RECENT_WINDOW } from "~/stats";

import { BestMatches } from "./best-matches";
import { RatingChart } from "./form-charts";
import { NoMatches } from "./no-matches";
import { OutcomeSplitPanel } from "./outcome-split-panel";
import { RecentChangesPanel } from "./recent-changes";

/** How they have done match by match, in the job counted. */
export function MatchesTab({ profile }: { profile: PlayerProfile }) {
  const { member, totals, form } = profile;
  if (form.length === 0) return <NoMatches />;
  const where = inJobWords(profile.countedJob);
  const coverage = `${formatCount(form.length, "match", "matches")}${where}`;
  return (
    <div className="grid gap-14">
      <section aria-label="Tracked totals">
        <StatGrid>
          <StatTile
            label="Average rating"
            value={formatDecimal(totals.averageRating)}
          />
          <StatTile label="Played" value={totals.appearances} />
          <StatTile label="Goals + assists" value={totals.goalContributions} />
          <StatTile
            label="Pass completion"
            value={formatPercentage(totals.passPercentage)}
          />
        </StatGrid>
      </section>

      <div className="grid gap-x-10 gap-y-14 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <RatingChart form={form} coverage={coverage} />
        </div>
        <section aria-label="Best matches" className="min-w-0">
          <SectionHeading title="Best matches" subtitle="Top 5 by rating" />
          <BestMatches appearances={profile.bestMatches} />
        </section>
      </div>

      <section aria-label="Recent changes">
        <SectionHeading
          title="Recent changes"
          subtitle={`The last ${RECENT_WINDOW} matches against the ones before${where && `,${where}`}`}
        />
        <RecentChangesPanel
          name={member.name}
          changes={profile.recentChanges}
        />
      </section>

      <section aria-label="Wins vs draws and defeats">
        <SectionHeading
          title="Wins vs draws and defeats"
          subtitle={`${coverage}, per 90 minutes`}
        />
        <OutcomeSplitPanel
          split={profile.outcomeSplit}
          swing={profile.swing}
          consistency={profile.consistency}
        />
      </section>
    </div>
  );
}
