import { Link, useSearchParams } from "react-router";

import { withPage } from "~/lib/pagination";

import { buttonClassName } from "./button";

/** Links to another page of the list, keeping the filter. */
export function usePageLink() {
  const [params] = useSearchParams();
  return (page: number) => ({ search: withPage(params, page).toString() });
}

/** The way to a newest-first list's other pages. Nothing when there is only one. */
export function Pagination({
  page,
  pages,
  noun,
}: {
  page: number;
  pages: number;
  /** What the list holds, for the links: "Older sessions". */
  noun: string;
}) {
  const link = usePageLink();
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 border-shale-600 border-t pt-6"
    >
      {page > 1 && (
        <Link to={link(page - 1)} className={buttonClassName()} rel="prev">
          Newer {noun}
        </Link>
      )}
      {page < pages && (
        <Link to={link(page + 1)} className={buttonClassName()} rel="next">
          Older {noun}
        </Link>
      )}
      <p className="text-base text-ink-muted">
        Page {page} of {pages}
      </p>
    </nav>
  );
}
