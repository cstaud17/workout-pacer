/** Returns the normalized URL if it is a plain web link, otherwise undefined (blocks javascript: etc.). */
export function safeWebUrl(text: string): string | undefined {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}
