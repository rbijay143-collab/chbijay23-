import * as XLSX from 'xlsx';
import {
  ColumnMapping,
  CustomerFormData,
  CustomerRow,
  DETECT_ORDER,
  FieldKey,
  RawRecord,
  RULES,
  StoredCustomer,
} from '../types/customer';

export function txt(v: unknown): string {
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  }
  return v == null ? '' : String(v).trim();
}

export function pairCoords(aRaw: unknown, bRaw: unknown): [number, number] | null {
  let a = typeof aRaw === 'number' ? aRaw : parseFloat(String(aRaw ?? ''));
  let b = typeof bRaw === 'number' ? bRaw : parseFloat(String(bRaw ?? ''));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (Math.abs(a) > 90 || (a > 60 && b < 40)) {
    const tmp = a;
    a = b;
    b = tmp;
  }
  if (Math.abs(a) > 90 || Math.abs(b) > 180 || (a === 0 && b === 0)) return null;
  return [a, b];
}

function parseDmsPart(deg: string, min: string, sec: string, dir: string): number | null {
  const d = parseFloat(deg);
  const m = parseFloat(min);
  const s = parseFloat(sec);
  if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
  let val = Math.abs(d) + m / 60 + s / 3600;
  if (/[SW]/i.test(dir) || d < 0) val = -val;
  return val;
}

export function parseGPS(v: unknown): [number, number] | null {
  const raw = txt(v);
  if (!raw) return null;

  // 1. Google Maps !3dLAT!4dLNG format
  const pbMatch = raw.match(/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/);
  if (pbMatch) {
    const parsed = pairCoords(pbMatch[1], pbMatch[2]);
    if (parsed) return parsed;
  }

  // 2. Google Maps @LAT,LNG or query parameter ?q=LAT,LNG / ll= / center= / query= / geo:
  const urlMatch = raw.match(
    /(?:@|[?&](?:q|query|ll|center|destination)=|geo:)(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/i
  );
  if (urlMatch) {
    const parsed = pairCoords(urlMatch[1], urlMatch[2]);
    if (parsed) return parsed;
  }

  // 3. DMS coordinates (e.g. 27°43'02.0"N 85°19'26.4"E)
  const dmsRegex = /(\d{1,3})\s*[°]\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]?\s*([NSEW])/gi;
  const dmsMatches = Array.from(raw.matchAll(dmsRegex));
  if (dmsMatches.length >= 2) {
    const first = parseDmsPart(dmsMatches[0][1], dmsMatches[0][2], dmsMatches[0][3], dmsMatches[0][4]);
    const second = parseDmsPart(dmsMatches[1][1], dmsMatches[1][2], dmsMatches[1][3], dmsMatches[1][4]);
    if (first != null && second != null) {
      const firstIsLng = /[EW]/i.test(dmsMatches[0][4]);
      const lat = firstIsLng ? second : first;
      const lng = firstIsLng ? first : second;
      const parsed = pairCoords(lat, lng);
      if (parsed) return parsed;
    }
  }

  // 4. Plain "lat, lng" / "lat lng" / "lat; lng" / "lat / lng"
  const m = raw.match(/(-?\d{1,3}(?:\.\d+)?)\s*[,;\s/]\s*(-?\d{1,3}(?:\.\d+)?)/);
  return m ? pairCoords(m[1], m[2]) : null;
}

export function normType(v: unknown): string {
  const s = txt(v);
  const l = s.toLowerCase();
  if (!s) return 'Unspecified';
  if (/ftt/.test(l)) return 'FTTH';
  if (/fib(er|re)/.test(l)) return 'Fiber';
  return s;
}

export function normStatus(v: unknown): string {
  const s = txt(v);
  const l = s.toLowerCase();
  if (!s) return 'Unknown';
  if (/inactive|disconnect|suspend|expire|terminat|close|\boff\b|dead|^no$|^n$|^0$|false|churn/.test(l)) {
    return 'Inactive';
  }
  if (/active|live|connect|^y(es)?$|^1$|true|^on$/.test(l)) {
    return 'Active';
  }
  return s;
}

export function detectColumns(headers: string[]): ColumnMapping {
  const used = new Set<string>();
  const map: ColumnMapping = {};
  for (const k of DETECT_ORDER) {
    map[k] = '';
    for (const re of RULES[k]) {
      const match = headers.find((h) => !used.has(h) && re.test(h));
      if (match) {
        map[k] = match;
        used.add(match);
        break;
      }
    }
  }
  if (map.lat && map.lng) {
    map.gps = '';
  }
  return map;
}

