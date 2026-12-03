// Meet the Twenty: charts built from Get to Know Me answers. Pure functions (tested).
// Privacy: a chart only appears once three or more women have answered that question, and
// "hardest part" quotes marked without a name are only shown once three or more exist.

import { CANDIES, ENNEAGRAM, MONTH_NAMES, WHY_DENTISTRY_THEMES } from "./program";

export const MIN_ANSWERS = 3;

export type ProfileForCharts = {
  member_id: string;
  first_name: string;
  last_name: string;
  city: string | null;
  state: string | null;
  birthday_month: number | null;
  birthday_day: number | null;
  years_in_dentistry: number | null;
  kids_count: number | null;
  candy: string | null;
  favorite_color: string | null;
  enneagram: string | null;
  why_dentistry_themes: string[] | null;
  hardest_part: string | null;
  hardest_part_anonymous: boolean;
};

export type Bar = { label: string; count: number; names: string[] };

export type MeetCharts = {
  top: { women: number; states: number; kids: number; years: number };
  birthdays: { show: boolean; answered: number; byMonth: number[]; nextUp: { name: string; month: number; day: number } | null };
  candy: { show: boolean; answered: number; bars: Bar[] };
  states: { show: boolean; answered: number; counts: Record<string, number>; most: string[] };
  enneagram: { show: boolean; answered: number; bars: Bar[] };
  kids: { show: boolean; answered: number; buckets: { label: string; count: number }[] };
  why: { show: boolean; answered: number; chips: { label: string; count: number }[] };
  colors: { show: boolean; answered: number; swatches: { label: string; hex: string; count: number }[] };
  hardest: { show: boolean; quotes: string[] };
};

const has = (v: unknown) => v !== null && v !== undefined && v !== "";

