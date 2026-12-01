/** Home screen headline for the next workout in the rotation. */
export function formatNextUp(templateName?: string): string {
  return `Next up: ${templateName ?? '—'}`;
}
