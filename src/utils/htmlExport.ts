import { ColumnMapping, CustomerRow } from '../types/customer';
import { exportRowsToAoa, parseGPS } from './customerParsing';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

interface ExportPoint {
  name: string;
  cid: string;
  branch: string;
  type: string;
  status: string;
  lat: number | null;
  lng: number | null;
  dsLat: number | null;
  dsLng: number | null;
  sw: string;
  odfName: string;
  odfColorCode: string;
}

export function exportRowsToHtml(
  rows: CustomerRow[],
  mapping: ColumnMapping,
  title = 'Fiber Customer Map'
): string {
  const aoa = exportRowsToAoa(rows, mapping);
  const headers = (aoa[0] ?? []).map((h) => String(h));
  const bodyRows = aoa.slice(1).map((r) => r.map((c) => (c == null ? '' : String(c))));

  const totalCount = rows.length;
  const activeCount = rows.filter((r) => r.status === 'Active').length;
  const inactiveCount = rows.filter((r) => r.status === 'Inactive').length;
  const ftthCount = rows.filter((r) => r.type === 'FTTH').length;
  const fiberCount = rows.filter((r) => r.type === 'Fiber').length;
  const mappedCount = rows.filter((r) => r.lat != null && r.lng != null).length;
  const dsBoxSet = new Set<string>();
  const points: ExportPoint[] = [];

  for (const r of rows) {
    const ds = r.lastDsBoxGps ? parseGPS(r.lastDsBoxGps) : null;
    if (ds) {
      dsBoxSet.add(`${ds[0].toFixed(6)},${ds[1].toFixed(6)}`);
    }
    if ((r.lat != null && r.lng != null) || ds) {
      points.push({
        name: r.name,
        cid: r.cid,
        branch: r.branch,
        type: r.type,
        status: r.status,
        lat: r.lat,
        lng: r.lng,
        dsLat: ds ? ds[0] : null,
        dsLng: ds ? ds[1] : null,
        sw: r.sw,
        odfName: r.odfName,
        odfColorCode: r.odfColorCode,
      });
    }
  }

  const branches = Array.from(
    new Set(rows.map((r) => r.branch).filter((b) => b && b !== 'Unspecified'))
  ).sort();
  const statuses = Array.from(
    new Set(rows.map((r) => r.status).filter((s) => s && s !== 'Unknown'))
  ).sort();
  const types = Array.from(
    new Set(rows.map((r) => r.type).filter((t) => t && t !== 'Unspecified'))
  ).sort();

  const generatedAt = new Date().toLocaleString();
  const latIdx = headers.indexOf('Latitude');
  const lngIdx = headers.indexOf('Longitude');
  const dsGpsIdx = headers.indexOf('Last DS Box GPS');
  const branchIdx = headers.indexOf('Branch');
  const statusIdx = headers.indexOf('Status');
  const typeIdx = headers.indexOf('Service type');

  const theadHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const tbodyHtml = bodyRows
    .map((cells) => {
      const branchVal = branchIdx >= 0 ? cells[branchIdx] : '';
      const statusVal = statusIdx >= 0 ? cells[statusIdx] : '';
      const typeVal = typeIdx >= 0 ? cells[typeIdx] : '';
      const latVal = latIdx >= 0 ? cells[latIdx] : '';
      const lngVal = lngIdx >= 0 ? cells[lngIdx] : '';

      const tds = cells
        .map((cell, idx) => {
          if (idx === statusIdx && cell) {
            const cls =
              cell === 'Active' ? 'status-active' : cell === 'Inactive' ? 'status-inactive' : '';
            return `<td><span class="status-dot ${cls}"></span>${escapeHtml(cell)}</td>`;
          }
          if (idx === latIdx && latVal && lngVal) {
            const latNum = parseFloat(latVal);
            const lngNum = parseFloat(lngVal);
            if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
              const url = `https://www.google.com/maps?q=${encodeURIComponent(`${latNum},${lngNum}`)}`;
              return `<td class="mono"><a href="${url}" target="_blank" rel="noopener noreferrer">${escapeHtml(cell)}</a></td>`;
            }
          }
          if (idx === dsGpsIdx && cell) {
            const ds = parseGPS(cell);
            if (ds) {
              const url = `https://www.google.com/maps?q=${encodeURIComponent(`${ds[0]},${ds[1]}`)}`;
              return `<td class="mono"><a href="${url}" target="_blank" rel="noopener noreferrer">${escapeHtml(cell)}</a></td>`;
            }
          }
          return `<td>${escapeHtml(cell)}</td>`;
        })
        .join('');

      return `<tr data-branch="${escapeHtml(branchVal)}" data-status="${escapeHtml(statusVal)}" data-type="${escapeHtml(typeVal)}">${tds}</tr>`;
    })
    .join('\n');

  const branchOptionsHtml = branches
    .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`)
    .join('');
  const statusOptionsHtml = statuses
    .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
    .join('');
  const typeOptionsHtml = types
    .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
    .join('');

  const payloadJson = safeJsonForScript(points);
  const tableDataJson = safeJsonForScript({ headers, rows: bodyRows });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — HTML Report</title>
  <style>
    :root {
      --bg: #f3f6f6;
      --surface: #ffffff;
      --surface2: #ecf1f1;
      --fg: #122020;
      --muted: #586b69;
      --line: #d6e0df;
      --accent: #0b7a8a;
      --accent-ink: #ffffff;
      --gps-customer: #16a34a;
      --gps-ds: #2563eb;
      --gps-line: #f97316;
      --ok: #168a4b;
      --bad: #c9342c;
    }
    .dark {
      --bg: #0c1414;
      --surface: #13201f;
      --surface2: #0f1918;
      --fg: #e5eeed;
      --muted: #93a9a6;
      --line: #243634;
      --accent: #38c2d4;
      --accent-ink: #051e20;
      --gps-customer: #22c55e;
      --gps-ds: #3b82f6;
      --gps-line: #fb923c;
      --ok: #4cc882;
      --bad: #ef7770;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--fg);
      font-size: 14px;
      line-height: 1.45;
    }
    .wrap {
      width: 100%;
      padding: 16px 20px 32px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    button {
      cursor: pointer;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--fg);
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 12px;
      font-weight: 600;
    }
    button:hover { background: var(--surface2); }
    button.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
      gap: 10px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 12px 14px;
    }
    .kpi-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
      font-weight: 600;
    }
    .kpi-val {
      margin-top: 4px;
      font-size: 22px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .toolbar input, .toolbar select {
      border: 1px solid var(--line);
      background: var(--surface2);
      color: var(--fg);
      border-radius: 6px;
      padding: 7px 10px;
      font-size: 13px;
    }
    .toolbar input { flex: 1; min-width: 220px; }
    .map-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      font-weight: 600;
      margin: 0 0 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .map-box {
      position: relative;
      width: 100%;
      height: 360px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: var(--surface2);
      overflow: hidden;
    }
    .map-box canvas { display: block; width: 100%; height: 100%; }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--muted);
    }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .dot-c { width: 10px; height: 10px; border-radius: 999px; background: var(--gps-customer); display: inline-block; }
    .sq-d { width: 10px; height: 10px; background: var(--gps-ds); display: inline-block; }
    .ln-o { width: 16px; height: 2px; background: var(--gps-line); display: inline-block; }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: 6px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 12.5px;
      min-width: 820px;
    }
    th, td {
      padding: 8px 10px;
      border-bottom: 1px solid var(--line);
      white-space: nowrap;
    }
    th {
      background: var(--surface2);
      color: var(--muted);
      font-weight: 600;
      font-size: 11.5px;
      position: sticky;
      top: 0;
    }
    tr:last-child td { border-bottom: 0; }
    tbody tr:hover { background: var(--surface2); }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .status-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--muted);
      margin-right: 6px;
    }
    .status-active { background: var(--ok); }
    .status-inactive { background: var(--bad); }
    .hidden { display: none !important; }
    @media print {
      .no-print { display: none !important; }
      body { background: #ffffff; color: #111827; }
      .card { border: 1px solid #cbd5e1; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p class="subtitle">HTML Export · Generated ${escapeHtml(generatedAt)} · <span id="visible-count">${totalCount.toLocaleString()}</span> of ${totalCount.toLocaleString()} customers</p>
      </div>
      <div class="actions no-print">
        <button type="button" id="btn-dl-csv">Download CSV</button>
        <button type="button" id="btn-dl-json">Download JSON</button>
        <button type="button" id="btn-theme">Dark mode</button>
        <button type="button" class="primary" onclick="window.print()">Print / Save PDF</button>
      </div>
    </header>

    <section class="kpis">
      <div class="card"><div class="kpi-label">Total Customers</div><div class="kpi-val">${totalCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">Active</div><div class="kpi-val" style="color:var(--ok)">${activeCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">Inactive</div><div class="kpi-val" style="color:var(--bad)">${inactiveCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">FTTH</div><div class="kpi-val">${ftthCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">Fiber</div><div class="kpi-val">${fiberCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">Mapped GPS</div><div class="kpi-val">${mappedCount.toLocaleString()}</div></div>
      <div class="card"><div class="kpi-label">DS Boxes</div><div class="kpi-val" style="color:var(--gps-ds)">${dsBoxSet.size.toLocaleString()}</div></div>
    </section>

    <section class="card">
      <div class="map-title">
        <span>GPS Plot (Offline Nepal Preview)</span>
        <span style="font-weight:400;text-transform:none">Click GPS links in the table below to open exact location in Google Maps</span>
      </div>
      <div class="map-box" id="map-box">
        <canvas id="gps-canvas"></canvas>
      </div>
      <div class="legend">
        <span><i class="dot-c"></i> Customer (Green)</span>
        <span><i class="sq-d"></i> DS Box (Blue)</span>
        <span><i class="ln-o"></i> DS to Customer (Orange)</span>
      </div>
    </section>

    <section class="card">
      <div class="toolbar no-print" style="margin-bottom:12px">
        <input id="q" type="search" placeholder="Search name, ID, phone, branch, OLT, ODF name, ODF color code, ONU SN, VLAN..." />
        <select id="f-branch"><option value="">All branches</option>${branchOptionsHtml}</select>
        <select id="f-status"><option value="">All status</option>${statusOptionsHtml}</select>
        <select id="f-type"><option value="">All types</option>${typeOptionsHtml}</select>
        <button type="button" id="btn-reset">Reset</button>
      </div>

      <div class="table-wrap">
        <table id="customer-table">
          <thead><tr>${theadHtml}</tr></thead>
          <tbody>
            ${tbodyHtml || `<tr><td colspan="${Math.max(1, headers.length)}" style="color:var(--muted);padding:16px">No customers in this export.</td></tr>`}
          </tbody>
        </table>
      </div>
    </section>
  </div>

  <script>
    (function () {
      const points = ${payloadJson};
      const tableData = ${tableDataJson};
      const qEl = document.getElementById('q');
      const branchEl = document.getElementById('f-branch');
      const statusEl = document.getElementById('f-status');
      const typeEl = document.getElementById('f-type');
      const resetEl = document.getElementById('btn-reset');
      const themeEl = document.getElementById('btn-theme');
      const dlCsvEl = document.getElementById('btn-dl-csv');
      const dlJsonEl = document.getElementById('btn-dl-json');
      const countEl = document.getElementById('visible-count');
      const trs = Array.from(document.querySelectorAll('#customer-table tbody tr[data-branch]'));

      function saveFile(name, content, mime) {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      }

      if (dlCsvEl) {
        dlCsvEl.addEventListener('click', function () {
          const all = [tableData.headers].concat(tableData.rows);
          const csv = '\\ufeff' + all.map(function (row) {
            return row.map(function (cell) {
              const s = String(cell == null ? '' : cell);
              return /[",\\n\\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
            }).join(',');
          }).join('\\r\\n');
          saveFile('fiber-customers.csv', csv, 'text/csv;charset=utf-8;');
        });
      }

      if (dlJsonEl) {
        dlJsonEl.addEventListener('click', function () {
          const objs = tableData.rows.map(function (row) {
            const obj = {};
            tableData.headers.forEach(function (h, i) { obj[h] = row[i] || ''; });
            return obj;
          });
          saveFile('fiber-customers.json', JSON.stringify(objs, null, 2), 'application/json;charset=utf-8;');
        });
      }

      function applyFilters() {
        const q = (qEl.value || '').trim().toLowerCase();
        const b = branchEl.value;
        const s = statusEl.value;
        const t = typeEl.value;
        let shown = 0;
        for (const tr of trs) {
          const okB = !b || tr.getAttribute('data-branch') === b;
          const okS = !s || tr.getAttribute('data-status') === s;
          const okT = !t || tr.getAttribute('data-type') === t;
          const okQ = !q || (tr.textContent || '').toLowerCase().includes(q);
          const visible = okB && okS && okT && okQ;
          tr.classList.toggle('hidden', !visible);
          if (visible) shown++;
        }
        if (countEl) countEl.textContent = shown.toLocaleString();
      }

      qEl.addEventListener('input', applyFilters);
      branchEl.addEventListener('change', applyFilters);
      statusEl.addEventListener('change', applyFilters);
      typeEl.addEventListener('change', applyFilters);
      resetEl.addEventListener('click', function () {
        qEl.value = '';
        branchEl.value = '';
        statusEl.value = '';
        typeEl.value = '';
        applyFilters();
      });

      function cssVar(name, fallback) {
        return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
      }

      function drawMap() {
        const box = document.getElementById('map-box');
        const canvas = document.getElementById('gps-canvas');
        if (!box || !canvas) return;
        const w = box.clientWidth;
        const h = box.clientHeight;
        if (!w || !h) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const bg = cssVar('--surface2', '#ecf1f1');
        const lineCol = cssVar('--line', '#d6e0df');
        const muted = cssVar('--muted', '#586b69');
        const surface = cssVar('--surface', '#ffffff');
        const custCol = cssVar('--gps-customer', '#16a34a');
        const dsCol = cssVar('--gps-ds', '#2563eb');
        const dropCol = cssVar('--gps-line', '#f97316');

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
        let hasAny = false;
        for (const p of points) {
          if (p.lat != null && p.lng != null) {
            minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat);
            minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng);
            hasAny = true;
          }
          if (p.dsLat != null && p.dsLng != null) {
            minLat = Math.min(minLat, p.dsLat); maxLat = Math.max(maxLat, p.dsLat);
            minLng = Math.min(minLng, p.dsLng); maxLng = Math.max(maxLng, p.dsLng);
            hasAny = true;
          }
        }
        if (!hasAny) {
          minLat = 26.347; maxLat = 30.447; minLng = 80.058; maxLng = 88.201;
        }
        const midLat = (minLat + maxLat) / 2;
        const cos = Math.cos((midLat * Math.PI) / 180) || 1;
        const dy = Math.max(maxLat - minLat, 0.004);
        const dx = Math.max((maxLng - minLng) * cos, 0.004);
        const pad = 28;
        const k = Math.min((w - pad * 2) / dx, (h - pad * 2) / dy);
        const toX = function (lng) { return (lng - (minLng + maxLng) / 2) * cos * k + w / 2; };
        const toY = function (lat) { return -(lat - midLat) * k + h / 2; };

        ctx.strokeStyle = lineCol;
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
          const gy = Math.round((h * i) / 4) + 0.5;
          const gx = Math.round((w * i) / 4) + 0.5;
          ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
        }

        // Orange DS-to-Customer lines
        ctx.save();
        ctx.strokeStyle = dropCol;
        ctx.lineWidth = 1.75;
        ctx.setLineDash([5, 4]);
        for (const p of points) {
          if (p.lat != null && p.lng != null && p.dsLat != null && p.dsLng != null) {
            ctx.beginPath();
            ctx.moveTo(toX(p.dsLng), toY(p.dsLat));
            ctx.lineTo(toX(p.lng), toY(p.lat));
            ctx.stroke();
          }
        }
        ctx.restore();

        // Blue DS Box markers
        for (const p of points) {
          if (p.dsLat != null && p.dsLng != null) {
            const x = toX(p.dsLng), y = toY(p.dsLat);
            ctx.fillStyle = dsCol;
            ctx.strokeStyle = surface;
            ctx.lineWidth = 1.5;
            ctx.fillRect(x - 5, y - 5, 10, 10);
            ctx.strokeRect(x - 5, y - 5, 10, 10);
          }
        }

        // Green Customer markers
        for (const p of points) {
          if (p.lat != null && p.lng != null) {
            const x = toX(p.lng), y = toY(p.lat);
            const active = p.status === 'Active';
            ctx.beginPath();
            ctx.arc(x, y, 4.5, 0, Math.PI * 2);
            if (active) {
              ctx.fillStyle = custCol;
              ctx.fill();
              ctx.strokeStyle = surface;
              ctx.lineWidth = 1;
              ctx.stroke();
            } else {
              ctx.fillStyle = surface;
              ctx.fill();
              ctx.strokeStyle = custCol;
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          }
        }

        if (!hasAny) {
          ctx.fillStyle = muted;
          ctx.textAlign = 'center';
          ctx.font = '13px -apple-system, sans-serif';
          ctx.fillText('No GPS coordinates included in this export.', w / 2, h / 2);
        }
      }

      themeEl.addEventListener('click', function () {
        const isDark = document.documentElement.classList.toggle('dark');
        themeEl.textContent = isDark ? 'Light mode' : 'Dark mode';
        drawMap();
      });

      window.addEventListener('resize', drawMap);
      drawMap();
    })();
  </script>
</body>
</html>`;
}