export function getMappedValue(rec: RawRecord, map: ColumnMapping, key: FieldKey): unknown {
  if (key === 'type' && map.type === '__sheet') return rec.__sheet ?? '';
  const col = map[key];
  return col ? rec[col] : '';
}

export function buildRows(
  previewRecords: RawRecord[],
  map: ColumnMapping,
  manualCustomers: StoredCustomer[],
  importedCustomers: StoredCustomer[],
  isPreview: boolean
): CustomerRow[] {
  const rows: CustomerRow[] = previewRecords.map((rec, idx) => {
    let g: [number, number] | null = null;
    if (map.lat && map.lng) {
      g = pairCoords(getMappedValue(rec, map, 'lat'), getMappedValue(rec, map, 'lng'));
    }
    if (!g && map.gps) {
      g = parseGPS(getMappedValue(rec, map, 'gps'));
    }
    return {
      uid: `preview:${idx}`,
      source: 'preview',
      sourceIndex: idx,
      raw: rec,
      cid: txt(getMappedValue(rec, map, 'cid')),
      olt: txt(getMappedValue(rec, map, 'olt')),
      odfName: txt(getMappedValue(rec, map, 'odfName')),
      odfColorCode: txt(getMappedValue(rec, map, 'odfColorCode')),
      sw: txt(getMappedValue(rec, map, 'sw')),
      dsPort: txt(getMappedValue(rec, map, 'dsPort')),
      lastDsBoxGps: txt(getMappedValue(rec, map, 'lastDsBoxGps')),
      ip: txt(getMappedValue(rec, map, 'ip')),
      vlanId: txt(getMappedValue(rec, map, 'vlanId')),
      onuSn: txt(getMappedValue(rec, map, 'onuSn')),
      cat: txt(getMappedValue(rec, map, 'cat')),
      name: txt(getMappedValue(rec, map, 'name')) || '(no name)',
      phone: txt(getMappedValue(rec, map, 'phone')),
      address: txt(getMappedValue(rec, map, 'address')),
      branch: txt(getMappedValue(rec, map, 'branch')) || 'Unspecified',
      area: txt(getMappedValue(rec, map, 'area')) || 'Unspecified',
      type: normType(getMappedValue(rec, map, 'type')),
      status: normStatus(getMappedValue(rec, map, 'status')),
      plan: txt(getMappedValue(rec, map, 'plan')),
      lat: g ? g[0] : null,
      lng: g ? g[1] : null,
      migratedFrom: txt(rec['Migrated From']) || undefined,
      migratedAt: txt(rec['Migrated Date']) || undefined,
    };
  });

  const appendStored = (m: StoredCustomer, source: 'manual' | 'imported', idx: number) => {
    const has = m.lat != null && m.lng != null;
    const raw: RawRecord = {
      'Customer ID': m.cid,
      OLT: m.olt,
      'ODF Name': m.odfName || '',
      'ODF Color Code': m.odfColorCode || '',
      Switch: m.sw,
      'DS Port': m.dsPort || '',
      'Last DS Box GPS': m.lastDsBoxGps || '',
      'IP Address': m.ip || '',
      'VLAN ID': m.vlanId || '',
      'ONU SN': m.onuSn || '',
      Category: m.cat,
      'Customer Name': m.name,
      Phone: m.phone,
      Address: m.address,
      Branch: m.branch,
      Area: m.area,
      'Connection Type': m.type,
      Status: m.status,
      Plan: m.plan,
      'GPS Location': has ? `${m.lat!.toFixed(6)}, ${m.lng!.toFixed(6)}` : '',
    };
    if (source === 'manual' && m.createdAt) {
      raw['Added manually'] = m.createdAt.slice(0, 10);
    }
    if (m.migratedFrom) raw['Migrated From'] = m.migratedFrom;
    if (m.migratedAt) raw['Migrated Date'] = m.migratedAt;
    if (m.extra) {
      for (const [k, v] of Object.entries(m.extra)) {
        if (!(k in raw)) raw[k] = v;
      }
    }
    rows.push({
      uid: `${source}:${m.id}`,
      source,
      sourceIndex: idx,
      docId: m.id,
      raw,
      cid: m.cid || '',
      olt: m.olt || '',
      odfName: m.odfName || '',
      odfColorCode: m.odfColorCode || '',
      sw: m.sw || '',
      dsPort: m.dsPort || '',
      lastDsBoxGps: m.lastDsBoxGps || '',
      ip: m.ip || '',
      vlanId: m.vlanId || '',
      onuSn: m.onuSn || '',
      cat: m.cat || '',
      name: m.name || '(no name)',
      phone: m.phone || '',
      address: m.address || '',
      branch: m.branch || 'Unspecified',
      area: m.area || 'Unspecified',
      type: m.type || 'Unspecified',
      status: m.status || 'Unknown',
      plan: m.plan || '',
      lat: has ? m.lat : null,
      lng: has ? m.lng : null,
      migratedFrom: m.migratedFrom,
      migratedAt: m.migratedAt,
    });
  };

  manualCustomers.forEach((m, i) => appendStored(m, 'manual', i));
  if (!isPreview) {
    importedCustomers.forEach((m, i) => appendStored(m, 'imported', i));
  }

  return rows;
}

