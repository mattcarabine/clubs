import { useEffect } from "react";
import { Link, type To } from "react-router";

import { fadeAttributes, useScrollFade } from "~/lib/use-scroll-fade";

type Tab = { id: string; label: string; to: To };

type TabNavProps = {
  /** Names the tabs for screen readers: "Kabeeble's profile". */
  label: string;
  tabs: readonly Tab[];
  current: string;
};

/**
 * The parts of a long page as links, each with its own address, under the
 * same white rule as the header's nav. On phones it is one row that scrolls
 * sideways with a fading edge, with the current tab brought into view.
 */
export function TabNav({ label, tabs, current }: TabNavProps) {
  const [ref, edges, nav] = useScrollFade<HTMLElement>();
  useEffect(() => {
    // `current` reruns this once the new tab is marked.
    void current;
    const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    // Sideways only: `scrollIntoView` could move the page too.
    if (nav && tab) {
      nav.scrollLeft =
        tab.offsetLeft + tab.offsetWidth / 2 - nav.clientWidth / 2;
    }
  }, [nav, current]);
  return (
    <nav
      ref={ref}
      aria-label={label}
      {...fadeAttributes(edges)}
      className="scroll-fade relative overflow-x-auto border-shale-600 border-b [scrollbar-width:none]"
    >
      <ul className="flex gap-6 sm:gap-7">
        {tabs.map(({ id, label, to }) => (
          <li key={id}>
            <Link
              to={to}
              preventScrollReset
              aria-current={id === current ? "page" : undefined}
              className={`block whitespace-nowrap border-b-[3px] py-2.5 text-lg focus-visible:-outline-offset-4 ${
                id === current
                  ? "border-ink font-bold text-ink"
                  : "border-transparent font-medium text-ink-muted hover:text-ink"
              }`}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
