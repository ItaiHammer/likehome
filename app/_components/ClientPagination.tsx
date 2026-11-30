"use client";

import { visiblePages } from "@/lib/pagination";
import { focusRing, looks } from "./paginationStyles";

/** Search-style numbered pagination for client-side lists (buttons, not URL links). */
export function ClientPagination({
  current,
  pages,
  onChange,
  label,
  className = "",
}: {
  current: number;
  pages: number;
  onChange: (page: number) => void;
  label: string;
  className?: string;
}) {
  if (pages <= 1) return null;

  const visible = visiblePages(current, pages);
  const look = looks.md;
  const step = (target: number, disabled: boolean, labelText: string) =>
    disabled ? (
      <span aria-disabled="true" className={`${look.step} text-slate/50`}>
        {labelText}
      </span>
    ) : (
      <button
        type="button"
        onClick={() => onChange(target)}
        className={`${look.step} ${look.stepLink} ${focusRing}`}
      >
        {labelText}
      </button>
    );

  return (
    <nav aria-label={label} className={`flex flex-wrap items-center justify-center gap-2 ${className}`}>
      {step(Math.max(1, current - 1), current === 1, "Previous")}
      {visible.map((page, index) => (
        <span key={page} className="contents">
          {index > 0 && page - visible[index - 1] > 1 && (
            <span className="px-1 text-slate" aria-hidden="true">…</span>
          )}
          <button
            type="button"
            onClick={() => onChange(page)}
            aria-label={`Page ${page}`}
            aria-current={page === current ? "page" : undefined}
            className={`${look.page} ${page === current ? look.current : look.other} ${focusRing}`}
          >
            {page}
          </button>
        </span>
      ))}
      {step(Math.min(pages, current + 1), current === pages, "Next")}
    </nav>
  );
}
