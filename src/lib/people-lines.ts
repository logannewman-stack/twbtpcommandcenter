// Leah's "add several people at once" box: one person per line, written however comes naturally,
// or pasted straight from a spreadsheet. Pure, so it can be tested and used anywhere.

/** `line` is her line as it was pasted, to put back in the box when she is held back. */
export type PersonLine = { honorific: string; firstName: string; lastName: string; email: string; line?: string };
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
    people.push({ honorific, firstName: first.slice(0, 60), lastName: last.slice(0, 60), email, line });
  }
  return { people, problems };
}

// Leah's member list ------------------------------------------------------------------------------
// Rows copied from her Google Sheet arrive as tab separated cells, often with a header row:
//   Name | Status | Level | Email | Capacity Assessment | Energy | Emotional | Decision | Leadership |
//   Relationship | True north | Word for 2027 | Blueprint | Member folder | Notes
// Each woman comes in at her own level, with her scores and true north, and a row whose Status says
// she hasn't joined yet ("Waiting to hear") is held back rather than invited.

export type Scores = { energy: number; emotional: number; decision: number; leadership: number; relationship: number };
export type LevelKeyLike = "becoming" | "legacy" | "concierge";
export type CapacityKeyLike = keyof Scores;

export type ListPerson = PersonLine & {
  level?: LevelKeyLike;
  scores?: Scores;
  /** When she took the Capacity Assessment, if the list says. */
  takenOn?: Date;
  trueNorth?: CapacityKeyLike;
  word?: string;
};
export type ListParse = {
  people: ListPerson[];
  /** Rows whose Status says she hasn't joined yet: name and what the Status says. */
  held: { name: string; status: string }[];
  /** Lines we couldn't use (most often: no email yet), named. */
  problems: string[];
  /** The same lines as they were pasted, to put back in the box. */
  problemLines: string[];
  /** True when the paste looked like a spreadsheet (tabs between cells). */
  fromSheet: boolean;
};

const SCORE_KEYS: CapacityKeyLike[] = ["energy", "emotional", "decision", "leadership", "relationship"];
const EMAIL_ONLY = new RegExp(`^${EMAIL.source}$`);
/** A Status that means "she's in": anything else that's filled in holds the row back. */
const JOINED = /^(in|yes|joined|enrolled|paid|active|confirmed|signed|signed up|member|deposit paid|paid in full)\b/i;
/** Without a header we can't know which cell is the Status, so only clear "not yet" words hold a row back. */
const NOT_YET = /^(waiting( to hear)?|maybe|pending|thinking( about it)?|undecided|declined|no|not joining|out|on hold)\b/i;

export function levelFromText(text: string): LevelKeyLike | undefined {
  if (/concierge/i.test(text)) return "concierge";
  if (/legacy|leadership legacy/i.test(text)) return "legacy";
  if (/becoming/i.test(text)) return "becoming";
  return undefined;
}

export function capacityFromText(text: string): CapacityKeyLike | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return undefined;
  if (/^energy/.test(t)) return "energy";
  if (/^emotion/.test(t)) return "emotional";
  if (/^decision/.test(t)) return "decision";
  if (/^leadership/.test(t)) return "leadership";
  if (/^relationship/.test(t)) return "relationship";
  return undefined;
}

