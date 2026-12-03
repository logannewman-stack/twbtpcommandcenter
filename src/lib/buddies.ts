// Becoming Buddies: new pairs each season, avoiding anyone she has already been paired with.
// Pure function (tested). With an odd number of women, one group becomes a trio.

export type Rng = () => number;

function key(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Returns groups of two (and one of three when the count is odd), with as few repeats as possible. */
export function makeBuddyGroups(memberIds: string[], previousGroups: string[][], rng: Rng = Math.random, attempts = 400): { groups: string[][]; repeats: number } {
  const past = new Set<string>();
  for (const g of previousGroups) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) past.add(key(g[i], g[j]));

  if (memberIds.length < 2) return { groups: memberIds.length ? [[...memberIds]] : [], repeats: 0 };

  let best: { groups: string[][]; repeats: number } | null = null;
  for (let t = 0; t < attempts; t++) {
    const pool = shuffle(memberIds, rng);
    const groups: string[][] = [];
    let repeats = 0;
    while (pool.length >= 2) {
      const a = pool.shift()!;
      let idx = pool.findIndex((b) => !past.has(key(a, b)));
      if (idx === -1) {
        idx = 0;
        repeats++;
      }
      const b = pool.splice(idx, 1)[0];
      groups.push([a, b]);
    }
    if (pool.length === 1) {
      const c = pool[0];
      // Join the pair where she repeats the fewest past partners.
      let bestIdx = 0;
      let bestCost = Infinity;
      groups.forEach((g, i) => {
        const cost = g.filter((x) => past.has(key(x, c))).length;
        if (cost < bestCost) {
          bestCost = cost;
          bestIdx = i;
        }
      });
      groups[bestIdx].push(c);
      repeats += bestCost;
    }
    if (!best || repeats < best.repeats) best = { groups, repeats };
    if (repeats === 0) break;
  }
  return best!;
}
