/**
 * Turns typed straight quotes into proper curly ones for display, so a note
 * typed at the Desk or a post typed on a phone reads like it was set by hand.
 * The stored text never changes.
 */
export function curly(text: string): string {
  return (
    text
      // Apostrophes inside or at the end of a word: don't, Owners', '90s
      .replace(/(\w)'(?=\w|\s|$|[.,;:!?)—])/g, "$1’")
      .replace(/'(?=\d\ds\b)/g, "’")
      // Opening single quote after a space, a bracket or the start
      .replace(/(^|[\s(\[{"“])'/g, "$1‘")
      // Any other single quote closes
      .replace(/'/g, "’")
      // Double quotes: opening after a space, a bracket or the start; otherwise closing
      .replace(/(^|[\s(\[{‘])"/g, "$1“")
      .replace(/"/g, "”")
  );
}
