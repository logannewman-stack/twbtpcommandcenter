import { loungeUrl } from "./env";
import { subscribeLinks } from "./ics";
import { PROGRAM_NAME, PROGRAM_YEAR } from "./program";

export function mainFeedUrl(token: string) {
  return loungeUrl(`/calendar.ics?token=${token}`);
}
export function bookClubFeedUrl(token: string) {
  return loungeUrl(`/book-club.ics?token=${token}`);
}
export function mainCalendarLinks(token: string) {
  return subscribeLinks(mainFeedUrl(token), `${PROGRAM_NAME} ${PROGRAM_YEAR}`);
}
export function bookClubCalendarLinks(token: string) {
  return subscribeLinks(bookClubFeedUrl(token), `Becoming Book Club ${PROGRAM_YEAR}`);
}
