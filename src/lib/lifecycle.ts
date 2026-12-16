// The year's arc for each woman's access. Pure, so it is easy to test.
//
//   open           the year is on: read, post, react, save
//   read_only      the year has wrapped (or Leah set her to Alumna): look and download, no posting
//   download_only  90 days after the year wraps: a single page to download what is hers
//
// Leah (admin) is always open.

import { PROGRAM_YEAR } from "./program";

/** Midnight January 1 after the program year, Central time. */
export const YEAR_WRAPS_AT = new Date(Date.UTC(PROGRAM_YEAR + 1, 0, 1, 6, 0, 0));
export const READ_ONLY_DAYS = 90;
export const DOWNLOAD_ONLY_AT = new Date(YEAR_WRAPS_AT.getTime() + READ_ONLY_DAYS * 86_400_000);

export type Phase = "open" | "read_only" | "download_only";

export function phaseFor(m: { role: string; status: string }, at: Date): Phase {
  // Leah, and course clients, whose courses aren't tied to the Lounge's year.
  if (m.role === "admin" || m.role === "client") return "open";
  if (at.getTime() >= DOWNLOAD_ONLY_AT.getTime()) return "download_only";
  if (m.status === "alumna" || at.getTime() >= YEAR_WRAPS_AT.getTime()) return "read_only";
  return "open";
}
