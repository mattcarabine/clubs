import { type ReactNode, useEffect } from "react";
import { NavLink, useLocation } from "react-router";

import { fadeAttributes, useScrollFade } from "~/lib/use-scroll-fade";
// The whole crest, 96px: the favicon and touch icon.
import crestUrl from "../../assets/crest-96.png";

import { CrestMark } from "./crest-mark";

export { crestUrl };

export const NAV_ITEMS = [
  { to: "/", label: "Matches" },
  { to: "/squad", label: "Squad" },
  { to: "/analysis", label: "Analysis" },
  { to: "/milestones", label: "Milestones" },
] as const;

type AppShellProps = {
  clubName: string;
  children: ReactNode;
};

/**
 * Page chrome: crest lockup, primary nav, then the page. On
 * phones the nav is one row that scrolls sideways, its clipped edge fading,
 * and the current page's item is scrolled into view.
 */
export function AppShell({ clubName, children }: AppShellProps) {
  const [navRef, edges, nav] = useScrollFade<HTMLElement>();
  const { pathname } = useLocation();
  useEffect(() => {
    // `pathname` reruns this on navigation, once the new item is current.
    void pathname;
    const active = nav?.querySelector('[aria-current="page"]');
    active?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [nav, pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-shale-700 border-b bg-shale-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-x-6 md:flex-row md:items-stretch">
          <NavLink
            to="/"
            className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:py-3 md:pl-6"
          >
            <CrestMark />
            <span className="font-bold text-ink text-lg leading-none">
              {clubName}
            </span>
          </NavLink>
          <nav
            ref={navRef}
            aria-label="Primary"
            {...fadeAttributes(edges)}
            className="scroll-fade min-w-0 overflow-x-auto [scrollbar-width:none]"
          >
            <ul className="flex h-full gap-4 px-4 md:px-0">
              {NAV_ITEMS.map((item) => (
                <li key={item.to} className="flex">
                  <NavLink
                    to={item.to}
                    end={item.to === "/"}
                    className={({ isActive }) =>
                      [
                        "flex items-center whitespace-nowrap border-y-[3px] border-t-transparent px-0.5 py-2 text-base transition-colors",
                        isActive
                          ? "border-b-ink font-bold text-ink"
                          : "border-b-transparent font-medium text-ink-muted hover:text-ink",
                      ].join(" ")
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-6 md:py-12">
        {children}
      </main>
    </div>
  );
}
