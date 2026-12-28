// A file shaped like Leah's year of weekly notes: one row for each Monday, the same twelve columns.
// Every word here is made up for the tests. Leah's own notes are never in this repository.
export const WEEKLY_HEADER = "week_of,month,theme,season,title,note_from_leah,one_thing,table_question,line,session,book_club_book,blueprint_pages";

const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const weeklyRow = (...cells: string[]) => cells.map(cell).join(",");

export const TEST_WEEK_TITLE = "Test week";

/** Four weeks of 2027: a launch week that already has its question, a plain week, a session week and the workshop week. */
export const SAMPLE_WEEKLY_NOTES = [
  WEEKLY_HEADER,
  weeklyRow("2027-01-11", "January", "The Woman Behind the Practice", "Becoming Aware", `${TEST_WEEK_TITLE}: a launch week`, "A made up note, with a comma in it.", "One made up thing.", "A made up question that is not the one already posted?", "A made up line.", "Friday, January 15, noon to 1:30 p.m. Central", "A Made Up Book", "Made Up Pages"),
  weeklyRow("2027-03-01", "March", "Emotions: Feel It to Free It", "Becoming Aware", `${TEST_WEEK_TITLE}: a plain week`, "First paragraph of a made up note.\n\nSecond paragraph.", "Another made up thing.", "A made up question for a plain week?", "Another made up line.", "", "A Made Up Book", "Made Up Pages"),
  weeklyRow("2027-03-22", "March", "Emotions: Feel It to Free It", "Becoming Aware", `${TEST_WEEK_TITLE}: a session week`, "A made up note for a session week.", "A third made up thing.", "A made up question for a session week?", "A third made up line.", "Friday, March 26, noon to 1:30 p.m. Central", "A Made Up Book", "Made Up Pages"),
  weeklyRow("2027-09-20", "September", "Communication: Say What You Mean", "Becoming Free", `${TEST_WEEK_TITLE}: the workshop week`, "A made up note for the workshop week.", "A fourth made up thing.", "A made up question for the workshop week?", "A fourth made up line.", "Workshop Thursday, September 23, Pier Sixty-Six", "A Made Up Book", "Made Up Pages"),
].join("\r\n");
