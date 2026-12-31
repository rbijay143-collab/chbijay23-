import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, LocateFixed, MapPin, X } from 'lucide-react';
import {
  CustomerFormData,
  CustomerRow,
  DEFAULT_CATEGORIES,
  KNOWN_BRANCHES,
  ODF_COLOR_CODE_SUGGESTIONS,
} from '../types/customer';
import { parseGPS } from '../utils/customerParsing';

interface CustomerFormPanelProps {
  open: boolean;
  editingCustomer: CustomerRow | null;
  allRows: CustomerRow[];
  pickTarget: 'customer' | 'dsBox' | null;
  pickedCoords: { lat: number; lng: number } | null;
  pickedDsBoxCoords: { lat: number; lng: number } | null;
  onTogglePick: (target: 'customer' | 'dsBox') => void;
  onPinPreviewChange: (coords: { lat: number; lng: number } | null) => void;
  onDsBoxPinPreviewChange: (coords: { lat: number; lng: number } | null) => void;
  onSave: (data: CustomerFormData, editing: CustomerRow | null) => string | null;
  onClose: () => void;
}

export const CustomerFormPanel: React.FC<CustomerFormPanelProps> = ({
  open,
  editingCustomer,
  allRows,
  pickTarget,
  pickedCoords,
  pickedDsBoxCoords,
  onTogglePick,
  onPinPreviewChange,
  onDsBoxPinPreviewChange,
  onSave,
  onClose,
}) => {
  const [cid, setCid] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [branch, setBranch] = useState('');
  const [cat, setCat] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [olt, setOlt] = useState('');
  const [odfName, setOdfName] = useState('');
  const [odfColorCode, setOdfColorCode] = useState('');
  const [sw, setSw] = useState('');
  const [dsPort, setDsPort] = useState('');
  const [lastDsBoxGps, setLastDsBoxGps] = useState('');
  const [ip, setIp] = useState('');
  const [vlanId, setVlanId] = useState('');
  const [onuSn, setOnuSn] = useState('');
  const [type, setType] = useState('FTTH');
  const [status, setStatus] = useState('Active');
  const [plan, setPlan] = useState('');
  const [gps, setGps] = useState('');
  const [locatingGps, setLocatingGps] = useState(false);
  const [locatingDsBoxGps, setLocatingDsBoxGps] = useState(false);
  const [message, setMessage] = useState('');

  const nameRef = useRef<HTMLInputElement | null>(null);
  const cidRef = useRef<HTMLInputElement | null>(null);
  const gpsRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  // Sync form fields when opening or switching editingCustomer
  useEffect(() => {
    if (!open) return;
    if (editingCustomer) {
      setCid(editingCustomer.cid);
      setName(editingCustomer.name === '(no name)' ? '' : editingCustomer.name);
      setPhone(editingCustomer.phone);
      setBranch(editingCustomer.branch === 'Unspecified' ? '' : editingCustomer.branch);
      setCat(DEFAULT_CATEGORIES.includes(editingCustomer.cat) ? editingCustomer.cat : '');
      setAddress(editingCustomer.address);
      setArea(editingCustomer.area === 'Unspecified' ? '' : editingCustomer.area);
      setOlt(editingCustomer.olt);
      setOdfName(editingCustomer.odfName);
      setOdfColorCode(editingCustomer.odfColorCode);
      setSw(editingCustomer.sw);
      setDsPort(editingCustomer.dsPort);
      setLastDsBoxGps(editingCustomer.lastDsBoxGps);
      setIp(editingCustomer.ip);
      setVlanId(editingCustomer.vlanId);
      setOnuSn(editingCustomer.onuSn);
      setType(editingCustomer.type === 'Unspecified' ? '' : editingCustomer.type);
      setStatus(editingCustomer.status === 'Unknown' ? '' : editingCustomer.status);
      setPlan(editingCustomer.plan);
      setGps(
        editingCustomer.lat != null && editingCustomer.lng != null
          ? `${editingCustomer.lat.toFixed(6)}, ${editingCustomer.lng.toFixed(6)}`
          : ''
      );
      setMessage('');
    } else {
      setCid('');
      setName('');
      setPhone('');
      setBranch('');
      setCat('');
      setAddress('');
      setArea('');
      setOlt('');
      setOdfName('');
      setOdfColorCode('');
      setSw('');
      setDsPort('');
      setLastDsBoxGps('');
      setIp('');
      setVlanId('');
      setOnuSn('');
      setType('FTTH');
      setStatus('Active');
      setPlan('');
      setGps('');
      setMessage('');
    }
    setTimeout(() => {
      panelRef.current?.scrollIntoView({ block: 'nearest' });
      nameRef.current?.focus();
    }, 10);
  }, [open, editingCustomer]);

  // Sync GPS text input when user picks customer point on the map
  useEffect(() => {
    if (pickedCoords) {
      const la = pickedCoords.lat.toFixed(6);
      const ln = pickedCoords.lng.toFixed(6);
      setGps(`${la}, ${ln}`);
      setMessage(`Selected customer GPS location: ${la}, ${ln}`);
      setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }, [pickedCoords]);

  // Sync Last DS Box GPS when user picks DS box point on the map
  useEffect(() => {
    if (pickedDsBoxCoords) {
      const la = pickedDsBoxCoords.lat.toFixed(6);
      const ln = pickedDsBoxCoords.lng.toFixed(6);
      setLastDsBoxGps(`${la}, ${ln}`);
      setMessage(`Selected Last DS Box GPS: ${la}, ${ln}`);
      setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  }, [pickedDsBoxCoords]);

  const branchOptions = useMemo(() => {
    const set = new Set<string>(KNOWN_BRANCHES);
    for (const r of allRows) {
      if (r.branch && r.branch !== 'Unspecified') set.add(r.branch);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const oltOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.olt) set.add(r.olt);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const odfNameOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.odfName) set.add(r.odfName);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const odfColorCodeOptions = useMemo(() => {
    const set = new Set<string>(ODF_COLOR_CODE_SUGGESTIONS);
    for (const r of allRows) {
      if (r.odfColorCode) set.add(r.odfColorCode);
    }
    return Array.from(set);
  }, [allRows]);

  const swOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.sw) set.add(r.sw);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const dsPortOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.dsPort) set.add(r.dsPort);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const vlanIdOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of allRows) {
      if (r.vlanId) set.add(r.vlanId);
    }
    return Array.from(set).sort();
  }, [allRows]);

  const typeOptions = useMemo(() => {
    const base = ['FTTH', 'Fiber'];
    if (type && !base.includes(type)) return [...base, type];
    return base;
  }, [type]);

  const statusOptions = useMemo(() => {
    const base = ['Active', 'Inactive'];
    if (status && !base.includes(status)) return [...base, status];
    return base;
  }, [status]);

  const validPreviewCoords = useMemo(() => parseGPS(gps), [gps]);

  const validDsBoxPreviewCoords = useMemo(() => parseGPS(lastDsBoxGps), [lastDsBoxGps]);

  if (!open) return null;

  const handleGpsChange = (val: string) => {
    const parsed = parseGPS(val);
    if (parsed && /(?:https?:|geo:|!3d|@|[°′"])/i.test(val)) {
      setGps(`${parsed[0].toFixed(6)}, ${parsed[1].toFixed(6)}`);
    } else {
      setGps(val);
    }
    onPinPreviewChange(parsed ? { lat: parsed[0], lng: parsed[1] } : null);
  };

  const handleClearGps = () => {
    setGps('');
    onPinPreviewChange(null);
    setMessage('');
  };

  const handleUseCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMessage('Device GPS is not supported in this browser. Paste coordinates or pick on map.');
      return;
    }
    setLocatingGps(true);
    setMessage('Getting your current GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const la = pos.coords.latitude.toFixed(6);
        const ln = pos.coords.longitude.toFixed(6);
        setGps(`${la}, ${ln}`);
        onPinPreviewChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        const acc = Number.isFinite(pos.coords.accuracy)
          ? ` (±${Math.round(pos.coords.accuracy)} m)`
          : '';
        setMessage(`Captured current GPS: ${la}, ${ln}${acc}`);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMessage('Location permission denied. Allow GPS access or use "Pick on map".');
        } else {
          setMessage('Could not get device GPS. Paste a Google Maps link or click "Pick on map".');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleLastDsBoxGpsChange = (val: string) => {
    const parsed = parseGPS(val);
    if (parsed && /(?:https?:|geo:|!3d|@|[°′"])/i.test(val)) {
      setLastDsBoxGps(`${parsed[0].toFixed(6)}, ${parsed[1].toFixed(6)}`);
    } else {
      setLastDsBoxGps(val);
    }
    onDsBoxPinPreviewChange(parsed ? { lat: parsed[0], lng: parsed[1] } : null);
  };

  const handleUseCurrentDsBoxGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMessage('Device GPS is not supported in this browser. Paste coordinates or pick on map.');
      return;
    }
    setLocatingDsBoxGps(true);
    setMessage('Getting your current GPS for Last DS Box...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingDsBoxGps(false);
        const la = pos.coords.latitude.toFixed(6);
        const ln = pos.coords.longitude.toFixed(6);
        setLastDsBoxGps(`${la}, ${ln}`);
        onDsBoxPinPreviewChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        const acc = Number.isFinite(pos.coords.accuracy)
          ? ` (±${Math.round(pos.coords.accuracy)} m)`
          : '';
        setMessage(`Captured Last DS Box GPS: ${la}, ${ln}${acc}`);
      },
      (err) => {
        setLocatingDsBoxGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMessage('Location permission denied. Allow GPS access or use "Pick on map".');
        } else {
          setMessage('Could not get device GPS for Last DS Box. Paste coordinates or pick on map.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setMessage('Enter the customer name.');
      nameRef.current?.focus();
      return;
    }

    const trimmedCid = cid.trim();
    if (trimmedCid) {
      const dup = allRows.find(
        (r) => r.cid === trimmedCid && r.uid !== editingCustomer?.uid
      );
      if (dup) {
        setMessage(`Customer ID ${trimmedCid} is already used by ${dup.name}.`);
        cidRef.current?.focus();
        return;
      }
    }

    const trimmedGps = gps.trim();
    let parsedCoords: [number, number] | null = null;
    if (trimmedGps) {
      parsedCoords = parseGPS(trimmedGps);
      if (!parsedCoords) {
        setMessage('GPS should look like 27.7172, 85.3240 or a Google Maps link.');
        gpsRef.current?.focus();
        return;
      }
    }

    const trimmedDsBoxRaw = lastDsBoxGps.trim();
    const parsedDsBox = trimmedDsBoxRaw ? parseGPS(trimmedDsBoxRaw) : null;
    if (trimmedDsBoxRaw && !parsedDsBox) {
      setMessage('Last DS Box GPS should look like 27.7172, 85.3240 or a Google Maps link.');
      return;
    }
    const normalizedDsBoxGps = parsedDsBox
      ? `${parsedDsBox[0].toFixed(6)}, ${parsedDsBox[1].toFixed(6)}`
      : '';

    const formData: CustomerFormData = {
      cid: trimmedCid,
      name: trimmedName,
      phone: phone.trim(),
      address: address.trim(),
      branch: branch.trim().toUpperCase(),
      area: area.trim(),
      olt: olt.trim(),
      odfName: odfName.trim(),
      odfColorCode: odfColorCode.trim(),
      sw: sw.trim(),
      dsPort: dsPort.trim(),
      lastDsBoxGps: normalizedDsBoxGps,
      ip: ip.trim(),
      vlanId: vlanId.trim(),
      onuSn: onuSn.trim(),
      cat: cat.trim(),
      type: type || 'Unspecified',
      status: status || 'Unknown',
      plan: plan.trim(),
      lat: parsedCoords ? parsedCoords[0] : null,
      lng: parsedCoords ? parsedCoords[1] : null,
    };

    const feedback = onSave(formData, editingCustomer);
    if (!editingCustomer) {
      setCid('');
      setName('');
      setPhone('');
      setAddress('');
      setArea('');
      setOlt('');
      setOdfName('');
      setOdfColorCode('');
      setSw('');
      setDsPort('');
      setLastDsBoxGps('');
      setIp('');
      setVlanId('');
      setOnuSn('');
      setCat('');
      setPlan('');
      setGps('');
      onPinPreviewChange(null);
      onDsBoxPinPreviewChange(null);
      setMessage(
        feedback ||
          `Saved ${trimmedName}${
            parsedCoords ? ' and added to the map.' : '. It has no GPS, so it shows in the list only.'
          }`
      );
    }
  };

  const inputClass =
    'w-full min-w-0 rounded-md border border-[var(--line)] bg-[var(--surface2)] px-2.5 py-2 text-sm text-[var(--fg)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]';

  return (
    <section
      ref={panelRef}
      aria-label={editingCustomer ? 'Edit customer' : 'Add customer'}
      className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4"
    >
      <h2 className="mb-3 text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
        {editingCustomer ? 'Edit customer' : 'Add customer'}
      </h2>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="f-cid" className="text-xs text-[var(--muted)]">
              Customer ID
            </label>
            <input
              ref={cidRef}
              id="f-cid"
              value={cid}
              onChange={(e) => setCid(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-name" className="text-xs text-[var(--muted)]">
              Customer name *
            </label>
            <input
              ref={nameRef}
              id="f-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-phone" className="text-xs text-[var(--muted)]">
              Phone
            </label>
            <input
              id="f-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-branch" className="text-xs text-[var(--muted)]">
              Branch
            </label>
            <input
              id="f-branch"
              list="f-branch-list"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="f-branch-list">
              {branchOptions.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-cat" className="text-xs text-[var(--muted)]">
              Category
            </label>
            <select
              id="f-cat"
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className={inputClass}
            >
              <option value="">Select category</option>
              {DEFAULT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-address" className="text-xs text-[var(--muted)]">
              Address / ward
            </label>
            <input
              id="f-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-area" className="text-xs text-[var(--muted)]">
              Area (optional)
            </label>
            <input
              id="f-area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-olt" className="text-xs text-[var(--muted)]">
              OLT
            </label>
            <input
              id="f-olt"
              list="f-olt-list"
              value={olt}
              onChange={(e) => setOlt(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="f-olt-list">
              {oltOptions.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-odf-name" className="text-xs text-[var(--muted)]">
              ODF Name
            </label>
            <input
              id="f-odf-name"
              list="f-odf-name-list"
              value={odfName}
              onChange={(e) => setOdfName(e.target.value)}
              placeholder="e.g. ODF-01 or Main-ODF"
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="f-odf-name-list">
              {odfNameOptions.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-odf-color-code" className="text-xs text-[var(--muted)]">
              ODF Color Code No.
            </label>
            <input
              id="f-odf-color-code"
              list="f-odf-color-code-list"
              value={odfColorCode}
              onChange={(e) => setOdfColorCode(e.target.value)}
              placeholder="e.g. 1 - Blue Tip - Blue or 13 - Orange Tip - Blue"
              autoComplete="off"
              className={`${inputClass} font-mono-num`}
            />
            <datalist id="f-odf-color-code-list">
              {odfColorCodeOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-sw" className="text-xs text-[var(--muted)]">
              Switch
            </label>
            <input
              id="f-sw"
              list="f-sw-list"
              value={sw}
              onChange={(e) => setSw(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
            <datalist id="f-sw-list">
              {swOptions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-ds-port" className="text-xs text-[var(--muted)]">
              DS Port
            </label>
            <input
              id="f-ds-port"
              list="f-ds-port-list"
              value={dsPort}
              onChange={(e) => setDsPort(e.target.value)}
              placeholder="e.g. 0/1/4 or Port-12"
              autoComplete="off"
              className={`${inputClass} font-mono-num`}
            />
            <datalist id="f-ds-port-list">
              {dsPortOptions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-ip" className="text-xs text-[var(--muted)]">
              IP Address
            </label>
            <input
              id="f-ip"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="e.g. 192.168.10.25"
              autoComplete="off"
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-vlan-id" className="text-xs text-[var(--muted)]">
              VLAN ID
            </label>
            <input
              id="f-vlan-id"
              list="f-vlan-id-list"
              value={vlanId}
              onChange={(e) => setVlanId(e.target.value)}
              placeholder="e.g. 105 or 1050"
              autoComplete="off"
              className={`${inputClass} font-mono-num`}
            />
            <datalist id="f-vlan-id-list">
              {vlanIdOptions.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-onu-sn" className="text-xs text-[var(--muted)]">
              ONU SN
            </label>
            <input
              id="f-onu-sn"
              value={onuSn}
              onChange={(e) => setOnuSn(e.target.value)}
              placeholder="e.g. ZTEG12345678"
              autoComplete="off"
              className={`${inputClass} font-mono-num`}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-type" className="text-xs text-[var(--muted)]">
              Service type
            </label>
            <select
              id="f-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={inputClass}
            >
              {editingCustomer && type === '' && <option value="">Not set</option>}
              {typeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-status" className="text-xs text-[var(--muted)]">
              Status
            </label>
            <select
              id="f-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={inputClass}
            >
              {editingCustomer && status === '' && <option value="">Not set</option>}
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="f-plan" className="text-xs text-[var(--muted)]">
              Plan / speed
            </label>
            <input
              id="f-plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              placeholder="e.g. 100 Mbps"
              autoComplete="off"
              className={inputClass}
            />
          </div>

          <div className="col-span-full flex flex-col gap-2 rounded-md border border-[var(--line)] bg-[var(--surface2)]/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="f-gps" className="text-xs font-medium text-[var(--fg)]">
                Customer GPS location
              </label>
              {validPreviewCoords && (
                <a
                  href={`https://www.google.com/maps?q=${validPreviewCoords[0]},${validPreviewCoords[1]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Verify on Google Maps
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-stretch gap-2">
              <input
                ref={gpsRef}
                id="f-gps"
                value={gps}
                onChange={(e) => handleGpsChange(e.target.value)}
                placeholder="27.7172, 85.3240 or paste Google Maps link"
                autoComplete="off"
                className={`${inputClass} font-mono-num min-w-[220px] flex-1 bg-[var(--surface)]`}
              />
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={locatingGps}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)] disabled:opacity-60"
              >
                <LocateFixed className="h-4 w-4 text-[var(--accent)]" />
                {locatingGps ? 'Locating...' : 'Use my GPS'}
              </button>
              <button
                type="button"
                onClick={() => onTogglePick('customer')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  pickTarget === 'customer'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
                }`}
              >
                <MapPin className="h-4 w-4" />
                {pickTarget === 'customer' ? 'Click on map below...' : 'Pick on map'}
              </button>
              {gps && (
                <button
                  type="button"
                  onClick={handleClearGps}
                  aria-label="Clear GPS coordinates"
                  title="Clear GPS"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-xs font-medium text-[var(--muted)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)] hover:text-[var(--fg)]"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            <p className="text-xs text-[var(--muted)]">
              Type coordinates (e.g. 27.7172, 85.3240), paste a Google Maps link, capture with
              &quot;Use my GPS&quot;, or press &quot;Pick on map&quot;.
            </p>
          </div>

          <div className="col-span-full flex flex-col gap-2 rounded-md border border-[var(--line)] bg-[var(--surface2)]/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="f-last-ds-box-gps" className="text-xs font-medium text-[var(--fg)]">
                Last DS Box GPS
              </label>
              {validDsBoxPreviewCoords && (
                <a
                  href={`https://www.google.com/maps?q=${validDsBoxPreviewCoords[0]},${validDsBoxPreviewCoords[1]}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Verify DS Box on Google Maps
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-stretch gap-2">
              <input
                id="f-last-ds-box-gps"
                value={lastDsBoxGps}
                onChange={(e) => handleLastDsBoxGpsChange(e.target.value)}
                placeholder="27.7172, 85.3240 or paste Google Maps link"
                autoComplete="off"
                className={`${inputClass} font-mono-num min-w-[220px] flex-1 bg-[var(--surface)]`}
              />
              <button
                type="button"
                onClick={handleUseCurrentDsBoxGps}
                disabled={locatingDsBoxGps}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)] disabled:opacity-60"
              >
                <LocateFixed className="h-4 w-4 text-[var(--accent)]" />
                {locatingDsBoxGps ? 'Locating...' : 'Use my GPS'}
              </button>
              <button
                type="button"
                onClick={() => onTogglePick('dsBox')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  pickTarget === 'dsBox'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
                }`}
              >
                <MapPin className="h-4 w-4" />
                {pickTarget === 'dsBox' ? 'Click on map below...' : 'Pick on map'}
              </button>
              {lastDsBoxGps && (
                <button
                  type="button"
                  onClick={() => {
                    setLastDsBoxGps('');
                    onDsBoxPinPreviewChange(null);
                  }}
                  aria-label="Clear Last DS Box GPS"
                  title="Clear Last DS Box GPS"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-xs font-medium text-[var(--muted)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)] hover:text-[var(--fg)]"
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--muted)]">
              Coordinates of the last distribution / splitter box feeding this customer.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            className="cursor-pointer rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
          >
            {editingCustomer ? 'Update customer' : 'Save customer'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
          >
            Close
          </button>
          {message && (
            <span role="status" className="text-xs text-[var(--muted)]">
              {message}
            </span>
          )}
        </div>
      </form>
    </section>
  );
};
