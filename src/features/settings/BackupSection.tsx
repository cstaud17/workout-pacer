import { useState, type ChangeEvent } from 'react';
import { ErrorNote, primaryButton, secondaryButton } from '../../components/ui';
import { backupFileName, describeData, makeBackup, parseBackup, type Backup } from '../../core/backup';
import { formatLastBackup } from '../../core/settings';
import { readAll, replaceAll } from '../../db/backup';
import { saveSettings } from '../../db/settings';
import { useLiveQuery } from '../../db/useLiveQuery';

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function BackupSection({ lastBackupAt }: { lastBackupAt?: number }) {
  // Kept loaded, so the share sheet opens directly from the tap as phones require.
  const { data, error: loadError } = useLiveQuery(readAll);
  const [pending, setPending] = useState<Backup>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setMessage('');
    setError('');
  };
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  const save = async () => {
    if (!data) return;
    reset();
    const now = Date.now();
    const file = new File([JSON.stringify(makeBackup(data, now))], backupFileName(now), { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setMessage('Shared. Check that the file is where you saved it.');
      } else {
        download(file);
        setMessage('Backup file downloaded.');
      }
      await saveSettings({ lastBackupAt: now });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) fail(e);
    }
  };

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    reset();
    setPending(undefined);
    if (!file) return;
    try {
      const result = parseBackup(await file.text());
      if (result.ok) setPending(result.backup);
      else setError(result.error);
    } catch (e) {
      fail(e);
    } finally {
      input.value = '';
    }
  };

  const restore = async () => {
    if (!pending || !window.confirm('Replace everything in the app with this backup? This can’t be undone.')) return;
    reset();
    setBusy(true);
    try {
      await replaceAll(pending.data);
      // What is in the app now is exactly what that file holds.
      await saveSettings({ lastBackupAt: pending.exportedAt });
      setPending(undefined);
      setMessage('Backup restored.');
    } catch (e) {
      setError(`Nothing was changed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="text-sm text-slate-300">{formatLastBackup(lastBackupAt, Date.now())}</p>
      {data && <p className="text-sm text-slate-400">In the app: {describeData(data)}</p>}
      {(error || loadError) && <ErrorNote>{error || loadError}</ErrorNote>}
      {message && <p role="status" className="text-emerald-400">{message}</p>}
      <button type="button" className={primaryButton} disabled={!data || busy} onClick={() => void save()}>
        Save backup
      </button>
      <label className={`${secondaryButton} cursor-pointer focus-within:ring-2 focus-within:ring-emerald-500`}>
        Restore from file
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={busy}
          onChange={(e) => void choose(e)}
        />
      </label>
      {pending && (
        <div className="space-y-3 rounded-xl border border-amber-700 p-4">
          <p className="font-semibold text-amber-300">
            Backup from {new Date(pending.exportedAt).toLocaleString()}
          </p>
          <p className="text-sm">{describeData(pending.data)}</p>
          <p className="text-sm text-slate-300">
            This replaces everything in the app. Save a backup of what you have now first if you might need it.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className={secondaryButton} disabled={busy} onClick={() => { reset(); setPending(undefined); }}>
              Cancel
            </button>
            <button
              type="button"
              className={`${secondaryButton} bg-red-800 active:bg-red-700`}
              disabled={busy}
              onClick={() => void restore()}
            >
              Replace all
            </button>
          </div>
        </div>
      )}
    </>
  );
}
