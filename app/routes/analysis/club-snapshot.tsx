import {
  SectionHeading,
  type StatDelta,
  StatGrid,
  StatTile,
  Tag,
} from "~/components";
import { formatOptional } from "~/lib/number-format";
import {
  type ClubSnapshotSummary,
  type DivisionNumber,
  divisionName,
} from "~/stats";

/**
 * EA's own club totals as of the latest Poll and the Division it has us in
 * now (moved from Matchday, ADR 0008). They include Matches from before
 * tracking began, so the filters never apply.
 */
export function ClubSnapshot({
  club,
  division,
}: {
  club: ClubSnapshotSummary;
  /** Null until EA's season leaderboard says. */
  division: DivisionNumber | null;
}) {
  return (
    <section aria-label="Season snapshot" className="mb-8">
      <SectionHeading
        title="Season snapshot"
        subtitle="EA's own figures for this season. The filters don't change these."
        aside={division && <Tag>{divisionName(division)}</Tag>}
      />
      <StatGrid>
        <StatTile
          label="Skill rating"
          value={formatOptional(club.skillRating)}
          featured
          trend={club.skillRatingTrend}
          delta={skillRatingDelta(club.skillRatingChange)}
        />
        <StatTile
          label="Won, drawn, lost"
          value={
            <span className="text-4xl sm:text-5xl">
              {[club.wins, club.draws, club.losses]
                .map(formatOptional)
                .join("-")}
            </span>
          }
        />
        <StatTile label="Win streak" value={formatOptional(club.winStreak)} />
        <StatTile
          label="Unbeaten run"
          value={formatOptional(club.unbeatenStreak)}
        />
      </StatGrid>
    </section>
  );
}

/** The skill rating's last move, or nothing when it has not moved. */
function skillRatingDelta(change: number | null): StatDelta | undefined {
  if (change === null || change === 0) return undefined;
  const sign = change > 0 ? "+" : "";
  return {
    text: `${sign}${change} since last change`,
    tone: change > 0 ? "positive" : "negative",
  };
}
