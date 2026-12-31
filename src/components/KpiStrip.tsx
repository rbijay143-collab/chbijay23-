import React from 'react';
import { CustomerRow } from '../types/customer';

interface KpiStripProps {
  filteredRows: CustomerRow[];
  totalRowsCount: number;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ filteredRows, totalRowsCount }) => {
  const active = filteredRows.filter((r) => r.status === 'Active');
  const activeFiber = active.filter((r) => r.type === 'Fiber').length;
  const activeFtth = active.filter((r) => r.type === 'FTTH').length;
  const withoutGps = filteredRows.filter((r) => r.lat == null || r.lng == null).length;

  const isFiltered = filteredRows.length !== totalRowsCount;

  return (
    <section
      aria-label="Customer summary metrics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
    >
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-head text-2xl font-bold leading-tight text-[var(--fg)] tabular-nums">
          {filteredRows.length.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-[var(--muted)]">
          Customers{isFiltered ? ` (of ${totalRowsCount.toLocaleString()})` : ''}
        </div>
      </div>

      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-head text-2xl font-bold leading-tight text-[var(--fg)] tabular-nums">
          {active.length.toLocaleString()}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--ok)]" />
          Active
        </div>
      </div>

      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-head text-2xl font-bold leading-tight text-[var(--fg)] tabular-nums">
          {activeFiber.toLocaleString()}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--fiber)]" />
          Active Fiber
        </div>
      </div>

      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3">
        <div className="font-head text-2xl font-bold leading-tight text-[var(--fg)] tabular-nums">
          {activeFtth.toLocaleString()}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <span className="inline-block h-2.5 w-2.5 rotate-45 scale-75 bg-[var(--ftth)]" />
          Active FTTH
        </div>
      </div>

      <div className="col-span-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3.5 py-3 sm:col-span-1">
        <div className="font-head text-2xl font-bold leading-tight text-[var(--fg)] tabular-nums">
          {withoutGps.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-[var(--muted)]">Without GPS</div>
      </div>
    </section>
  );
};