export function buildMeetCharts(profiles: ProfileForCharts[], memberCount: number, today: { month: number; day: number }): MeetCharts {
  // Top numbers
  const states = new Set(profiles.map((p) => p.state).filter(has) as string[]);
  const kids = profiles.reduce((s, p) => s + (p.kids_count ?? 0), 0);
  const years = profiles.reduce((s, p) => s + (p.years_in_dentistry ?? 0), 0);

  // Birthdays by month and the next one coming up
  const bday = profiles.filter((p) => p.birthday_month && p.birthday_day);
  const byMonth = Array.from({ length: 12 }, (_, i) => bday.filter((p) => p.birthday_month === i + 1).length);
  const dayOfYear = (m: number, d: number) => m * 32 + d;
  const todayKey = dayOfYear(today.month, today.day);
  const sorted = [...bday].sort((a, b) => {
    const ka = (dayOfYear(a.birthday_month!, a.birthday_day!) - todayKey + 12 * 32) % (12 * 32);
    const kb = (dayOfYear(b.birthday_month!, b.birthday_day!) - todayKey + 12 * 32) % (12 * 32);
    return ka - kb;
  });
  const nextUp = sorted[0] ? { name: sorted[0].first_name, month: sorted[0].birthday_month!, day: sorted[0].birthday_day! } : null;

  // Candy
  const candyAnswered = profiles.filter((p) => has(p.candy));
  const candyBars: Bar[] = CANDIES.map((c) => {
    const who = candyAnswered.filter((p) => p.candy === c);
    return { label: c, count: who.length, names: who.map((p) => p.first_name) };
  })
    .filter((b) => b.count > 0)
    .sort((a, b) => b.count - a.count);

  // States
  const stateAnswered = profiles.filter((p) => has(p.state));
  const counts: Record<string, number> = {};
  for (const p of stateAnswered) counts[p.state!] = (counts[p.state!] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const most = Object.entries(counts)
    .filter(([, c]) => c === max && max > 1)
    .map(([s]) => STATE_NAMES[s] ?? s)
    .sort();

  // Enneagram
  const ennAnswered = profiles.filter((p) => has(p.enneagram));
  const ennBars: Bar[] = ENNEAGRAM.map((e) => {
    const who = ennAnswered.filter((p) => p.enneagram === e);
    return { label: e === "not_sure" ? "Not sure yet" : e, count: who.length, names: who.map((p) => p.first_name) };
  });

  // Kids, one dot per woman
  const kidsAnswered = profiles.filter((p) => p.kids_count !== null && p.kids_count !== undefined);
  const buckets = [
    { label: "None", test: (n: number) => n === 0 },
    { label: "1", test: (n: number) => n === 1 },
    { label: "2", test: (n: number) => n === 2 },
    { label: "3", test: (n: number) => n === 3 },
    { label: "4 or more", test: (n: number) => n >= 4 },
  ].map((b) => ({ label: b.label, count: kidsAnswered.filter((p) => b.test(p.kids_count!)).length }));

  // Why dentistry
  const whyAnswered = profiles.filter((p) => (p.why_dentistry_themes ?? []).length > 0);
  const chips = WHY_DENTISTRY_THEMES.map((t) => ({ label: t, count: whyAnswered.filter((p) => p.why_dentistry_themes!.includes(t)).length }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  // Favorite colors, matched to a swatch
  const colorAnswered = profiles.filter((p) => has(p.favorite_color));
  const swatchMap = new Map<string, { label: string; hex: string; count: number }>();
  for (const p of colorAnswered) {
    const s = matchColor(p.favorite_color!);
    const cur = swatchMap.get(s.label) ?? { ...s, count: 0 };
    cur.count++;
    swatchMap.set(s.label, cur);
  }
  const swatches = [...swatchMap.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  // Hardest part quotes, without names
  const anon = profiles.filter((p) => has(p.hardest_part) && p.hardest_part_anonymous).map((p) => p.hardest_part!.trim());
  const quotes = [...anon].sort((a, b) => stableHash(a) - stableHash(b));

  const show = (n: number) => n >= MIN_ANSWERS;
  return {
    top: { women: memberCount, states: states.size, kids, years },
    birthdays: { show: show(bday.length), answered: bday.length, byMonth, nextUp: show(bday.length) ? nextUp : null },
    candy: { show: show(candyAnswered.length), answered: candyAnswered.length, bars: show(candyAnswered.length) ? candyBars : [] },
    states: { show: show(stateAnswered.length), answered: stateAnswered.length, counts: show(stateAnswered.length) ? counts : {}, most: show(stateAnswered.length) ? most : [] },
    enneagram: { show: show(ennAnswered.length), answered: ennAnswered.length, bars: show(ennAnswered.length) ? ennBars : [] },
    kids: { show: show(kidsAnswered.length), answered: kidsAnswered.length, buckets: show(kidsAnswered.length) ? buckets : [] },
    why: { show: show(whyAnswered.length), answered: whyAnswered.length, chips: show(whyAnswered.length) ? chips : [] },
    colors: { show: show(colorAnswered.length), answered: colorAnswered.length, swatches: show(colorAnswered.length) ? swatches : [] },
    hardest: { show: show(quotes.length), quotes: show(quotes.length) ? quotes : [] },
  };
}

/** A deterministic order that has nothing to do with who wrote what. */
function stableHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const COLORS: [string[], string, string][] = [
  [["navy"], "Navy", "#14233C"],
  [["blush", "dusty pink", "rose"], "Blush", "#E8C4C4"],
  [["sage", "olive"], "Sage", "#A3B18A"],
  [["gold", "mustard"], "Gold", "#C9A96E"],
  [["teal", "turquoise", "aqua"], "Teal", "#2F7F7A"],
  [["purple", "plum", "violet"], "Purple", "#7A5C99"],
  [["lavender", "lilac"], "Lavender", "#B9A6D6"],
  [["pink", "fuchsia", "magenta"], "Pink", "#E58FB0"],
  [["coral", "peach"], "Coral", "#E9806E"],
  [["red", "burgundy", "maroon", "wine"], "Red", "#A33A3A"],
  [["orange"], "Orange", "#D9823B"],
  [["yellow"], "Yellow", "#E5C04A"],
  [["mint"], "Mint", "#A8DCC6"],
  [["green", "emerald", "forest"], "Green", "#3E7A50"],
  [["blue", "cobalt", "sky", "royal"], "Blue", "#3E6BA8"],
  [["black"], "Black", "#222222"],
  [["white", "ivory", "cream"], "White", "#F2EEE6"],
  [["gray", "grey", "silver"], "Gray", "#9A9A9A"],
  [["brown", "tan", "camel"], "Brown", "#8A6A3D"],
];

export function matchColor(answer: string): { label: string; hex: string } {
  const a = answer.toLowerCase();
  for (const [words, label, hex] of COLORS) {
    if (words.some((w) => a.includes(w))) return { label, hex };
  }
  const cleaned = answer.trim().replace(/\s+/g, " ");
  return { label: cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase(), hex: "#D9CFBF" };
}

export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "Washington DC", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

/** Tile map layout: [state, row, column]. */
export const STATE_TILES: [string, number, number][] = [
  ["AK", 0, 0], ["ME", 0, 11],
  ["VT", 1, 10], ["NH", 1, 11],
  ["WA", 2, 1], ["ID", 2, 2], ["MT", 2, 3], ["ND", 2, 4], ["MN", 2, 5], ["IL", 2, 6], ["WI", 2, 7], ["MI", 2, 8], ["NY", 2, 9], ["RI", 2, 10], ["MA", 2, 11],
  ["OR", 3, 1], ["NV", 3, 2], ["WY", 3, 3], ["SD", 3, 4], ["IA", 3, 5], ["IN", 3, 6], ["OH", 3, 7], ["PA", 3, 8], ["NJ", 3, 9], ["CT", 3, 10],
  ["CA", 4, 1], ["UT", 4, 2], ["CO", 4, 3], ["NE", 4, 4], ["MO", 4, 5], ["KY", 4, 6], ["WV", 4, 7], ["VA", 4, 8], ["MD", 4, 9], ["DE", 4, 10],
  ["AZ", 5, 2], ["NM", 5, 3], ["KS", 5, 4], ["AR", 5, 5], ["TN", 5, 6], ["NC", 5, 7], ["SC", 5, 8], ["DC", 5, 9],
  ["OK", 6, 4], ["LA", 6, 5], ["MS", 6, 6], ["AL", 6, 7], ["GA", 6, 8],
  ["HI", 7, 0], ["TX", 7, 4], ["FL", 7, 9],
];

export function monthName(m: number) {
  return MONTH_NAMES[m - 1];
}