export function previewRowsToStored(rows: CustomerRow[], map: ColumnMapping): StoredCustomer[] {
  const mapped = new Set<string>();
  for (const val of Object.values(map)) {
    if (val && val !== '__sheet') mapped.add(val);
  }
  const un = (v: string, bad: string) => (v === bad ? '' : v);

  return rows
    .filter((r) => r.source === 'preview')
    .map((r, i) => {
      const extra: Record<string, string> = {};
      for (const k of Object.keys(r.raw)) {
        if (
          k === '__sheet' ||
          k === 'Migrated From' ||
          k === 'Migrated Date' ||
          mapped.has(k)
        ) {
          continue;
        }
        const v = txt(r.raw[k]);
        if (v !== '') extra[k] = v;
      }
      if (r.raw.__sheet && map.type !== '__sheet') {
        extra['Sheet'] = r.raw.__sheet;
      }
      return {
        id: `imp-${Date.now()}-${i}`,
        cid: r.cid,
        name: un(r.name, '(no name)'),
        phone: r.phone,
        address: r.address,
        branch: un(r.branch, 'Unspecified'),
        area: un(r.area, 'Unspecified'),
        type: un(r.type, 'Unspecified'),
        status: un(r.status, 'Unknown'),
        olt: r.olt,
        odfName: r.odfName,
        odfColorCode: r.odfColorCode,
        sw: r.sw,
        dsPort: r.dsPort,
        lastDsBoxGps: r.lastDsBoxGps,
        ip: r.ip,
        vlanId: r.vlanId,
        onuSn: r.onuSn,
        cat: r.cat,
        plan: r.plan,
        lat: r.lat,
        lng: r.lng,
        migratedFrom: r.migratedFrom,
        migratedAt: r.migratedAt,
        extra,
      };
    });
}

export function applyEditToRawRecord(
  rec: RawRecord,
  map: ColumnMapping,
  headers: string[],
  d: CustomerFormData
): { nextRec: RawRecord; nextMap: ColumnMapping; nextHeaders: string[] } {
  const nextRec: RawRecord = { ...rec };
  const nextMap: ColumnMapping = { ...map };
  const nextHeaders = [...headers];

  const setCol = (key: FieldKey, label: string, value: string) => {
    let col = nextMap[key] || '';
    if (key === 'type' && col === '__sheet') col = '';
    if (!col) {
      if (value === '') return;
      col = label;
      nextMap[key] = col;
      if (!nextHeaders.includes(col)) nextHeaders.push(col);
    }
    nextRec[col] = value;
  };

  setCol('cid', 'Customer ID', d.cid);
  setCol('name', 'Customer Name', d.name);
  setCol('phone', 'Phone', d.phone);
  setCol('address', 'Address', d.address);
  setCol('branch', 'Branch', d.branch);
  setCol('area', 'Area', d.area);
  setCol('olt', 'OLT', d.olt);
  setCol('odfName', 'ODF Name', d.odfName);
  setCol('odfColorCode', 'ODF Color Code', d.odfColorCode);
  setCol('sw', 'Switch', d.sw);
  setCol('dsPort', 'DS Port', d.dsPort);
  setCol('lastDsBoxGps', 'Last DS Box GPS', d.lastDsBoxGps);
  setCol('ip', 'IP Address', d.ip);
  setCol('vlanId', 'VLAN ID', d.vlanId);
  setCol('onuSn', 'ONU SN', d.onuSn);
  setCol('cat', 'Category', d.cat);
  setCol('type', 'Connection Type', d.type);
  setCol('status', 'Status', d.status);
  setCol('plan', 'Plan', d.plan);

  const twoCols = Boolean(nextMap.lat && nextMap.lng);
  if (d.lat != null && d.lng != null) {
    if (twoCols && nextMap.lat && nextMap.lng) {
      nextRec[nextMap.lat] = d.lat;
      nextRec[nextMap.lng] = d.lng;
    } else {
      setCol('gps', 'GPS Location', `${d.lat.toFixed(6)}, ${d.lng.toFixed(6)}`);
    }
  } else if (twoCols && nextMap.lat && nextMap.lng) {
    nextRec[nextMap.lat] = '';
    nextRec[nextMap.lng] = '';
  } else if (nextMap.gps) {
    nextRec[nextMap.gps] = '';
  }

  return { nextRec, nextMap, nextHeaders };
}

