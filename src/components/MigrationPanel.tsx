import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { CustomerRow } from '../types/customer';

export interface MigrationOptions {
  targetUids: string[];
  migrationDate: string;
  targetOlt: string;
  newPlan: string;
}

interface MigrationPanelProps {
  open: boolean;
  allRows: CustomerRow[];
  filteredRows: CustomerRow[];
  checkedUids: Set<string>;
  onMigrate: (options: MigrationOptions) => void;
  onClose: () => void;
}

export const MigrationPanel: React.FC<MigrationPanelProps> = ({
  open,
  allRows,
  filteredRows,
  checkedUids,
  onMigrate,
  onClose,
}) => {
  const [scope, setScope] = useState<'checked' | 'filtered' | 'all'>('filtered');
  const [includeOtherTypes, setIncludeOtherTypes] = useState(false);
  const [targetOlt, setTargetOlt] = useState('');
  const [newPlan, setNewPlan] = useState('');
  const [migrationDate, setMigrationDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const panelRef = useRef<HTMLElement | null>(null);

  const isEligible = (r: CustomerRow) => {
    if (r.type === 'FTTH') return false;
    if (r.status !== 'Active') return false;
    if (!includeOtherTypes && r.type !== 'Fiber') return false;
    return true;
  };

  const checkedEligible = useMemo(
    () => allRows.filter((r) => checkedUids.has(r.uid) && r.type !== 'FTTH'),
    [allRows, checkedUids]
  );

  const filteredEligible = useMemo(
    () => filteredRows.filter(isEligible),
    [filteredRows, includeOtherTypes]
  );

  const allEligible = useMemo(
    () => allRows.filter(isEligible),
    [allRows, includeOtherTypes]
  );

  const oltOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.olt) set.add(r.olt);
    }
    return Array.from(set).sort();
  }, [allRows]);

  useEffect(() => {
    if (!open) return;
    if (checkedEligible.length > 0) {
      setScope('checked');
    } else if (filteredEligible.length > 0) {
      setScope('filtered');
    } else {
      setScope('all');
    }
    setTimeout(() => {
      panelRef.current?.scrollIntoView({ block: 'nearest' });
    }, 10);
  }, [open, checkedEligible.length, filteredEligible.length]);

  if (!open) return null;

  const activeTargets =
    scope === 'checked'
      ? checkedEligible
      : scope === 'filtered'
      ? filteredEligible
      : allEligible;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTargets.length === 0) return;
    onMigrate({
      targetUids: activeTargets.map((r) => r.uid),
      migrationDate: migrationDate || new Date().toISOString().slice(0, 10),
      targetOlt: targetOlt.trim(),
      newPlan: newPlan.trim(),
    });
  };

  const inputClass =
    'w-full min-w-0 rounded-md border border-[var(--line)] bg-[var(--surface2)] px-2.5 py-2 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]';

  return (
    <section
      ref={panelRef}
      aria-label="Migrate Active customers to FTTH"
      className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
          Migrate Active to FTTH
        </h2>
        <span className="text-xs text-[var(--muted)] tabular-nums">
          {filteredEligible.length.toLocaleString()} filtered active ·{' '}
          {allEligible.length.toLocaleString()} total active eligible
        </span>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="mig-scope" className="text-xs text-[var(--muted)]">
              Customers to migrate
            </label>
            <select
              id="mig-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as 'checked' | 'filtered' | 'all')}
              className={inputClass}
            >
              {checkedEligible.length > 0 && (
                <option value="checked">
                  Checked in table ({checkedEligible.length.toLocaleString()})
                </option>
              )}
              <option value="filtered">
                Filtered active ({filteredEligible.length.toLocaleString()})
              </option>
              <option value="all">
                All active ({allEligible.length.toLocaleString()})
              </option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mig-olt" className="text-xs text-[var(--muted)]">
              Target FTTH OLT (optional)
            </label>
            <input
              id="mig-olt"
              list="mig-olt-list"
              value={targetOlt}
              onChange={(e) => setTargetOlt(e.target.value)}
              placeholder="Keep existing OLT"
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="mig-olt-list">
              {oltOptions.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mig-plan" className="text-xs text-[var(--muted)]">
              New plan / speed (optional)
            </label>
            <input
              id="mig-plan"
              value={newPlan}
              onChange={(e) => setNewPlan(e.target.value)}
              placeholder="Keep existing plan"
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="mig-date" className="text-xs text-[var(--muted)]">
              Migration date
            </label>
            <input
              id="mig-date"
              type="date"
              value={migrationDate}
              onChange={(e) => setMigrationDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--muted)] select-none">
          <input
            type="checkbox"
            checked={includeOtherTypes}
            onChange={(e) => setIncludeOtherTypes(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--line)] accent-[var(--accent)]"
          />
          Include Active customers with &quot;Unspecified&quot; or other non-Fiber service types
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={activeTargets.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowRightLeft className="h-4 w-4" />
            Migrate {activeTargets.length.toLocaleString()} customer
            {activeTargets.length === 1 ? '' : 's'} to FTTH
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            Close
          </button>
          <span className="text-xs text-[var(--muted)]">
            {activeTargets.length > 0
              ? 'Service type will be updated to FTTH while keeping status Active and saving migration date.'
              : 'No eligible Active non-FTTH customers in this selection.'}
          </span>
        </div>
      </form>
    </section>
  );
};
