import { expect, test } from 'vitest';
import { formatOfflineStatus } from './offlineStatus';

test('says whether the app is saved and where it is running', () => {
  expect(formatOfflineStatus({ kind: 'checking' }, true)).toBe('Saving for offline… · Home Screen app');
  expect(formatOfflineStatus({ kind: 'ready' }, true)).toBe('Offline ready · Home Screen app');
  expect(formatOfflineStatus({ kind: 'unsupported' }, false)).toBe('Offline not supported here · Browser tab');
});

test('includes the reason when setup fails', () => {
  expect(formatOfflineStatus({ kind: 'failed', reason: 'boom' }, false)).toBe(
    'Offline setup failed: boom · Browser tab',
  );
});