function scoreFrom(cell: string | undefined): number | undefined {
  const t = (cell ?? "").trim();
  if (!/^\d{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 5 && n <= 25 ? n : undefined;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Taken Dec 5", "12/5", "Dec 5, 2026": the most recent such day on or before today. */
export function takenOnFrom(text: string, today = new Date()): Date | undefined {
  const t = text.trim();
  if (!t || /not yet|^no$/i.test(t)) return undefined;
  let month: number | undefined;
  let day: number | undefined;
  let year: number | undefined;
  const named = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/i);
  const slashed = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (named) {
    month = MONTHS.indexOf(named[1].toLowerCase().slice(0, 3)) + 1;
    day = Number(named[2]);
    year = named[3] ? Number(named[3]) : undefined;
  } else if (slashed) {
    month = Number(slashed[1]);
    day = Number(slashed[2]);
    year = slashed[3] ? Number(slashed[3].length === 2 ? `20${slashed[3]}` : slashed[3]) : undefined;
  }
  if (!month || !day || month > 12 || day > 31) return undefined;
  const at = (y: number) => new Date(Date.UTC(y, month! - 1, day!, 17, 0, 0));
  if (year) return at(year);
  const thisYear = at(today.getUTCFullYear());
  return thisYear.getTime() <= today.getTime() + 36 * 3600_000 ? thisYear : at(today.getUTCFullYear() - 1);
}

function splitName(full: string): { honorific: string; firstName: string; lastName: string } {
  const words = full.replace(/[<>(),;"|]+/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  let honorific = "";
  const title = words[0]?.match(/^(dr|mrs|mr|ms|miss)\.?$/i);
  if (title && words.length > 1) {
    honorific = { dr: "Dr.", mrs: "Mrs.", mr: "Mr.", ms: "Ms.", miss: "Miss" }[title[1].toLowerCase()] ?? "";
    words.shift();
  }
  const [first = "", ...rest] = words;
  return { honorific, firstName: first.slice(0, 60), lastName: rest.join(" ").slice(0, 60) };
}

function nameFromEmail(email: string): { firstName: string; lastName: string } {
  const local = email.split("@")[0];
  const parts = local.split(/[._+]+/).filter((w) => /^[a-z]+$/i.test(w));
  return {
    firstName: titleCase((parts[0] ?? local).toLowerCase()),
    lastName: parts.length > 1 ? titleCase(parts.slice(1).join(" ").toLowerCase()) : "",
  };
}

type Columns = {
  name?: number; first?: number; last?: number; email?: number; status?: number; level?: number;
  taken?: number; trueNorth?: number; word?: number; scores: Partial<Record<CapacityKeyLike, number>>;
};

/** Reads a header row: which column holds what. Null when the row isn't a header. */
function readHeader(cells: string[]): Columns | null {
  const cols: Columns = { scores: {} };
  cells.forEach((raw, i) => {
    const h = raw.trim().toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
    if (!h) return;
    if (h === "email" || h === "email address" || h === "e mail") cols.email ??= i;
    else if (h === "name" || h === "full name" || h === "member" || h === "woman") cols.name ??= i;
    else if (h === "first name" || h === "first") cols.first ??= i;
    else if (h === "last name" || h === "last") cols.last ??= i;
    else if (h === "status") cols.status ??= i;
    else if (h === "level" || h === "program level" || h === "tier") cols.level ??= i;
    else if (/^(capacity )?assessment/.test(h) || h === "taken") cols.taken ??= i;
    else if (/^true north/.test(h)) cols.trueNorth ??= i;
    else if (/^word( for)?/.test(h)) cols.word ??= i;
    else {
      const key = capacityFromText(h);
      if (key && !/north/.test(h) && cols.scores[key] === undefined) cols.scores[key] = i;
    }
  });
  return cols.email !== undefined ? cols : null;
}

function scoresFrom(values: (string | undefined)[]): Scores | undefined {
  const nums = values.map(scoreFrom);
  if (nums.some((n) => n === undefined)) return undefined;
  return Object.fromEntries(SCORE_KEYS.map((k, i) => [k, nums[i]!])) as Scores;
}

function cleanWord(text: string | undefined): string | undefined {
  const w = (text ?? "").trim().replace(/^["']|["']$/g, "");
  return w && w.length <= 30 && !w.includes("@") && !/^\d+$/.test(w) ? w : undefined;
}

/**
 * Everything Leah might paste into "Who?": plain lines (see parsePeopleLines), or rows copied from
 * her member list, with or without the header row.
 */
export function parsePeopleText(text: string, today = new Date()): ListParse {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const fromSheet = lines.some((l) => l.split("\t").length >= 3);
  if (!fromSheet) {
    const { people, problems } = parsePeopleLines(text);
    return { people, problems, problemLines: problems, held: [], fromSheet: false };
  }

  const people: ListPerson[] = [];
  const held: ListParse["held"] = [];
  const problems: string[] = [];
  const problemLines: string[] = [];
  const seen = new Set<string>();
  let cols: Columns | null = null;

  for (const line of lines) {
    const cells = line.split("\t").map((c) => c.trim());
    const header = readHeader(cells);
    if (header && !cells.some((c) => EMAIL_ONLY.test(c))) {
      cols = header;
      continue;
    }
    const at = (i: number | undefined) => (i === undefined ? "" : (cells[i] ?? ""));

    let email: string | undefined;
    let fullName = "";
    let status = "";
    let level: LevelKeyLike | undefined;
    let scores: Scores | undefined;
    let takenOn: Date | undefined;
    let trueNorth: CapacityKeyLike | undefined;
    let word: string | undefined;

    if (cols) {
      const e = at(cols.email).match(EMAIL);
      email = e?.[0];
      fullName = cols.name !== undefined ? at(cols.name) : [at(cols.first), at(cols.last)].filter(Boolean).join(" ");
      status = at(cols.status);
      level = levelFromText(at(cols.level));
      const sc = cols.scores;
      if (SCORE_KEYS.every((k) => sc[k] !== undefined)) scores = scoresFrom(SCORE_KEYS.map((k) => cells[sc[k]!]));
      takenOn = takenOnFrom(at(cols.taken), today);
      trueNorth = capacityFromText(at(cols.trueNorth));
      word = cleanWord(at(cols.word));
    } else {
      // No header: find each thing by its shape.
      const ei = cells.findIndex((c) => EMAIL.test(c));
      email = ei >= 0 ? cells[ei].match(EMAIL)![0] : undefined;
      fullName = cells[0] && !EMAIL.test(cells[0]) ? cells[0] : "";
      // The Status sits before the email in her sheet; later cells (Notes) can say anything.
      status = cells.find((c, i) => i > 0 && (ei > 0 ? i < ei : i === 1) && NOT_YET.test(c)) ?? "";
      // A short cell that names a level (a long one is more likely a note that mentions one).
      level = cells.filter((c) => c.length <= 48).map(levelFromText).find(Boolean);
      const start = cells.findIndex((_, i) => i > ei && scoresFrom(cells.slice(i, i + 5)) !== undefined);
      if (start >= 0) {
        scores = scoresFrom(cells.slice(start, start + 5));
        const after = cells.slice(start + 5);
        const tn = after.findIndex((c) => capacityFromText(c) && c.trim().split(/\s+/).length === 1);
        if (tn >= 0) {
          trueNorth = capacityFromText(after[tn]);
          word = cleanWord(after[tn + 1]);
        }
        takenOn = cells.slice(ei + 1, start).map((c) => takenOnFrom(c, today)).find(Boolean);
      }
    }

    const label = fullName || cells.find(Boolean) || line.trim();
    if (status && (cols ? !JOINED.test(status) : NOT_YET.test(status))) {
      held.push({ name: splitName(label).firstName || label, status });
      continue;
    }
    if (!email) {
      problems.push(label);
      problemLines.push(line);
      continue;
    }
    email = email.toLowerCase().replace(/[.]+$/, "");
    if (seen.has(email)) continue;
    seen.add(email);
    let name = splitName(fullName);
    if (!name.firstName) name = { honorific: "", ...nameFromEmail(email) };
    people.push({ ...name, email, level, scores, takenOn, trueNorth, word, line });
  }
  return { people, held, problems, problemLines, fromSheet: true };
}
