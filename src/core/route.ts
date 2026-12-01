export type Route =
  | { name: 'home' }
  | { name: 'exercises' }
  | { name: 'exercise-new' }
  | { name: 'exercise-import' }
  | { name: 'exercise'; id: string }
  | { name: 'exercise-edit'; id: string }
  | { name: 'settings' }
  | { name: 'workout' }
  | { name: 'workout-end' }
  | { name: 'one-off' }
  | { name: 'workouts' }
  | { name: 'template-new' }
  | { name: 'template'; id: string }
  | { name: 'template-edit'; id: string }
  | { name: 'split-new' }
  | { name: 'split'; id: string }
  | { name: 'split-edit'; id: string };

const SECTIONS = {
  exercises: { list: 'exercises', one: 'exercise' },
  templates: { list: 'workouts', one: 'template' },
  splits: { list: 'workouts', one: 'split' },
} as const;

/** Hash routes, because GitHub Pages would 404 on real paths after a refresh. */
export function parseRoute(hash: string): Route {
  const [section = '', rawId, action, ...rest] = hash.replace(/^#?\/?/, '').split('/');
  if (!rawId && (section === 'workouts' || section === 'settings' || section === 'workout' || section === 'one-off')) {
    return { name: section };
  }
  if (section === 'workout' && rawId === 'end' && !action) return { name: 'workout-end' };
  if (!Object.hasOwn(SECTIONS, section) || rest.length > 0) return { name: 'home' };
  const { list, one } = SECTIONS[section as keyof typeof SECTIONS];
  if (!rawId) return { name: list };
  if (rawId === 'new' && !action) return { name: `${one}-new` };
  if (one === 'exercise' && rawId === 'import' && !action) return { name: 'exercise-import' };
  let id: string;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    return { name: list };
  }
  return action === 'edit' ? { name: `${one}-edit`, id } : { name: one, id };
}

export function formatRoute(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'exercises':
    case 'workouts':
    case 'settings':
    case 'workout':
    case 'one-off':
      return `#/${route.name}`;
    case 'workout-end':
      return '#/workout/end';
    case 'exercise-import':
      return '#/exercises/import';
    case 'exercise-new':
    case 'template-new':
    case 'split-new':
      return `#/${route.name.replace('-new', 's/new')}`;
    case 'exercise':
    case 'template':
    case 'split':
      return `#/${route.name}s/${encodeURIComponent(route.id)}`;
    case 'exercise-edit':
    case 'template-edit':
    case 'split-edit':
      return `#/${route.name.replace('-edit', 's')}/${encodeURIComponent(route.id)}/edit`;
  }
}
