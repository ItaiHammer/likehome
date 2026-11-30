export type PaginationSize = "md" | "sm";

// Optional compact variant; all numbered page views currently use md (the Search style).
export const looks: Record<PaginationSize, { nav: string; step: string; stepLink: string; page: string; current: string; other: string }> = {
  md: {
    nav: "mt-10 gap-2",
    step: "flex h-10 items-center rounded-xl border border-edge px-3.5 text-sm font-semibold transition-colors",
    stepLink: "bg-surface text-ink hover:border-blue hover:text-blue",
    page: "flex h-10 min-w-10 items-center justify-center rounded-xl border px-2 text-sm font-semibold transition-colors",
    current: "border-blue bg-blue text-on-blue",
    other: "border-edge bg-surface text-ink hover:border-blue hover:text-blue",
  },
  sm: {
    nav: "mt-6 gap-1 sm:gap-2",
    step: "flex items-center gap-1 rounded-[4px] px-1 text-xs font-semibold transition-colors max-sm:min-h-11 sm:h-[25px]",
    stepLink: "text-ink hover:text-blue",
    page: "flex items-center justify-center rounded-[4px] px-1 text-sm font-semibold transition-colors max-sm:min-h-11 max-sm:min-w-11 sm:h-[25px] sm:min-w-[25px]",
    current: "bg-blue text-on-blue",
    other: "text-ink hover:text-blue",
  },
};

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue";
