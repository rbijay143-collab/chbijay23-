import React, { useMemo } from 'react';
import { CustomerRow } from '../types/customer';

interface BranchBreakdownProps {
  rows: CustomerRow[];
  activeBranch: string;
  onToggleBranch: (branch: string) => void;
}

export const BranchBreakdown: React.FC<BranchBreakdownProps> = ({
  rows,
  activeBranch,
  onToggleBranch,
}) => {
  const branches = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of rows) {
      counts[r.branch] = (counts[r.branch] || 0) + 1;
    }
    const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const max = keys.length > 0 ? counts[keys[0]] : 1;
    return keys.map((name) => ({
      name,
      count: counts[name],
      pct: (counts[name] / max) * 100,
    }));
  }, [rows]);

  return (
    <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
      <h2 className="mb-2.5 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
        Customers by branch
      </h2>
      {branches.length === 0 ? (
        <p className="py-2 text-sm text-[var(--muted)]">No customers match these filters.</p>
      ) : (
        <div className="flex max-h-[340px] flex-col gap-1.5 overflow-y-auto pr-1">
          {branches.map((b) => {
            const isSelected = activeBranch === b.name;
            return (
              <button
                key={b.name}
                type="button"
                onClick={() => onToggleBranch(b.name)}
                className={`grid w-full cursor-pointer grid-cols-[minmax(80px,120px)_1fr_38px] items-center gap-2 rounded py-0.5 text-left transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  isSelected ? 'bg-[var(--surface2)] font-semibold' : ''
                }`}
              >
                <span className="truncate px-1 text-xs text-[var(--fg)]" title={b.name}>
                  {b.name}
                </span>
                <span className="h-2 overflow-hidden rounded bg-[var(--surface2)]">
                  <span
                    className="block h-full rounded bg-[var(--accent)]"
                    style={{ width: `${b.pct}%` }}
                  />
                </span>
                <span className="pr-1 text-right text-xs text-[var(--muted)] tabular-nums">
                  {b.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
