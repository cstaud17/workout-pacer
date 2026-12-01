import { expect, test } from 'vitest';
import { parseGuide } from './importGuide';
import { parseSuggestion } from './suggestion';

test('reads reps, time, distance and per side', () => {
  expect(parseSuggestion('Suggested: 3 × 8-10 per side (Session Q)\n\n- cue')).toEqual({
    sets: 3, repMin: 8, repMax: 10, perSide: true,
  });
  expect(parseSuggestion('Suggested: 2 × 12')).toEqual({ sets: 2, repMin: 12, repMax: 12, perSide: false });
  expect(parseSuggestion('Suggested: 3 × 20-30 s per side (Session Q)')).toEqual({
    sets: 3, workSec: 20, perSide: true,
  });
  expect(parseSuggestion('Suggested: 1 × 2 min')).toEqual({ sets: 1, workSec: 120, perSide: false });
  expect(parseSuggestion('Suggested: 3 × 40 yd')?.distance).toBeCloseTo(36.576);
  expect(parseSuggestion('Suggested: 3 × 1 mile')?.distance).toBeCloseTo(1609.344);
});

test('understands what the importer writes', () => {
  const { items } = parseGuide('Moon hop, 3 x 8–10 each leg\n* Goals: fun');
  expect(parseSuggestion(items[0]!.cues)).toEqual({ sets: 3, repMin: 8, repMax: 10, perSide: true });
});

test('ignores cues without a suggestion', () => {
  expect(parseSuggestion('')).toBeUndefined();
  expect(parseSuggestion('- I was Suggested: 3 × 8')).toBeUndefined();
});
