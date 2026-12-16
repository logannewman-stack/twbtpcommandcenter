// Leah's "add several people at once" box: one person per line, written however comes naturally,
// or pasted straight from a spreadsheet. Pure, so it can be tested and used anywhere.

export type PersonLine = { honorific: string; firstName: string; lastName: string; email: string };
export type PeopleParse = { people: PersonLine[]; problems: string[] };

const EMAIL = /[^\s<>(),;"']+@[^\s<>(),;"']+\.[^\s<>(),;"']+/;

function titleCase(word: string): string {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/**
 * Reads lines like these (any mix):
 *   Kelly Hart, kelly@example.com
 *   Kelly Hart <kelly@example.com>
 *   kelly@example.com, Kelly Hart
 *   Kelly	Hart	kelly@example.com      (pasted from a spreadsheet)
 *   kelly@example.com                    (no name: "Kelly" from the email)
 * Lines without an email come back as problems; the same email twice is kept once.
 */
export function parsePeopleLines(text: string): PeopleParse {
  const people: PersonLine[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(EMAIL);
    if (!m) {
      problems.push(line);
      continue;
    }
    const email = m[0].toLowerCase().replace(/[.]+$/, "");
    if (seen.has(email)) continue;
    seen.add(email);
    const rest = line
      .replace(m[0], " ")
      .replace(/[<>(),;"\t|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const words = rest.split(" ").filter(Boolean);
    let honorific = "";
    const title = words[0]?.match(/^(dr|mrs|mr|ms|miss)\.?$/i);
    if (title && words.length > 1) {
      honorific = { dr: "Dr.", mrs: "Mrs.", mr: "Mr.", ms: "Ms.", miss: "Miss" }[title[1].toLowerCase()] ?? "";
      words.shift();
    }
    let [first, ...others] = words;
    let last = others.join(" ");
    if (!first) {
      const local = email.split("@")[0];
      const parts = local.split(/[._+]+/).filter((w) => /^[a-z]+$/i.test(w));
      first = titleCase((parts[0] ?? local).toLowerCase());
      last = parts.length > 1 ? titleCase(parts.slice(1).join(" ").toLowerCase()) : "";
    }
    people.push({ honorific, firstName: first.slice(0, 60), lastName: last.slice(0, 60), email });
  }
  return { people, problems };
}