export function extractHeaders(records: RawRecord[]): string[] {
  const seen = new Set<string>();
  const headers: string[] = [];
  for (const r of records) {
    for (const h of Object.keys(r)) {
      if (h !== '__sheet' && !seen.has(h)) {
        seen.add(h);
        headers.push(h);
      }
    }
  }
  return headers;
}

export function sheetRecordsFromWorkbook(wb: XLSX.WorkBook, sheetName: string): RawRecord[] {
  const ws = wb.Sheets[sheetName];
  if (!ws) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
  return rows.map((r) => ({ ...r, __sheet: sheetName }));
}

export async function readWorkbookFromFile(file: File): Promise<XLSX.WorkBook> {
  const buffer = await file.arrayBuffer();
  return XLSX.read(new Uint8Array(buffer), { type: 'array', cellDates: true });
}

const CORE_RAW_KEYS = new Set([
  '__sheet',
  'Customer ID',
  'Customer Name',
  'Phone',
  'Address',
  'Branch',
  'Area',
  'Category',
  'OLT',
  'ODF Name',
  'ODF Color Code',
  'Switch',
  'DS Port',
  'Last DS Box GPS',
  'IP Address',
  'VLAN ID',
  'ONU SN',
  'Connection Type',
  'Status',
  'Plan',
  'GPS Location',
  'Added manually',
]);

export function exportRowsToAoa(view: CustomerRow[], map: ColumnMapping): (string | number)[][] {
  const hdr = [
    'Customer ID',
    'Name',
    'Phone',
    'Address',
    'Branch',
    'Area',
    'Category',
    'OLT',
    'ODF Name',
    'ODF Color Code',
    'Switch',
    'DS Port',
    'Last DS Box GPS',
    'IP Address',
    'VLAN ID',
    'ONU SN',
    'Service type',
    'Status',
    'Plan',
    'Latitude',
    'Longitude',
  ];
  const skip = new Set<string>(CORE_RAW_KEYS);
  for (const col of Object.values(map)) {
    if (col) skip.add(col);
  }
  const extra: string[] = [];
  for (const r of view) {
    for (const k of Object.keys(r.raw)) {
      if (!skip.has(k) && !extra.includes(k)) extra.push(k);
    }
  }

  const un = (v: string, bad: string) => (v === bad ? '' : v);
  const rows = view.map((r) => {
    const base: (string | number)[] = [
      r.cid,
      un(r.name, '(no name)'),
      r.phone,
      r.address,
      un(r.branch, 'Unspecified'),
      un(r.area, 'Unspecified'),
      r.cat,
      r.olt,
      r.odfName,
      r.odfColorCode,
      r.sw,
      r.dsPort,
      r.lastDsBoxGps,
      r.ip,
      r.vlanId,
      r.onuSn,
      un(r.type, 'Unspecified'),
      un(r.status, 'Unknown'),
      r.plan,
      r.lat == null ? '' : r.lat,
      r.lng == null ? '' : r.lng,
    ];
    return base.concat(extra.map((k) => txt(r.raw[k])));
  });

  return [hdr.concat(extra) as (string | number)[], ...rows];
}

export function aoaToCsv(aoa: (string | number)[][]): string {
  return (
    '\ufeff' +
    aoa
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell == null ? '' : cell);
            return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      )
      .join('\r\n')
  );
}

