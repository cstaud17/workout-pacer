import { expect, test } from 'vitest';
import { formatNextUp } from './nextUp';

test('shows a dash when no workout is planned, otherwise its name', () => {
  expect(formatNextUp()).toBe('Next up: —');
  expect(formatNextUp('Pull')).toBe('Next up: Pull');
});
