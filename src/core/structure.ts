// How a workout's items are arranged: warm-ups first, supersets kept together.
// Works on anything with an id, so the editor's drafts and saved items share it.

export interface Arranged {
  id: string;
  warmup?: boolean;
  supersetGroup?: string;
}

/** Warm-ups first, each part keeping its order. */
export function warmupsFirst<T extends Arranged>(items: T[]): T[] {
  return [...items.filter((item) => item.warmup), ...items.filter((item) => !item.warmup)];
}

function withGroup<T extends Arranged>(item: T, group: string | undefined): T {
  const { supersetGroup: _, ...rest } = item;
  return (group ? { ...rest, supersetGroup: group } : rest) as T;
}

/**
 * Supersets must be next to each other and in the same part. Any break splits a group;
 * the first run keeps its id, later runs get a new one, and anything left alone leaves.
 */
export function tidyGroups<T extends Arranged>(items: T[], newId: () => string): T[] {
  const ordered = warmupsFirst(items);
  const runs: { group: string; start: number; end: number }[] = [];
  ordered.forEach((item, i) => {
    const last = runs.at(-1);
    const joins = last && item.supersetGroup === last.group && last.end === i - 1 &&
      Boolean(ordered[i - 1]!.warmup) === Boolean(item.warmup);
    if (item.supersetGroup && joins) last!.end = i;
    else if (item.supersetGroup) runs.push({ group: item.supersetGroup, start: i, end: i });
  });
  const seen = new Set<string>();
  const result = ordered.map((item) => withGroup(item, undefined));
  for (const run of runs) {
    if (run.end === run.start) continue;
    const group = seen.has(run.group) ? newId() : run.group;
    seen.add(run.group);
    for (let i = run.start; i <= run.end; i++) result[i] = withGroup(ordered[i]!, group);
  }
  return result;
}

/** Joins an item to the next one, or splits them apart. */
export function linkWithNext<T extends Arranged>(items: T[], index: number, on: boolean, newId: () => string): T[] {
  const a = items[index];
  const b = items[index + 1];
  if (!a || !b) return items;
  if (on) {
    const group = a.supersetGroup ?? b.supersetGroup ?? newId();
    const old = new Set([a.supersetGroup, b.supersetGroup].filter(Boolean));
    return tidyGroups(
      items.map((item, i) =>
        i === index || i === index + 1 || (item.supersetGroup && old.has(item.supersetGroup)) ? withGroup(item, group) : item,
      ),
      newId,
    );
  }
  if (!a.supersetGroup || a.supersetGroup !== b.supersetGroup) return items;
  const group = newId();
  return tidyGroups(
    items.map((item, i) => (i > index && item.supersetGroup === a.supersetGroup ? withGroup(item, group) : item)),
    newId,
  );
}

export function linkedWithNext(items: Arranged[], index: number): boolean {
  const group = items[index]?.supersetGroup;
  return group !== undefined && items[index + 1]?.supersetGroup === group;
}

/** Moves an item to a new place, then tidies warm-ups and supersets. */
export function moveTo<T extends Arranged>(items: T[], from: number, to: number, newId: () => string): T[] {
  if (from === to || !items[from] || to < 0 || to >= items.length) return items;
  const rest = items.filter((_, i) => i !== from);
  return tidyGroups([...rest.slice(0, to), items[from]!, ...rest.slice(to)], newId);
}

/** Marks an item as a warm-up or not, moving it to the end of warm-ups or the start of the workout. */
export function setWarmup<T extends Arranged>(items: T[], index: number, warmup: boolean, newId: () => string): T[] {
  const item = items[index];
  if (!item || Boolean(item.warmup) === warmup) return items;
  const changed = { ...withGroup(item, undefined), warmup } as T;
  if (!warmup) delete (changed as Arranged).warmup;
  const rest = items.filter((_, i) => i !== index);
  const warmups = rest.filter((other) => other.warmup);
  const main = rest.filter((other) => !other.warmup);
  return tidyGroups(warmup ? [...warmups, changed, ...main] : [...warmups, changed, ...main], newId);
}

/** "A1", "A2", "B1" … for supersets, in the order they appear. */
export function supersetLabels(items: Arranged[]): Record<string, string> {
  const letters = new Map<string, string>();
  const counts = new Map<string, number>();
  const labels: Record<string, string> = {};
  for (const item of items) {
    const group = item.supersetGroup;
    if (!group || items.filter((other) => other.supersetGroup === group).length < 2) continue;
    if (!letters.has(group)) letters.set(group, String.fromCharCode(65 + (letters.size % 26)));
    const n = (counts.get(group) ?? 0) + 1;
    counts.set(group, n);
    labels[item.id] = `${letters.get(group)}${n}`;
  }
  return labels;
}
