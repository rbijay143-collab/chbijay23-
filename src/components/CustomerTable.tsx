import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FolderArchive,
} from 'lucide-react';
import { ColumnMapping, CustomerRow, SortKey, SortState } from '../types/customer';
import { StatusDot, TypeMarker } from './CustomerDetailPanel';

interface CustomerTableProps {
  rows: CustomerRow[];
  allRows: CustomerRow[];
  mapping: ColumnMapping;
  selectedUid: string | null;
  checkedUids: Set<string>;
  sort: SortState;
  limit: number;
  onSort: (key: SortKey) => void;
  onShowMore: () => void;
  onSelectRow: (uid: string) => void;
  onToggleCheckRow: (uid: string) => void;
  onToggleCheckAllVisible: (visibleUids: string[]) => void;
  onOpenMigrationForChecked: () => void;
  onEditRow: (customer: CustomerRow) => void;
  onDeleteRow: (customer: CustomerRow) => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  onExportHtml: () => void;
  onExportJson: () => void;
  onExportAllFiles: () => void;
  downloadingAll?: boolean;
}

export const CustomerTable: React.FC<CustomerTableProps> = ({
  rows,
  allRows,
  mapping,
  selectedUid,
  checkedUids,
  sort,
  limit,
  onSort,
  onShowMore,
  onSelectRow,
  onToggleCheckRow,
  onToggleCheckAllVisible,
  onOpenMigrationForChecked,
  onEditRow,
  onDeleteRow,
  onExportExcel,
  onExportCsv,
  onExportHtml,
  onExportJson,
  onExportAllFiles,
  downloadingAll = false,
}) => {
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const showArea = useMemo(
    () => Boolean(mapping.area) || allRows.some((r) => r.area !== 'Unspecified'),
    [mapping.area, allRows]
  );
  const showCat = useMemo(() => allRows.some((r) => r.cat !== ''), [allRows]);
  const showOlt = useMemo(() => allRows.some((r) => r.olt !== ''), [allRows]);
  const showOdfName = useMemo(() => allRows.some((r) => r.odfName !== ''), [allRows]);
  const showOdfColorCode = useMemo(() => allRows.some((r) => r.odfColorCode !== ''), [allRows]);
  const showSw = useMemo(() => allRows.some((r) => r.sw !== ''), [allRows]);
  const showDsPort = useMemo(() => allRows.some((r) => r.dsPort !== ''), [allRows]);
  const showLastDsBoxGps = useMemo(() => allRows.some((r) => r.lastDsBoxGps !== ''), [allRows]);
  const showIp = useMemo(() => allRows.some((r) => r.ip !== ''), [allRows]);
  const showVlanId = useMemo(() => allRows.some((r) => r.vlanId !== ''), [allRows]);
  const showOnuSn = useMemo(() => allRows.some((r) => r.onuSn !== ''), [allRows]);

  const columns = useMemo(() => {
    const cols: Array<{ key: SortKey; label: string }> = [
      { key: 'cid', label: 'ID' },
      { key: 'name', label: 'Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'branch', label: 'Branch' },
    ];
    if (showArea) cols.push({ key: 'area', label: 'Area' });
    if (showCat) cols.push({ key: 'cat', label: 'Category' });
    if (showOlt) cols.push({ key: 'olt', label: 'OLT' });
    if (showOdfName) cols.push({ key: 'odfName', label: 'ODF Name' });
    if (showOdfColorCode) cols.push({ key: 'odfColorCode', label: 'ODF Color Code' });
    if (showSw) cols.push({ key: 'sw', label: 'Switch' });
    if (showDsPort) cols.push({ key: 'dsPort', label: 'DS Port' });
    if (showLastDsBoxGps) cols.push({ key: 'lastDsBoxGps', label: 'Last DS Box GPS' });
    if (showIp) cols.push({ key: 'ip', label: 'IP' });
    if (showVlanId) cols.push({ key: 'vlanId', label: 'VLAN ID' });
    if (showOnuSn) cols.push({ key: 'onuSn', label: 'ONU SN' });
    cols.push(
      { key: 'type', label: 'Type' },
      { key: 'status', label: 'Status' },
      { key: 'plan', label: 'Plan' },
      { key: 'lat', label: 'GPS' }
    );
    return cols;
  }, [
    showArea,
    showCat,
    showOlt,
    showOdfName,
    showOdfColorCode,
    showSw,
    showDsPort,
    showLastDsBoxGps,
    showIp,
    showVlanId,
    showOnuSn,
  ]);

  const visibleRows = rows.slice(0, limit);
  const visibleUids = useMemo(() => visibleRows.map((r) => r.uid), [visibleRows]);
  const allVisibleChecked =
    visibleUids.length > 0 && visibleUids.every((uid) => checkedUids.has(uid));

  const checkedNonFtthCount = useMemo(
    () => allRows.filter((r) => checkedUids.has(r.uid) && r.type !== 'FTTH').length,
    [allRows, checkedUids]
  );

  const handleRowDeleteClick = (e: React.MouseEvent, row: CustomerRow) => {
    e.stopPropagation();
    if (confirmDeleteUid === row.uid) {
      setConfirmDeleteUid(null);
      onDeleteRow(row);
    } else {
      setConfirmDeleteUid(row.uid);
      setTimeout(() => {
        setConfirmDeleteUid((prev) => (prev === row.uid ? null : prev));
      }, 4000);
    }
  };

  return (
    <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
            Customer list ({rows.length.toLocaleString()})
          </h2>
          {checkedNonFtthCount > 0 && (
            <button
              type="button"
              onClick={onOpenMigrationForChecked}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Migrate selected ({checkedNonFtthCount.toLocaleString()}) to FTTH
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Save as Excel
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            <Download className="h-3.5 w-3.5" />
            Save as CSV
          </button>
          <button
            type="button"
            onClick={onExportHtml}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Save as HTML
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            <FileJson className="h-3.5 w-3.5" />
            Save as JSON
          </button>
          <button
            type="button"
            onClick={onExportAllFiles}
            disabled={downloadingAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            {downloadingAll ? 'Preparing ZIP...' : 'Download all (ZIP)'}
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-[var(--line)]">
        <table className="w-full min-w-[780px] border-collapse text-left text-sm">
          <thead>
            <tr>
              <th className="sticky top-0 w-9 border-b border-[var(--line)] bg-[var(--surface2)] px-3 py-2">
                <input
                  type="checkbox"
                  aria-label="Select all visible rows"
                  checked={allVisibleChecked}
                  onChange={() => onToggleCheckAllVisible(visibleUids)}
                  className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--line)] accent-[var(--accent)]"
                />
              </th>
              {columns.map((col) => {
                const isSorted = sort.key === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={() => onSort(col.key)}
                    className="sticky top-0 cursor-pointer border-b border-[var(--line)] bg-[var(--surface2)] px-3 py-2 text-xs font-medium whitespace-nowrap text-[var(--muted)] select-none hover:text-[var(--fg)]"
                  >
                    {col.label}
                    {isSorted && (
                      <span className="ml-1 text-[10px]">{sort.desc ? '▼' : '▲'}</span>
                    )}
                  </th>
                );
              })}
              <th className="sticky top-0 border-b border-[var(--line)] bg-[var(--surface2)] px-3 py-2 text-xs font-medium text-[var(--muted)]" />
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="px-3 py-5 text-sm text-[var(--muted)]"
                >
                  {allRows.length > 0
                    ? 'No customers match these filters.'
                    : 'No customers yet. Press "Add customer" to add the first one, or load an Excel file.'}
                </td>
              </tr>
            ) : (
              visibleRows.map((r) => {
                const isSelected = r.uid === selectedUid;
                const isChecked = checkedUids.has(r.uid);
                const isConfirmingDelete = confirmDeleteUid === r.uid;
                return (
                  <tr
                    key={r.uid}
                    onClick={() => onSelectRow(r.uid)}
                    className={`cursor-pointer border-b border-[var(--line)] last:border-b-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent)]/10 font-medium'
                        : 'hover:bg-[var(--surface2)]'
                    }`}
                  >
                    <td
                      className="px-3 py-2"
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.name}`}
                        checked={isChecked}
                        onChange={() => onToggleCheckRow(r.uid)}
                        className="h-3.5 w-3.5 cursor-pointer rounded border-[var(--line)] accent-[var(--accent)]"
                      />
                    </td>
                    <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                      {r.cid}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--fg)]">
                      <span>{r.name}</span>
                      {r.source === 'manual' && (
                        <span className="ml-1.5 text-xs text-[var(--muted)]">· Manual</span>
                      )}
                      {r.migratedAt && (
                        <span className="ml-1.5 text-xs text-[var(--accent)]">· Migrated</span>
                      )}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                      {r.phone}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--fg)]">{r.branch}</td>
                    {showArea && (
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--fg)]">{r.area}</td>
                    )}
                    {showCat && (
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--fg)]">{r.cat}</td>
                    )}
                    {showOlt && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.olt}
                      </td>
                    )}
                    {showOdfName && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.odfName}
                      </td>
                    )}
                    {showOdfColorCode && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.odfColorCode}
                      </td>
                    )}
                    {showSw && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.sw}
                      </td>
                    )}
                    {showDsPort && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.dsPort}
                      </td>
                    )}
                    {showLastDsBoxGps && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.lastDsBoxGps}
                      </td>
                    )}
                    {showIp && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.ip}
                      </td>
                    )}
                    {showVlanId && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.vlanId}
                      </td>
                    )}
                    {showOnuSn && (
                      <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                        {r.onuSn}
                      </td>
                    )}
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--fg)]">
                        <TypeMarker type={r.type} />
                        {r.type}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--fg)]">
                        <StatusDot status={r.status} />
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-xs text-[var(--fg)]">
                      {r.plan}
                    </td>
                    <td className="font-mono-num px-3 py-2 text-xs whitespace-nowrap text-[var(--fg)]">
                      {r.lat != null && r.lng != null ? (
                        `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}`
                      ) : (
                        <span className="font-sans text-[var(--muted)]">none</span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditRow(r);
                          }}
                          className="cursor-pointer rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--fg)] transition-colors hover:bg-[var(--surface2)]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleRowDeleteClick(e, r)}
                          className={`cursor-pointer rounded border px-2 py-1 text-xs font-medium transition-colors ${
                            isConfirmingDelete
                              ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
                              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
                          }`}
                        >
                          {isConfirmingDelete ? 'Sure?' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {rows.length > limit && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
          <span>
            Showing the first {limit.toLocaleString()} rows. Use the filters or search to narrow
            down.
          </span>
          <button
            type="button"
            onClick={onShowMore}
            className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--fg)] transition-colors hover:bg-[var(--surface2)]"
          >
            Show 200 more
          </button>
        </div>
      )}
    </section>
  );
};
