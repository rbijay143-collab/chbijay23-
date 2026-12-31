import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, Check, Copy, ExternalLink, Pencil, Trash2 } from 'lucide-react';
import { CustomerRow } from '../types/customer';
import { copyTextToClipboard } from '../utils/clipboard';
import { parseGPS, txt } from '../utils/customerParsing';

interface CustomerDetailPanelProps {
  customer: CustomerRow | null;
  onEdit: (customer: CustomerRow) => void;
  onDelete: (customer: CustomerRow) => void;
  onMigrateOne: (customer: CustomerRow) => void;
}

export const CustomerDetailPanel: React.FC<CustomerDetailPanelProps> = ({
  customer,
  onEdit,
  onDelete,
  onMigrateOne,
}) => {
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setCopied(false);
    setConfirmDelete(false);
  }, [customer?.uid]);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(t);
  }, [confirmDelete]);

  if (!customer) {
    return (
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
        <h2 className="mb-2 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
          Selected customer
        </h2>
        <p className="py-1 text-sm text-[var(--muted)]">
          Click a point on the map or a row in the table.
        </p>
      </section>
    );
  }

  const rawEntries = Object.keys(customer.raw)
    .filter((k) => k !== '__sheet')
    .map((k) => ({ key: k, value: txt(customer.raw[k]) }))
    .filter((item) => item.value !== '');

  const coords =
    customer.lat != null && customer.lng != null
      ? `${customer.lat.toFixed(6)}, ${customer.lng.toFixed(6)}`
      : null;

  const dsBoxCoords = parseGPS(customer.lastDsBoxGps);

  const handleCopy = async () => {
    if (!coords) return;
    const ok = await copyTextToClipboard(coords);
    setCopied(ok);
    if (ok) {
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
        Selected customer
      </h2>

      <dl className="grid grid-cols-[minmax(95px,36%)_1fr] gap-x-3 gap-y-1.5 text-sm">
        {rawEntries.map((entry) => (
          <React.Fragment key={entry.key}>
            <dt className="break-words text-xs text-[var(--muted)]">{entry.key}</dt>
            <dd className="break-words text-[var(--fg)] tabular-nums">{entry.value}</dd>
          </React.Fragment>
        ))}

        <dt className="text-xs text-[var(--muted)]">Service type</dt>
        <dd className="flex items-center gap-1.5 text-[var(--fg)]">
          <TypeMarker type={customer.type} />
          <span>{customer.type}</span>
        </dd>

        <dt className="text-xs text-[var(--muted)]">Status</dt>
        <dd className="flex items-center gap-1.5 text-[var(--fg)]">
          <StatusDot status={customer.status} />
          <span>{customer.status}</span>
        </dd>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {coords ? (
          <>
            <a
              href={`https://www.google.com/maps?q=${customer.lat},${customer.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in Google Maps
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[var(--ok)]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy GPS'}
            </button>
          </>
        ) : (
          <span className="text-xs text-[var(--muted)]">
            This customer has no valid GPS location.
          </span>
        )}

        {dsBoxCoords && (
          <a
            href={`https://www.google.com/maps?q=${dsBoxCoords[0]},${dsBoxCoords[1]}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Last DS Box in Maps
          </a>
        )}

        {customer.type !== 'FTTH' && (
          <button
            type="button"
            onClick={() => onMigrateOne(customer)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {customer.status === 'Active' ? 'Migrate to FTTH' : 'Migrate to Active FTTH'}
          </button>
        )}

        <button
          type="button"
          onClick={() => onEdit(customer)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit customer
        </button>

        <button
          type="button"
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true);
            } else {
              onDelete(customer);
            }
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
            confirmDelete
              ? 'border-[var(--bad)] bg-[var(--bad)] text-white'
              : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5" />
          {confirmDelete ? 'Click again to delete' : 'Delete customer'}
        </button>
      </div>
    </section>
  );
};

export const TypeMarker: React.FC<{ type: string }> = ({ type }) => {
  if (type === 'Fiber') {
    return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--fiber)]" />;
  }
  if (type === 'FTTH') {
    return (
      <span className="inline-block h-2.5 w-2.5 shrink-0 rotate-45 scale-75 bg-[var(--ftth)]" />
    );
  }
  return (
    <span
      className="inline-block h-0 w-0 shrink-0 border-x-[5px] border-b-[9px] border-x-transparent"
      style={{ borderBottomColor: 'var(--other)' }}
    />
  );
};

export const StatusDot: React.FC<{ status: string }> = ({ status }) => {
  const color =
    status === 'Active' ? 'var(--ok)' : status === 'Inactive' ? 'var(--bad)' : 'var(--muted)';
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />;
};
