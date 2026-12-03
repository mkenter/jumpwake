import { useRef, useState, type ChangeEvent } from 'react';
import { MAX_BACKUP_BYTES, parseBackup } from '../../../engine/backup';
import type { AtlasSnapshot } from '../../../engine/snapshot';
import styles from './BackupControls.module.css';

export function BackupControls({
  disabled,
  onExport,
  onRestore,
  onPendingChange,
}: {
  disabled: boolean;
  onExport: () => Promise<void>;
  onRestore: (snapshot: AtlasSnapshot) => Promise<void>;
  onPendingChange: (pending: boolean) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    setFile(null);
    if (input.current) input.current.value = '';
    onPendingChange(false);
  };
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setMessage('');
    if (selected && selected.size > MAX_BACKUP_BYTES) {
      setMessage('Backup exceeds the 10 MiB size limit.');
      if (input.current) input.current.value = '';
      return;
    }
    setFile(selected);
    onPendingChange(Boolean(selected));
  };
  const restore = async () => {
    if (!file || working) return;
    setWorking(true);
    setMessage('');
    try {
      // File.size is checked before reading; parseBackup also checks the decoded data.
      const backup = parseBackup(await file.text());
      await onRestore(backup);
      clear();
      setMessage('Backup restored.');
    } catch {
      setMessage(
        'Backup could not be restored. The saved atlas was left unchanged. Check the file and try again.',
      );
    } finally {
      setWorking(false);
    }
  };
  return (
    <section className={styles.backup} aria-labelledby="backup-title">
      <h2 id="backup-title">Atlas backup</h2>
      <p>
        Backups contain the complete atlas, including hidden world facts and
        undisclosed information. Keep the file private to avoid spoilers.
      </p>
      <button
        type="button"
        disabled={disabled || working || !!file}
        onClick={() => {
          setMessage('');
          setWorking(true);
          void onExport()
            .catch(() => setMessage('Backup could not be exported.'))
            .finally(() => setWorking(false));
        }}
      >
        Download backup
      </button>
      <label htmlFor="backup-file">
        Choose a backup to restore (maximum 10 MiB)
      </label>{' '}
      <input
        ref={input}
        id="backup-file"
        type="file"
        accept=".json,application/json"
        disabled={disabled || working || !!file}
        onChange={choose}
      />
      {file && (
        <div>
          <p>
            Replace the current atlas with this backup? This replaces its world,
            knowledge, and declared location.
          </p>
          <button
            type="button"
            disabled={disabled || working}
            onClick={() => void restore()}
          >
            Confirm restore
          </button>{' '}
          <button type="button" disabled={working} onClick={clear}>
            Cancel restore
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
