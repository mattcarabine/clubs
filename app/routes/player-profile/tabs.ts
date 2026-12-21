/** The parts of a profile (CLUBS-115), each at its own address: `?tab=passing`. */
export const PROFILE_TABS = [
  { id: "overview", label: "Overview" },
  { id: "attacking", label: "Attacking" },
  { id: "passing", label: "Passing" },
  { id: "defending", label: "Defending" },
  { id: "matches", label: "Matches" },
  { id: "coaching", label: "Coaching notes" },
  { id: "ea", label: "EA totals" },
] as const;

export type ProfileTab = (typeof PROFILE_TABS)[number]["id"];

const TAB_PARAM = "tab";

/** The tab an address asks for; anything unknown is the overview. */
export function profileTab(params: URLSearchParams): ProfileTab {
  const wanted = params.get(TAB_PARAM);
  return PROFILE_TABS.find(({ id }) => id === wanted)?.id ?? "overview";
}

/** A copy of `params` on another tab, keeping the job and the filters. */
export function withTab(
  params: URLSearchParams,
  tab: ProfileTab,
): URLSearchParams {
  const next = new URLSearchParams(params);
  if (tab === "overview") next.delete(TAB_PARAM);
  else next.set(TAB_PARAM, tab);
  return next;
}

/** Whether two addresses of a profile differ only in the tab, which needs no new data. */
export function onlyTabChanged(from: URL, to: URL): boolean {
  const rest = (url: URL) =>
    `${url.pathname}?${withTab(url.searchParams, "overview")}`;
  return from.search !== to.search && rest(from) === rest(to);
}
