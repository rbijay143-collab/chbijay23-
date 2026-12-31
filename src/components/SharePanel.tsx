import React from 'react';
import { Check, Copy, Download, Link2, Upload } from 'lucide-react';

interface SharePanelProps {
  open: boolean;
  totalCount: number;
  manualCount: number;
  importedCount: number;
  unsavedPreviewCount: number;
  serverOnline: boolean;
  copiedMode: 'live' | 'short' | 'snapshot' | null;
  generatedLink: { url: string; label: string; copied: boolean } | null;
  onCopyGeneratedLink: () => void;
  onSaveUnsavedFirst: () => void;
  onCopyLiveLink: () => void;
  onCopyShortShareLink: () => void;
  onCopySnapshotLink: () => void;
  onDownloadShareFile: () => void;
  onImportShareFile: (file: File) => void;
  onClose: () => void;
}

export const SharePanel: React.FC<SharePanelProps> = ({
  open,
  totalCount,
  manualCount,
  importedCount,
  unsavedPreviewCount,
  serverOnline,
  copiedMode,
  generatedLink,
  onCopyGeneratedLink,
  onSaveUnsavedFirst,
  onCopyLiveLink,
  onCopyShortShareLink,
  onCopySnapshotLink,
  onDownloadShareFile,
  onImportShareFile,
  onClose,
}) => {
  const fileRef = React.useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <section
      aria-label="Share all customer data"
      className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
            Share all customer data ({totalCount.toLocaleString()} customers)
          </h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {manualCount.toLocaleString()} manual ·{' '}
            {(importedCount > 0 ? importedCount : unsavedPreviewCount).toLocaleString()}{' '}
            {unsavedPreviewCount > 0 ? 'loaded from file / sample' : 'imported'}
            {unsavedPreviewCount > 0 && ' · Will be included automatically when sharing'}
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

      {unsavedPreviewCount > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--surface2)] px-3 py-2 text-xs">
          <span className="text-[var(--fg)]">
            You have{' '}
            <strong className="tabular-nums">{unsavedPreviewCount.toLocaleString()}</strong> loaded
            rows not yet saved to the live dashboard.
          </span>
          <button
            type="button"
            onClick={onSaveUnsavedFirst}
            className="cursor-pointer rounded bg-[var(--accent)] px-2.5 py-1 font-semibold text-[var(--accent-ink)] whitespace-nowrap hover:opacity-90"
          >
            Save all to live dashboard
          </button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCopyLiveLink}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          {copiedMode === 'live' ? (
            <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copiedMode === 'live' ? 'Copied live link' : 'Copy live dashboard link'}
        </button>

        {serverOnline && (
          <button
            type="button"
            onClick={onCopyShortShareLink}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            {copiedMode === 'short' ? (
              <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            {copiedMode === 'short' ? 'Copied snapshot URL' : 'Copy short share link'}
          </button>
        )}

        <button
          type="button"
          onClick={onCopySnapshotLink}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
        >
          {copiedMode === 'snapshot' ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          {copiedMode === 'snapshot'
            ? 'Copied link with all data'
            : 'Copy link with all data'}
        </button>

        <button
          type="button"
          onClick={onDownloadShareFile}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <Download className="h-3.5 w-3.5" />
          Download all data (.json)
        </button>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <Upload className="h-3.5 w-3.5" />
          Load shared .json
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportShareFile(f);
            e.target.value = '';
          }}
        />
      </div>

      {generatedLink && (
        <div className="mt-3 rounded-md border border-[var(--line)] bg-[var(--surface2)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[var(--fg)]">{generatedLink.label}</span>
            <span className="text-[var(--muted)]">
              {generatedLink.copied
                ? 'Copied to clipboard'
                : 'Select and copy the link below'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={generatedLink.url}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              aria-label="Share URL"
              className="font-mono-num min-w-0 flex-1 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            />
            <button
              type="button"
              onClick={onCopyGeneratedLink}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap hover:bg-[var(--surface2)]"
            >
              {generatedLink.copied ? (
                <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {generatedLink.copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
