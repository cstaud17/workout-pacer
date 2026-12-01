export type Route =
  | { name: 'home' }
  | { name: 'exercises' }
  | { name: 'exercise-new' }
  | { name: 'exercise-import' }
  | { name: 'exercise'; id: string }
  | { name: 'exercise-edit'; id: string };

/** Hash routes, because GitHub Pages would 404 on real paths after a refresh. */
export function parseRoute(hash: string): Route {
  const [section, rawId, action, ...rest] = hash.replace(/^#?\/?/, '').split('/');
  if (section !== 'exercises' || rest.length > 0) return { name: 'home' };
  if (!rawId) return { name: 'exercises' };
  if (rawId === 'new' && !action) return { name: 'exercise-new' };
  if (rawId === 'import' && !action) return { name: 'exercise-import' };
  let id: string;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    return { name: 'exercises' };
  }
  return action === 'edit' ? { name: 'exercise-edit', id } : { name: 'exercise', id };
}

export function formatRoute(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'exercises':
      return '#/exercises';
    case 'exercise-new':
      return '#/exercises/new';
    case 'exercise-import':
      return '#/exercises/import';
    case 'exercise':
      return `#/exercises/${encodeURIComponent(route.id)}`;
    case 'exercise-edit':
      return `#/exercises/${encodeURIComponent(route.id)}/edit`;
  }
}
