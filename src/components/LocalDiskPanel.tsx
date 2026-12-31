import React from 'react';
import { Download, FolderOpen, HardDrive, RefreshCw, Save, Unlink, Upload } from 'lucide-react';

interface LocalDiskPanelProps {
  open: boolean;
  totalCount: number;
  persistentGranted: boolean;
  lastSavedAt: string | null;
  diskFileName: string | null;
  diskPermission: 'none' | 'granted' | 'prompt';
  pickerBlocked: boolean;
  onLinkSaveFile: () => void;
  onOpenDiskFile: () => void;
  onReconnectDiskFile: () => void;
  onSyncDiskNow: () => void;
  onUnlinkDiskFile: () => void;
  onDownloadBackup: () => void;
  onRestoreBackupFile: (file: File) => void;
  onClose: () => void;
}

export const LocalDiskPanel: React.FC<LocalDiskPanelProps> = ({
  open,
  totalCount,
  persistentGranted,
  lastSavedAt,
  diskFileName,
  diskPermission,
  pickerBlocked,
  onLinkSaveFile,
  onOpenDiskFile,
  onReconnectDiskFile,
  onSyncDiskNow,
  onUnlinkDiskFile,
  onDownloadBackup,
  onRestoreBackupFile,
  onClose,
}) => {
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <section
      aria-label="Local computer disk storage"
      className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
            <HardDrive className="h-3.5 w-3.5 text-[var(--accent)]" />
            Save to computer local disk ({totalCount.toLocaleString()} customers)
          </h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Browser disk storage (OPFS + IndexedDB) saves every entry on this computer so it stays
            safe after closing the browser or restarting the computer
            {persistentGranted ? ' · Persistent storage active' : ''}.
            {lastSavedAt ? ` · Last saved ${lastSavedAt}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface2)] hover:text-[var(--fg)]"
        >
          Close
        </button>
      </div>

      {diskFileName && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--surface2)] px-3 py-2 text-xs">
          <div className="min-w-0 text-[var(--fg)]">
            Linked computer file: <strong className="font-mono-num">{diskFileName}</strong>
            <span className="text-[var(--muted)]">
              {' '}
              ·{' '}
              {diskPermission === 'granted'
                ? 'Auto-saving every entry directly to this file'
                : 'Reconnect once after restart to resume auto-saving to this file'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {diskPermission === 'prompt' ? (
              <button
                type="button"
                onClick={onReconnectDiskFile}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[var(--accent)] px-2.5 py-1 font-semibold text-[var(--accent-ink)] whitespace-nowrap hover:opacity-90"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect disk file
              </button>
            ) : (
              <button
                type="button"
                onClick={onSyncDiskNow}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--fg)] whitespace-nowrap hover:bg-[var(--surface2)]"
              >
                <Save className="h-3.5 w-3.5" />
                Save to file now
              </button>
            )}
            <button
              type="button"
              onClick={onUnlinkDiskFile}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--muted)] whitespace-nowrap hover:bg-[var(--surface2)] hover:text-[var(--fg)]"
            >
              <Unlink className="h-3.5 w-3.5" />
              Unlink
            </button>
          </div>
        </div>
      )}

      {pickerBlocked && (
        <p className="mt-2.5 text-xs text-[var(--muted)]">
          Direct hard-drive file picking is restricted inside an embedded preview frame. Your
          entries still auto-save to this computer&apos;s browser disk storage (OPFS + IndexedDB),
          and you can also open the app URL in its own browser tab or download a{' '}
          <span className="font-mono-num">.json</span> file below.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onLinkSaveFile}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
        >
          <Save className="h-3.5 w-3.5" />
          {diskFileName ? 'Change linked disk file' : 'Auto-save to a file on this PC'}
        </button>

        <button
          type="button"
          onClick={onOpenDiskFile}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Open disk file
        </button>

        <button
          type="button"
          onClick={onDownloadBackup}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <Download className="h-3.5 w-3.5" />
          Download backup (.json)
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <Upload className="h-3.5 w-3.5" />
          Load backup (.json)
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onRestoreBackupFile(f);
            e.target.value = '';
          }}
        />
      </div>
    </section>
  );
};
