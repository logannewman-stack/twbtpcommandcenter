export type Member = {
  id: string;
  honorific: string;
  first_name: string;
  last_name: string;
  email: string;
  photo_path: string | null;
  level: "becoming" | "legacy" | "concierge";
  payment_plan: string;
  status: "invited" | "active" | "paused" | "alumna";
  /** "client": takes Leah's courses, not in the Owners' Lounge. */
  role: "member" | "admin" | "client";
  /** An admin on Leah's team: sees Leah's Desk, not what the women address to Leah herself. */
  team: boolean;
  /** Coached one on one by Leah: a private line with her, whatever else she joined. */
  coaching: boolean;
  time_zone: string;
  joined_at: Date;
  last_seen_at: Date | null;
  library_seen_at: Date | null;
  calendar_token: string;
  guide_dismissed: boolean;
  /** When she first met the tour, in its first version. Only shapes the wording of the offer now. */
  tour_seen_at: Date | null;
  /** When she went through the tour to its last stop; null means she is still offered it. */
  tour_taken_at: Date | null;
  /** The last time she set the offer aside, and how many times she has. */
  tour_asked_at: Date | null;
  tour_asks: number;
  retake_reminder: boolean;
  invited_at: Date | null;
  calendar_fetched_at: Date | null;
  created_at: Date;
};

export type MonthRow = {
  month: number;
  theme: string;
  theme_title: string;
  one_line: string;
  session_at: Date;
  session_minutes: number;
  join_link: string | null;
  blueprint_pages: { title: string; page: number }[];
  book: string | null;
  book_author: string | null;
  bonus_book: string | null;
  leah_note: string | null;
  replay_link: string | null;
  updated_at: Date;
};

export type AssessmentRow = {
  id: string;
  taken_at: Date;
  source: string;
  energy: number;
  emotional: number;
  decision: number;
  leadership: number;
  relationship: number;
};

/**
 * Who has a private line with Leah: The Concierge Year, and anyone she coaches one on one.
 * Leah and her team never have a line of their own; paused people don't either.
 */
export function hasPrivateLine(m: Pick<Member, "role" | "level" | "coaching" | "status">): boolean {
  if (m.role === "admin" || m.status === "paused") return false;
  return m.coaching || (m.role === "member" && m.level === "concierge");
}

export function fullName(m: Pick<Member, "first_name" | "last_name">): string {
  return [m.first_name, m.last_name].filter(Boolean).join(" ");
}

export function initials(m: Pick<Member, "first_name" | "last_name">): string {
  return ((m.first_name?.[0] ?? "") + (m.last_name?.[0] ?? "")).toUpperCase();
}

/** "Maria S." the way names appear in the community rooms. */
export function shortName(m: Pick<Member, "first_name" | "last_name">): string {
  return m.last_name ? `${m.first_name} ${m.last_name[0]}.` : m.first_name;
}
