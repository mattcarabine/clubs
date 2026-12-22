import { EmptyState } from "~/components";

/** In place of a tab's figures when the filters leave no match to count. */
export function NoMatches() {
  return (
    <EmptyState
      title="No matches in these filters"
      description="Pick more match types or a longer range of dates to see how they did."
    />
  );
}
