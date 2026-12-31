import React, { useMemo } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import {
  ColumnMapping,
  CustomerRow,
  DEFAULT_CATEGORIES,
  FIELDS,
  FieldKey,
  FilterState,
} from '../types/customer';

interface FilterToolbarProps {
  allRows: CustomerRow[];
  filters: FilterState;
  headers: string[];
  mapping: ColumnMapping;
  onFilterChange: (patch: Partial<FilterState>) => void;
  onResetFilters: () => void;
  onMappingChange: (key: FieldKey, columnName: string) => void;
}

function uniqueSortedByFreq(rows: CustomerRow[], key: keyof CustomerRow): string[] {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const val = String(r[key] ?? '');
    counts[val] = (counts[val] || 0) + 1;
  }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
}

function uniqueNonEmptySorted(rows: CustomerRow[], key: keyof CustomerRow): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const val = String(r[key] ?? '');
    if (val !== '') set.add(val);
  }
  return Array.from(set).sort();
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  allRows,
  filters,
  headers,
  mapping,
  onFilterChange,
  onResetFilters,
  onMappingChange,
}) => {
  const statuses = useMemo(() => uniqueSortedByFreq(allRows, 'status'), [allRows]);
  const types = useMemo(() => uniqueSortedByFreq(allRows, 'type'), [allRows]);
  const branches = useMemo(() => uniqueSortedByFreq(allRows, 'branch').sort(), [allRows]);
  const areas = useMemo(() => uniqueSortedByFreq(allRows, 'area').sort(), [allRows]);
  const olts = useMemo(() => uniqueNonEmptySorted(allRows, 'olt'), [allRows]);
  const switches = useMemo(() => uniqueNonEmptySorted(allRows, 'sw'), [allRows]);
  const categories = DEFAULT_CATEGORIES;

  const showArea = Boolean(mapping.area) || allRows.some((r) => r.area !== 'Unspecified');
  const showOlt = olts.length > 0;
  const showSw = switches.length > 0;
  const showCat = useMemo(
    () => allRows.some((r) => DEFAULT_CATEGORIES.includes(r.cat)),
    [allRows]
  );
  const showMigration = useMemo(
    () =>
      allRows.some(
        (r) => (r.status === 'Active' && r.type !== 'FTTH') || Boolean(r.migratedAt)
      ),
    [allRows]
  );

  const selectClass =
    'min-w-[140px] max-w-full rounded-md border border-[var(--line)] bg-[var(--surface2)] px-2.5 py-2 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]';

  return (
    <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex min-w-[220px] flex-1 flex-col gap-1">
          <label htmlFor="filter-q" className="text-xs text-[var(--muted)]">
            Search name, phone, address, branch
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              id="filter-q"
              type="search"
              value={filters.q}
              onChange={(e) => onFilterChange({ q: e.target.value })}
              placeholder="e.g. Ram, 9841, Butwal"
              className="w-full rounded-md border border-[var(--line)] bg-[var(--surface2)] py-2 pr-3 pl-8 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="filter-branch" className="text-xs text-[var(--muted)]">
            Branch
          </label>
          <select
            id="filter-branch"
            value={filters.branch}
            onChange={(e) => onFilterChange({ branch: e.target.value })}
            className={selectClass}
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="filter-status" className="text-xs text-[var(--muted)]">
            Status
          </label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(e) => onFilterChange({ status: e.target.value })}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="filter-type" className="text-xs text-[var(--muted)]">
            Service type
          </label>
          <select
            id="filter-type"
            value={filters.type}
            onChange={(e) => onFilterChange({ type: e.target.value })}
            className={selectClass}
          >
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {showArea && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-area" className="text-xs text-[var(--muted)]">
              Area
            </label>
            <select
              id="filter-area"
              value={filters.area}
              onChange={(e) => onFilterChange({ area: e.target.value })}
              className={selectClass}
            >
              <option value="">All areas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        )}

        {showOlt && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-olt" className="text-xs text-[var(--muted)]">
              OLT
            </label>
            <select
              id="filter-olt"
              value={filters.olt}
              onChange={(e) => onFilterChange({ olt: e.target.value })}
              className={selectClass}
            >
              <option value="">All OLTs</option>
              {olts.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
        )}

        {showSw && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-sw" className="text-xs text-[var(--muted)]">
              Switch
            </label>
            <select
              id="filter-sw"
              value={filters.sw}
              onChange={(e) => onFilterChange({ sw: e.target.value })}
              className={selectClass}
            >
              <option value="">All switches</option>
              {switches.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}

        {showCat && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-cat" className="text-xs text-[var(--muted)]">
              Category
            </label>
            <select
              id="filter-cat"
              value={filters.cat}
              onChange={(e) => onFilterChange({ cat: e.target.value })}
              className={selectClass}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {showMigration && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-migration" className="text-xs text-[var(--muted)]">
              Migration
            </label>
            <select
              id="filter-migration"
              value={filters.migration}
              onChange={(e) =>
                onFilterChange({
                  migration: e.target.value as FilterState['migration'],
                })
              }
              className={selectClass}
            >
              <option value="">All records</option>
              <option value="eligible">Active ready for FTTH</option>
              <option value="migrated">Migrated to FTTH</option>
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={onResetFilters}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-[var(--muted)] select-none hover:text-[var(--fg)]">
          Column mapping (check this if an Excel column was picked wrongly)
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {FIELDS.map(([key, label]) => (
            <div key={key} className="flex flex-col gap-1">
              <label htmlFor={`map-${key}`} className="text-xs text-[var(--muted)]">
                {label}
              </label>
              <select
                id={`map-${key}`}
                value={mapping[key] || ''}
                onChange={(e) => onMappingChange(key, e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface2)] px-2.5 py-1.5 text-xs text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              >
                <option value="">(none)</option>
                {key === 'type' && <option value="__sheet">(use sheet name)</option>}
                {headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-[var(--muted)]">
          GPS can be one column (&quot;27.7172, 85.3240&quot;) or two columns (latitude and
          longitude). Service type can also come from the sheet name if you keep Fiber and FTTH on
          separate sheets.
        </p>
      </details>
    </section>
  );
};
