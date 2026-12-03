// The Library: who sees what. Pure functions (tested).

export type LibraryItem = {
  id: string;
  slug: string;
  title: string;
  description: string;
  group_key: "made_for_you" | "for_you" | "relationships" | "practice";
  levels: string[];
  file_path: string | null;
  link_url: string | null;
  cover_tone: "navy" | "cream" | "blush" | "gold";
  featured_months: number[];
  sort: number;
  hidden: boolean;
  added_at: Date;
};

export type LibraryFilter = "all" | "month" | "for_you" | "relationships" | "practice";

export const LIBRARY_FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "month", label: "This month's picks" },
  { key: "for_you", label: "For you" },
  { key: "relationships", label: "For your relationships" },
  { key: "practice", label: "For your practice" },
];

/** Practice tools are for The Leadership Legacy and The Concierge Year. Leah sees everything. */
export function canSee(item: Pick<LibraryItem, "levels" | "hidden">, viewer: { level: string; role: string }): boolean {
  if (viewer.role === "admin") return true;
  return !item.hidden && item.levels.includes(viewer.level);
}

export function applyFilter(items: LibraryItem[], filter: LibraryFilter, month: number): LibraryItem[] {
  switch (filter) {
    case "month":
      return items.filter((i) => i.featured_months.includes(month));
    case "for_you":
      return items.filter((i) => i.group_key === "for_you" || i.group_key === "made_for_you");
    case "relationships":
      return items.filter((i) => i.group_key === "relationships");
    case "practice":
      return items.filter((i) => i.group_key === "practice");
    default:
      return items;
  }
}

export function isNew(item: Pick<LibraryItem, "added_at">, lastVisit: Date | null): boolean {
  return lastVisit !== null && item.added_at.getTime() > lastVisit.getTime();
}

export function levelNote(levels: string[]): string | null {
  const practiceOnly = !levels.includes("becoming");
  if (!practiceOnly) return null;
  if (levels.includes("legacy") && levels.includes("concierge")) return "Leadership Legacy and Concierge Year";
  if (levels.includes("concierge")) return "Concierge Year";
  return "Leadership Legacy";
}
