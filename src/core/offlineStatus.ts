export type OfflineState =
  | { kind: 'checking' }
  | { kind: 'ready' }
  | { kind: 'unsupported' }
  | { kind: 'failed'; reason: string };

/** Status line telling the user whether it is safe to lose the connection. */
export function formatOfflineStatus(state: OfflineState, standalone: boolean): string {
  const where = standalone ? 'Home Screen app' : 'Browser tab';
  switch (state.kind) {
    case 'checking':
      return `Saving for offline… · ${where}`;
    case 'ready':
      return `Offline ready · ${where}`;
    case 'unsupported':
      return `Offline not supported here · ${where}`;
    case 'failed':
      return `Offline setup failed: ${state.reason} · ${where}`;
  }
}