export function downloadBlob(filename: string, data: BlobPart, mimeType?: string): void {
  const blob = new Blob([data], mimeType ? { type: mimeType } : undefined);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1000);
}

export function generateSampleRecords(): RawRecord[] {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const br: Array<[string, number, number, number]> = [
    ['BHAIRAHAWA', 27.505, 83.45, 10],
    ['BUTWAL', 27.7, 83.448, 12],
    ['PALPA', 27.868, 83.546, 4],
    ['FARSTIKAR', 27.62, 83.62, 2],
    ['MANIGRAM', 27.63, 83.52, 3],
    ['SANDIKHARKA', 27.9, 83.15, 2],
    ['KHAIRENI', 27.925, 84.19, 3],
    ['BARDAGHAT', 27.55, 83.93, 4],
    ['REGION6-NBU2', 27.6, 83.55, 2],
    ['KAWASOTI', 27.65, 84.12, 4],
    ['CHITWAN', 27.68, 84.43, 9],
    ['TANDI', 27.6, 84.35, 3],
    ['PARSA', 27.3, 84.8, 3],
    ['TAMGHAS', 28.08, 83.25, 2],
    ['REGION6-NBU3', 27.5, 83.6, 2],
    ['REGION6-NBU1', 27.7, 83.4, 2],
    ['MANAHARI', 27.55, 84.78, 2],
    ['CHANDRAUTA', 27.6, 82.95, 2],
    ['HETAUDA', 27.43, 85.03, 7],
    ['KAPILVASTU', 27.55, 83.05, 4],
    ['MURGIYA', 27.57, 83.2, 2],
  ];
  const tot = br.reduce((s, x) => s + x[3], 0);
  const first = [
    'Ram',
    'Sita',
    'Hari',
    'Gita',
    'Bikash',
    'Sunita',
    'Anil',
    'Mina',
    'Prakash',
    'Sarita',
    'Dipak',
    'Kabita',
    'Rajesh',
    'Anju',
    'Suresh',
    'Nirmala',
    'Sanjay',
    'Puja',
  ];
  const last = [
    'Sharma',
    'Shrestha',
    'Thapa',
    'Gurung',
    'Adhikari',
    'Maharjan',
    'Karki',
    'Tamang',
    'Rai',
    'Basnet',
    'Khadka',
    'Poudel',
  ];
  const plans = ['20 Mbps', '50 Mbps', '100 Mbps', '200 Mbps'];
  const cats = ['Internet', 'Internet', 'Data', 'Data Internet'];
  const out: RawRecord[] = [];

  for (let i = 0; i < 140; i++) {
    let t = rnd() * tot;
    let c = br[0];
    for (let j = 0; j < br.length; j++) {
      t -= br[j][3];
      if (t <= 0) {
        c = br[j];
        break;
      }
    }
    const lat = c[1] + (rnd() - 0.5) * 0.05;
    const lng = c[2] + (rnd() - 0.5) * 0.055;
    const ftth = rnd() < 0.55;
    out.push({
      'Customer ID': `CUST-${String(1001 + i)}`,
      'Customer Name': `${first[Math.floor(rnd() * first.length)]} ${last[Math.floor(rnd() * last.length)]}`,
      Phone: `98${String(Math.floor(10000000 + rnd() * 89999999))}`,
      Address: `Ward-${1 + Math.floor(rnd() * 12)}`,
      'Customer Touch Branch': c[0],
      Category: cats[Math.floor(rnd() * cats.length)],
      OLT: `${c[0]}-OLT${1 + Math.floor(rnd() * 2)}`,
      Switch: `SW-${c[0].slice(0, 3)}-${1 + Math.floor(rnd() * 4)}`,
      'Connection Type': ftth ? 'FTTH' : 'Fiber',
      Status: rnd() < 0.8 ? 'Active' : 'Inactive',
      Plan: plans[Math.floor(rnd() * plans.length)],
      'GPS Location': rnd() < 0.05 ? '' : `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
      'ONU Serial': ftth ? `ZTEG${Math.floor(10000000 + rnd() * 89999999)}` : '',
      'Splitter / Box': ftth
        ? `SP-${1 + Math.floor(rnd() * 40)}/${1 + Math.floor(rnd() * 8)}`
        : `JB-${1 + Math.floor(rnd() * 30)}`,
      Installed: `2025-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(
        1 + Math.floor(rnd() * 28)
      ).padStart(2, '0')}`,
    });
  }
  return out;
}
