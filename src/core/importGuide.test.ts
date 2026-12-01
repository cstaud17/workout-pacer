import { expect, test } from 'vitest';
import { parseGuide, planImport } from './importGuide';
import type { Exercise } from './types';

// Invented exercises in the same layout as the real note.
const GUIDE = `Session Q: Moon work
Warm-up: 5 min hopping, then Drift Q (below).
Cable moon row, 3 x 10-12

* Goals: strength.
* How to: pull, 2 x slowly.
* Variations:
   * Dumbbell version, 3 x 8.

Comet plank, 3 x 20-30 s per side

* How to: hold.
* Variations: barbell later.

Rocket carry, 3 x 40 yd

* How to: one dumbbell at your side.

Session R: More
Star raise (low bench), 2 x 8 per side

* How to: lift.
`;

test('finds exercises, keeps their cues and reports the rest', () => {
  const { items, unmatched } = parseGuide(GUIDE);
  expect(items.map((i) => [i.name, i.trackingType, i.equipment])).toEqual([
    ['Cable moon row', 'weight_reps', 'Cable'],
    ['Comet plank', 'time', ''],
    ['Rocket carry', 'distance_time', 'Dumbbell'],
    ['Star raise (low bench)', 'reps', 'Bench'],
  ]);
  expect(items[0]!.cues).toBe(
    'Suggested: 3 × 10-12 (Session Q)\n\n- **Goals:** strength.\n- **How to:** pull, 2 x slowly.\n- **Variations:**\n   - Dumbbell version, 3 x 8.',
  );
  expect(items[1]!.cues).toContain('3 × 20-30 s per side (Session Q)');
  expect(items[3]!.cues).toContain('2 × 8 per side (Session R)');
  expect(items[0]!.muscleGroups).toEqual(['Back', 'Biceps']);
  expect(unmatched).toEqual(['Warm-up: 5 min hopping, then Drift Q (below).']);
});

test('accepts markdown headings, dashes, tabs, bold, CRLF and frontmatter', () => {
  const { items, unmatched } = parseGuide(
    '---\r\ntags: x\r\n---\r\n## Session Q\r\n### **Moon hop** — 3 × 8–10\r\n- How to: hop\r\n\t- higher\r\n### Star hop\r\n- Goals: fun\r\n',
  );
  expect(items.map((i) => i.name)).toEqual(['Moon hop', 'Star hop']);
  expect(items[0]!.cues).toBe('Suggested: 3 × 8–10 (Session Q)\n\n- **How to:** hop\n    - higher');
  expect(items[1]!.cues).toBe('From: Session Q\n\n- **Goals:** fun');
  expect(unmatched).toEqual(['tags: x']);
});

test('keeps labelled lines whose bullets were lost in copying', () => {
  const { items } = parseGuide('Moon hop, 3 x 8\nGoals: fun\nHow to: hop\nStar hop, 3 x 8\nGoals: more');
  expect(items.map((i) => i.cues)).toEqual([
    'Suggested: 3 × 8\n\n- **Goals:** fun\n- **How to:** hop',
    'Suggested: 3 × 8\n\n- **Goals:** more',
  ]);
});

test('bullets under an unknown heading never attach to the previous exercise', () => {
  const { items, unmatched } = parseGuide('Moon hop, 3 x 8\n* Goals: fun\nDrift Q:\n* float\n');
  expect(items[0]!.cues).not.toContain('float');
  expect(unmatched).toEqual(['Drift Q:', '* float']);
});

test('empty input gives nothing', () => {
  expect(parseGuide(' \n')).toEqual({ items: [], unmatched: [] });
});

test('plans adds, duplicates, repeats, skips and invalid names', () => {
  const item = parseGuide('Moon hop, 3 x 8').items[0]!;
  const existing = [{ id: '1', name: 'OLD-hop', archived: true } as Exercise];
  const items = [
    { ...item, include: false },
    item,
    { ...item, name: 'moon  HOP' },
    { ...item, name: 'Old hop' },
    { ...item, name: 'Old hop', replaceCues: true },
    { ...item, name: 'Old hop', replaceCues: true },
    { ...item, name: ' ' },
  ];
  const plan = planImport(items, existing);
  expect(plan.map((s) => s.kind)).toEqual(['skip', 'add', 'repeat', 'exists', 'exists', 'repeat', 'invalid']);
  expect(plan[3]).toMatchObject({ replace: false });
  expect(plan[4]).toMatchObject({ replace: true });
});
