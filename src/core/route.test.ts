import { expect, test } from 'vitest';
import { formatRoute, parseRoute, type Route } from './route';

test('every route survives a round trip', () => {
  const routes: Route[] = [
    { name: 'home' },
    { name: 'exercises' },
    { name: 'exercise-new' },
    { name: 'exercise-import' },
    { name: 'exercise', id: 'a/b c' },
    { name: 'exercise-edit', id: 'a/b c' },
    { name: 'workouts' },
    { name: 'settings' },
    { name: 'workout' },
    { name: 'workout-end' },
    { name: 'one-off' },
    { name: 'template-new' },
    { name: 'template', id: 'a/b c' },
    { name: 'template-edit', id: 'new' },
    { name: 'split-new' },
    { name: 'split', id: 'import' },
    { name: 'split-edit', id: 'a/b c' },
  ];
  for (const route of routes) expect(parseRoute(formatRoute(route))).toEqual(route);
});

test('unknown or broken hashes fall back safely', () => {
  expect(parseRoute('')).toEqual({ name: 'home' });
  expect(parseRoute('#/nope')).toEqual({ name: 'home' });
  expect(parseRoute('#/constructor/x')).toEqual({ name: 'home' });
  expect(parseRoute('#/templates')).toEqual({ name: 'workouts' });
  expect(parseRoute('#/exercises/%E0%A4%A')).toEqual({ name: 'exercises' });
});
