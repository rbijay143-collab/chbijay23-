import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  ArrowRightLeft,
  HardDrive,
  Maximize2,
  Minimize2,
  Moon,
  Plus,
  Share2,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { BranchBreakdown } from './components/BranchBreakdown';
import { CustomerDetailPanel } from './components/CustomerDetailPanel';
import { CustomerFormPanel } from './components/CustomerFormPanel';
import { CustomerMapCanvas } from './components/CustomerMapCanvas';
import { CustomerTable } from './components/CustomerTable';
import { FilterToolbar } from './components/FilterToolbar';
import { KpiStrip } from './components/KpiStrip';
import { LocalDiskPanel } from './components/LocalDiskPanel';
import { MigrationOptions, MigrationPanel } from './components/MigrationPanel';
import { SharePanel } from './components/SharePanel';
import {
  ColumnMapping,
  CustomerFormData,
  CustomerRow,
  EMPTY_FILTERS,
  FieldKey,
  FilterState,
  RawRecord,
  SortKey,
  SortState,
  StoredCustomer,
} from './types/customer';
import {
  aoaToCsv,
  applyEditToRawRecord,
  buildRows,
  detectColumns,
  downloadBlob,
  exportRowsToAoa,
  extractHeaders,
  generateSampleRecords,
  parseGPS,
  previewRowsToStored,
  readWorkbookFromFile,
  sheetRecordsFromWorkbook,
} from './utils/customerParsing';
import { exportRowsToHtml } from './utils/htmlExport';
import {
  addManualCustomerOnServer,
  createServerShareSnapshot,
  deleteImportedCustomerOnServer,
  deleteManualCustomerOnServer,
  fetchServerShareSnapshot,
  fetchSharedCustomers,
  migrateCustomersOnServer,
  replaceImportedOnServer,
  syncAllToServer,
  updateImportedCustomerOnServer,
  updateManualCustomerOnServer,
} from './utils/api';
import {
  buildShareSnapshotUrl,
  parseShareBundleJson,
  parseShareSnapshotFromHash,
  serializeShareBundleJson,
} from './utils/shareLink';
import { copyTextToClipboard } from './utils/clipboard';
import {
  checkDiskPermission,
  clearSavedDiskHandle,
  DiskFileHandle,
  getSavedDiskHandle,
  pickOpenDiskFile,
  pickSaveDiskFile,
  readDiskFile,
  requestDiskPermission,
  writeDiskFile,
} from './utils/localDiskFile';
import {
  clearDeletedCustomerIds,
  getSavedTheme,
  loadPersistedData,
  recordDeletedCustomerId,
  requestPersistentStorage,
  saveAllCustomersToLocalDisk,
  saveImportedCustomers,
  saveManualCustomers,
  saveTheme,
} from './utils/storage';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());
  const [storageReady, setStorageReady] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean>(false);

  // Saved datasets (synced between Express server & browser IndexedDB)
  const [manualCustomers, setManualCustomers] = useState<StoredCustomer[]>([]);
  const [importedCustomers, setImportedCustomers] = useState<StoredCustomer[]>([]);

  // Active Excel / Sample preview state
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetSelection, setSheetSelection] = useState<string>('__all');
  const [previewRecords, setPreviewRecords] = useState<RawRecord[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [isPreview, setIsPreview] = useState(false);
  const [isSample, setIsSample] = useState(false);

  // Filters, sorting, pagination
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortState>({ key: 'name', desc: false });
  const [limit, setLimit] = useState(200);

  // Selection, map centering, and form state
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [checkedUids, setCheckedUids] = useState<Set<string>>(new Set());
  const [fitTrigger, setFitTrigger] = useState(0);
  const [centerTrigger, setCenterTrigger] = useState<{ uid: string; seq: number } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [migrationOpen, setMigrationOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [localDiskOpen, setLocalDiskOpen] = useState(false);
  const [persistentGranted, setPersistentGranted] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [diskHandle, setDiskHandle] = useState<DiskFileHandle | null>(null);
  const [diskPermission, setDiskPermission] = useState<'none' | 'granted' | 'prompt'>('none');
  const [pickerBlocked, setPickerBlocked] = useState(false);
  const [copiedShareMode, setCopiedShareMode] = useState<'live' | 'short' | 'snapshot' | null>(null);
  const [generatedShareLink, setGeneratedShareLink] = useState<{
    url: string;
    label: string;
    copied: boolean;
  } | null>(null);
  const [incomingShare, setIncomingShare] = useState<{
    manual: StoredCustomer[];
    imported: StoredCustomer[];
  } | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [pickTarget, setPickTarget] = useState<'customer' | 'dsBox' | null>(null);
  const [pinCoords, setPinCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dsBoxPinCoords, setDsBoxPinCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pickedFromMap, setPickedFromMap] = useState<{ lat: number; lng: number } | null>(null);
  const [pickedDsBoxFromMap, setPickedDsBoxFromMap] = useState<{ lat: number; lng: number } | null>(
    null
  );

  // Notices, undo & drag-drop UI
  const [subtitle, setSubtitle] = useState(
    'No customers yet. Press "Add customer" to add one, or load an Excel file.'
  );
  const [statusNote, setStatusNote] = useState('');
  const [migrationUndo, setMigrationUndo] = useState<{
    previewRecords: RawRecord[];
    manualCustomers: StoredCustomer[];
    importedCustomers: StoredCustomer[];
    mapping: ColumnMapping;
    headers: string[];
    count: number;
  } | null>(null);
  const [confirmReplaceImport, setConfirmReplaceImport] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mapWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const noteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diskHandleRef = useRef<DiskFileHandle | null>(null);
  diskHandleRef.current = diskHandle;
  const skipNextAutoDiskWriteRef = useRef(true);

  const showNote = useCallback((msg: string, autoClear = true) => {
    setStatusNote(msg);
    if (noteTimerRef.current) clearTimeout(noteTimerRef.current);
    if (autoClear && msg) {
      noteTimerRef.current = setTimeout(() => {
        setStatusNote((curr) => (curr === msg ? '' : curr));
      }, 7000);
    }
  }, []);

  // Sync dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Listen for Google Maps quota/auth failures
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showNote('Fullscreen was blocked by this frame — use the map expand button or press F11.');
    }
  };

  // Load persisted data from server (and migrate local IndexedDB entries if server is empty) + handle #share= URL
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const urlParams = new URLSearchParams(window.location.search);
      const shareId = urlParams.get('shareId');

      const [localData, sharedFromHash, sharedFromServerId, persistedOk, savedDiskHandle] =
        await Promise.all([
          loadPersistedData().catch(() => ({
            manual: [] as StoredCustomer[],
            imported: [] as StoredCustomer[],
            deletedIds: [] as string[],
            updatedAt: '',
          })),
          parseShareSnapshotFromHash(window.location.hash).catch(() => null),
          shareId ? fetchServerShareSnapshot(shareId).catch(() => null) : Promise.resolve(null),
          requestPersistentStorage().catch(() => false),
          getSavedDiskHandle().catch(() => null),
        ]);

      if (!active) return;
      setPersistentGranted(persistedOk);

      let nextManual = localData.manual;
      let nextImported = localData.imported;
      const deletedSet = new Set(localData.deletedIds || []);
      let isServerConnected = false;

      // Check previously linked PC hard-drive .json file
      if (savedDiskHandle) {
        setDiskHandle(savedDiskHandle);
        const perm = await checkDiskPermission(savedDiskHandle, 'readwrite');
        if (!active) return;
        if (perm === 'granted') {
          setDiskPermission('granted');
          const diskData = await readDiskFile(savedDiskHandle);
          if (diskData && (diskData.manual.length > 0 || diskData.imported.length > 0)) {
            if (nextManual.length === 0 && nextImported.length === 0) {
              nextManual = diskData.manual;
              nextImported = diskData.imported;
            } else {
              const mIds = new Set(nextManual.map((m) => m.id));
              const iIds = new Set(nextImported.map((m) => m.id));
              for (const m of diskData.manual) {
                if (!mIds.has(m.id) && !deletedSet.has(m.id)) nextManual.push(m);
              }
              for (const m of diskData.imported) {
                if (!iIds.has(m.id) && !deletedSet.has(m.id)) nextImported.push(m);
              }
            }
          }
        } else if (perm === 'prompt') {
          setDiskPermission('prompt');
        } else {
          setDiskPermission('none');
        }
      }

      try {
        const remote = await fetchSharedCustomers();
        isServerConnected = true;
        const remoteHasData = remote.manual.length > 0 || remote.imported.length > 0;
        const localHasData = nextManual.length > 0 || nextImported.length > 0;

        if (!remoteHasData && localHasData) {
          // Server container restarted empty — restore from computer's local disk
          await syncAllToServer(nextManual, nextImported);
        } else if (remoteHasData && !localHasData) {
          nextManual = remote.manual.filter((m) => !deletedSet.has(m.id));
          nextImported = remote.imported.filter((m) => !deletedSet.has(m.id));
        } else if (remoteHasData && localHasData) {
          // Preserve locally entered records missing on an older/restarted server
          const localIsNewer =
            Boolean(localData.updatedAt) &&
            (!remote.updatedAt || localData.updatedAt > remote.updatedAt);

          if (localIsNewer) {
            const localManualIds = new Set(nextManual.map((m) => m.id));
            const localImportedIds = new Set(nextImported.map((m) => m.id));
            for (const rm of remote.manual) {
              if (!localManualIds.has(rm.id) && !deletedSet.has(rm.id)) {
                nextManual.push(rm);
              }
            }
            for (const ri of remote.imported) {
              if (!localImportedIds.has(ri.id) && !deletedSet.has(ri.id)) {
                nextImported.push(ri);
              }
            }
            await syncAllToServer(nextManual, nextImported);
          } else {
            nextManual = remote.manual.filter((m) => !deletedSet.has(m.id));
            nextImported = remote.imported.filter((m) => !deletedSet.has(m.id));
          }
        }
        await saveAllCustomersToLocalDisk(nextManual, nextImported, localData.deletedIds);
      } catch {
        isServerConnected = false;
      }

      if (!active) return;

      const sharedIncoming =
        sharedFromHash && (sharedFromHash.manual.length > 0 || sharedFromHash.imported.length > 0)
          ? sharedFromHash
          : sharedFromServerId &&
            (sharedFromServerId.manual.length > 0 || sharedFromServerId.imported.length > 0)
          ? sharedFromServerId
          : null;

      if (sharedIncoming) {
        const hasExisting = nextManual.length > 0 || nextImported.length > 0;
        if (!hasExisting) {
          nextManual = sharedIncoming.manual;
          nextImported = sharedIncoming.imported;
          await saveAllCustomersToLocalDisk(nextManual, nextImported);
          if (isServerConnected) {
            await syncAllToServer(nextManual, nextImported).catch(() => undefined);
          }
          try {
            const cleanParams = new URLSearchParams(window.location.search);
            cleanParams.delete('shareId');
            const qs = cleanParams.toString();
            window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
          } catch {
            // Ignore history error
          }
          showNote(
            `Loaded ${(nextManual.length + nextImported.length).toLocaleString()} shared customers.`
          );
        } else {
          setIncomingShare({
            manual: sharedIncoming.manual,
            imported: sharedIncoming.imported,
          });
        }
      } else if (shareId && !sharedFromServerId) {
        try {
          const cleanParams = new URLSearchParams(window.location.search);
          cleanParams.delete('shareId');
          const qs = cleanParams.toString();
          window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
        } catch {
          // Ignore history error
        }
        showNote(
          'That short share link was not found on this server URL. Use "Copy link with all data" or a .json share file across different URLs.'
        );
      }

      if (!active) return;
      skipNextAutoDiskWriteRef.current = true;
      setServerOnline(isServerConnected);
      setManualCustomers(nextManual);
      setImportedCustomers(nextImported);
      setStorageReady(true);
      if (nextManual.length > 0 || nextImported.length > 0) {
        setLastSavedAt(new Date().toLocaleTimeString());
        setSubtitle('Showing shared dashboard customers. Load an Excel file to add or replace.');
      }
      setFitTrigger((c) => c + 1);
    }

    bootstrap();

    // Real-time SSE updates from other users on the shared dashboard
    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/api/stream');
      es.onmessage = async (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { type?: string };
          if (msg.type === 'connected') {
            if (active) setServerOnline(true);
            return;
          }
          if (msg.type === 'updated') {
            const remote = await fetchSharedCustomers();
            if (!active) return;
            setServerOnline(true);
            setManualCustomers(remote.manual);
            setImportedCustomers(remote.imported);
            saveManualCustomers(remote.manual);
            saveImportedCustomers(remote.imported);
            if (remote.manual.length > 0 || remote.imported.length > 0) {
              setSubtitle('Showing shared dashboard customers. Load an Excel file to add or replace.');
            }
          }
        } catch {
          // Ignore malformed SSE frame
        }
      };
    }

    return () => {
      active = false;
      es?.close();
    };
  }, [showNote]);

  // Auto-save every change to browser local disk (OPFS + IndexedDB + localStorage) & linked PC file
  useEffect(() => {
    if (!storageReady) return;
    if (skipNextAutoDiskWriteRef.current) {
      skipNextAutoDiskWriteRef.current = false;
      return;
    }
    let cancelled = false;
    async function persist() {
      await saveAllCustomersToLocalDisk(manualCustomers, importedCustomers);
      if (diskHandleRef.current) {
        await writeDiskFile(diskHandleRef.current, manualCustomers, importedCustomers);
      }
      if (!cancelled) {
        setLastSavedAt(new Date().toLocaleTimeString());
      }
    }
    persist().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storageReady, manualCustomers, importedCustomers]);

  // Build unified customer rows
  const allRows = useMemo(
    () => buildRows(previewRecords, mapping, manualCustomers, importedCustomers, isPreview),
    [previewRecords, mapping, manualCustomers, importedCustomers, isPreview]
  );

  // Filtered and sorted view
  const filteredRows = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const list = allRows.filter((r) => {
      if (filters.status && r.status !== filters.status) return false;
      if (filters.type && r.type !== filters.type) return false;
      if (filters.area && r.area !== filters.area) return false;
      if (filters.branch && r.branch !== filters.branch) return false;
      if (filters.olt && r.olt !== filters.olt) return false;
      if (filters.sw && r.sw !== filters.sw) return false;
      if (filters.cat && r.cat !== filters.cat) return false;
      if (filters.migration === 'eligible' && !(r.status === 'Active' && r.type !== 'FTTH')) {
        return false;
      }
      if (filters.migration === 'migrated' && !r.migratedAt) {
        return false;
      }
      if (q) {
        const hay = `${r.name} ${r.phone} ${r.address} ${r.area} ${r.branch} ${r.cid} ${r.olt} ${r.odfName} ${r.odfColorCode} ${r.sw} ${r.dsPort} ${r.lastDsBoxGps} ${r.ip} ${r.vlanId} ${r.onuSn} ${r.cat}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sort.desc ? -1 : 1;
    const key = sort.key;
    list.sort((a, b) => {
      const x = a[key];
      const y = b[key];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (typeof x === 'number' && typeof y === 'number') {
        return (x - y) * dir;
      }
      return String(x).localeCompare(String(y), undefined, { numeric: true }) * dir;
    });

    return list;
  }, [allRows, filters, sort]);

  const selectedCustomer = useMemo(
    () => allRows.find((r) => r.uid === selectedUid) ?? null,
    [allRows, selectedUid]
  );

  const loadRecordsIntoPreview = useCallback(
    (
      recs: RawRecord[],
      label: string,
      opts: { sample?: boolean; preview?: boolean; wb?: XLSX.WorkBook | null }
    ) => {
      const hdrs = extractHeaders(recs);
      const detected = detectColumns(hdrs);
      if (
        !detected.type &&
        recs.some((r) => r.__sheet) &&
        opts.wb &&
        opts.wb.SheetNames.length > 1
      ) {
        detected.type = '__sheet';
      }
      setPreviewRecords(recs);
      setHeaders(hdrs);
      setMapping(detected);
      setIsSample(Boolean(opts.sample));
      setIsPreview(Boolean(opts.preview));
      setSelectedUid(null);
      setSubtitle(label);
      setFitTrigger((c) => c + 1);
    },
    []
  );

  const loadSheetFromWorkbook = useCallback(
    (wb: XLSX.WorkBook, sel: string) => {
      setSheetSelection(sel);
      let recs: RawRecord[] = [];
      if (sel === '__all') {
        for (const name of wb.SheetNames) {
          recs = recs.concat(sheetRecordsFromWorkbook(wb, name));
        }
      } else {
        recs = sheetRecordsFromWorkbook(wb, sel);
      }
      const desc =
        sel === '__all'
          ? `${recs.length.toLocaleString()} rows loaded from all sheets`
          : `${recs.length.toLocaleString()} rows loaded from sheet "${sel}"`;
      loadRecordsIntoPreview(recs, desc, { sample: false, preview: true, wb });
    },
    [loadRecordsIntoPreview]
  );

  const handleImportShareFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const payload = parseShareBundleJson(text);
        if (!payload || (payload.manual.length === 0 && payload.imported.length === 0)) {
          showNote('This JSON file does not contain shared customer entries.');
          return;
        }
        const total = payload.manual.length + payload.imported.length;
        const hasExisting = manualCustomers.length > 0 || importedCustomers.length > 0;
        if (!hasExisting) {
          setManualCustomers(payload.manual);
          setImportedCustomers(payload.imported);
          await Promise.all([
            saveManualCustomers(payload.manual),
            saveImportedCustomers(payload.imported),
          ]);
          syncAllToServer(payload.manual, payload.imported)
            .then(() => setServerOnline(true))
            .catch(() => undefined);
          setPreviewRecords([]);
          setHeaders([]);
          setMapping({});
          setWorkbook(null);
          setIsPreview(false);
          setIsSample(false);
          setShareOpen(false);
          setSubtitle('Showing shared dashboard customers. Load an Excel file to add or replace.');
          showNote(`Loaded all ${total.toLocaleString()} customers from ${file.name}.`);
          setFitTrigger((c) => c + 1);
        } else {
          setIncomingShare({ manual: payload.manual, imported: payload.imported });
          setShareOpen(false);
          showNote(`Ready to load ${total.toLocaleString()} customers from ${file.name}.`);
        }
      } catch {
        showNote('Could not read the shared JSON file.');
      }
    },
    [importedCustomers.length, manualCustomers.length, showNote]
  );

  const handleFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      if (
        file.name.toLowerCase().endsWith('.json') ||
        file.type === 'application/json'
      ) {
        await handleImportShareFile(file);
        return;
      }
      try {
        const wb = await readWorkbookFromFile(file);
        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          setSubtitle('This file has no readable sheets. Check the file and try again.');
          return;
        }
        setWorkbook(wb);
        setFilters(EMPTY_FILTERS);
        setLimit(200);
        setConfirmReplaceImport(false);
        const initialSheet = wb.SheetNames.length > 1 ? '__all' : wb.SheetNames[0];
        loadSheetFromWorkbook(wb, initialSheet);
      } catch {
        setSubtitle('This file could not be read. Save it as .xlsx, .csv, or .json and try again.');
      }
    },
    [handleImportShareFile, loadSheetFromWorkbook]
  );

  // Global drag-and-drop for Excel/CSV files
  useEffect(() => {
    let dragCounter = 0;
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter += 1;
      setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) setIsDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDraggingFile(false);
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        handleFile(e.dataTransfer.files[0]);
      }
    };
    document.addEventListener('dragenter', onDragEnter);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('dragleave', onDragLeave);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragenter', onDragEnter);
      document.removeEventListener('dragover', onDragOver);
      document.removeEventListener('dragleave', onDragLeave);
      document.removeEventListener('drop', onDrop);
    };
  }, [handleFile]);

  const handleLoadSample = () => {
    setWorkbook(null);
    setFilters(EMPTY_FILTERS);
    setLimit(200);
    const recs = generateSampleRecords();
    loadRecordsIntoPreview(
      recs,
      'Showing 140 example customers. Load your Excel file or add customers to replace.',
      { sample: true, preview: false, wb: null }
    );
  };

  const handleSaveImportToBrowser = async () => {
    if (!isPreview || previewRecords.length === 0) return;
    if (importedCustomers.length > 0 && !confirmReplaceImport) {
      setConfirmReplaceImport(true);
      setTimeout(() => setConfirmReplaceImport(false), 5000);
      return;
    }
    const items = previewRowsToStored(allRows, mapping);
    setImportedCustomers(items);
    await saveImportedCustomers(items);
    replaceImportedOnServer(items)
      .then(() => setServerOnline(true))
      .catch(() => undefined);
    setPreviewRecords([]);
    setHeaders([]);
    setMapping({});
    setWorkbook(null);
    setIsPreview(false);
    setIsSample(false);
    setConfirmReplaceImport(false);
    setSubtitle(`${items.length.toLocaleString()} customers saved on the shared dashboard.`);
    showNote(`Saved ${items.length.toLocaleString()} customers to the shared dashboard.`);
    setFitTrigger((c) => c + 1);
  };

  const handleDiscardPreview = () => {
    setPreviewRecords([]);
    setHeaders([]);
    setMapping({});
    setWorkbook(null);
    setIsPreview(false);
    setIsSample(false);
    setConfirmReplaceImport(false);
    if (manualCustomers.length > 0 || importedCustomers.length > 0) {
      setSubtitle('Showing your saved customers. Load an Excel file to add or replace.');
    } else {
      setSubtitle('No customers yet. Press "Add customer" to add one, or load an Excel file.');
    }
    setFitTrigger((c) => c + 1);
  };

  const handleFilterChange = (patch: Partial<FilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setLimit(200);
    setFitTrigger((c) => c + 1);
  };

  const handleResetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setLimit(200);
    setFitTrigger((c) => c + 1);
  };

  const handleToggleBranch = (branch: string) => {
    const nextBranch = filters.branch === branch ? '' : branch;
    handleFilterChange({ branch: nextBranch });
  };

  const handleMappingChange = (key: FieldKey, columnName: string) => {
    setMapping((prev) => ({ ...prev, [key]: columnName }));
    setFitTrigger((c) => c + 1);
  };

  const handleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key ? { key, desc: !prev.desc } : { key, desc: false }
    );
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingCustomer(null);
    setPickTarget(null);
    setPinCoords(null);
    setDsBoxPinCoords(null);
    setPickedFromMap(null);
    setPickedDsBoxFromMap(null);
  };

  const handleOpenAddForm = () => {
    if (formOpen && !editingCustomer) {
      closeForm();
      return;
    }
    setEditingCustomer(null);
    setPickTarget(null);
    setPinCoords(null);
    setDsBoxPinCoords(null);
    setPickedFromMap(null);
    setPickedDsBoxFromMap(null);
    setFormOpen(true);
  };

  const handleStartEdit = (customer: CustomerRow) => {
    setEditingCustomer(customer);
    setPickTarget(null);
    setPinCoords(
      customer.lat != null && customer.lng != null
        ? { lat: customer.lat, lng: customer.lng }
        : null
    );
    const parsedDs = parseGPS(customer.lastDsBoxGps);
    setDsBoxPinCoords(parsedDs ? { lat: parsedDs[0], lng: parsedDs[1] } : null);
    setPickedFromMap(null);
    setPickedDsBoxFromMap(null);
    setFormOpen(true);
    setSelectedUid(customer.uid);
    setCenterTrigger((prev) => ({ uid: customer.uid, seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleSaveCustomer = (
    formData: CustomerFormData,
    editing: CustomerRow | null
  ): string | null => {
    if (editing) {
      if (editing.source === 'preview') {
        const targetIdx = editing.sourceIndex;
        const origRec = previewRecords[targetIdx];
        if (!origRec) return null;
        const { nextRec, nextMap, nextHeaders } = applyEditToRawRecord(
          origRec,
          mapping,
          headers,
          formData
        );
        const nextPreview = [...previewRecords];
        nextPreview[targetIdx] = nextRec;
        setPreviewRecords(nextPreview);
        setMapping(nextMap);
        setHeaders(nextHeaders);
        closeForm();
        setSelectedUid(editing.uid);
        setCenterTrigger((prev) => ({ uid: editing.uid, seq: (prev?.seq ?? 0) + 1 }));
        if (isPreview) {
          showNote(
            'Updated. Press "Save to shared dashboard" to share this Excel preview with everyone.'
          );
        }
        return null;
      }

      if (editing.source === 'manual' && editing.docId) {
        const nextManual = manualCustomers.map((m) =>
          m.id === editing.docId ? { ...m, ...formData } : m
        );
        setManualCustomers(nextManual);
        saveManualCustomers(nextManual);
        updateManualCustomerOnServer(editing.docId, formData)
          .then(() => setServerOnline(true))
          .catch(() => undefined);
        closeForm();
        setSelectedUid(editing.uid);
        setCenterTrigger((prev) => ({ uid: editing.uid, seq: (prev?.seq ?? 0) + 1 }));
        showNote(`Updated ${formData.name}.`);
        return null;
      }

      if (editing.source === 'imported' && editing.docId) {
        const nextImported = importedCustomers.map((m) =>
          m.id === editing.docId ? { ...m, ...formData } : m
        );
        setImportedCustomers(nextImported);
        saveImportedCustomers(nextImported);
        updateImportedCustomerOnServer(editing.docId, formData)
          .then(() => setServerOnline(true))
          .catch(() => undefined);
        closeForm();
        setSelectedUid(editing.uid);
        setCenterTrigger((prev) => ({ uid: editing.uid, seq: (prev?.seq ?? 0) + 1 }));
        showNote(`Updated ${formData.name}.`);
        return null;
      }
      return null;
    }

    // Creating a new manual customer
    const newId = `cust-${Date.now()}`;
    const newCustomer: StoredCustomer = {
      id: newId,
      ...formData,
      createdAt: new Date().toISOString(),
    };
    const nextManual = [...manualCustomers, newCustomer];
    clearDeletedCustomerIds([newId]).catch(() => undefined);
    setManualCustomers(nextManual);
    saveManualCustomers(nextManual);
    addManualCustomerOnServer(newCustomer)
      .then(() => setServerOnline(true))
      .catch(() => undefined);
    setFilters(EMPTY_FILTERS);
    if (isSample) {
      setPreviewRecords([]);
      setHeaders([]);
      setMapping({});
      setIsSample(false);
      setSubtitle('Showing shared dashboard customers. Load an Excel file to add or replace.');
    }
    const newUid = `manual:${newId}`;
    setSelectedUid(newUid);
    setCenterTrigger((prev) => ({ uid: newUid, seq: (prev?.seq ?? 0) + 1 }));
    return `Saved ${formData.name}${
      formData.lat != null
        ? ' and added to the shared map.'
        : '. It has no GPS, so it shows in the list only.'
    }`;
  };

  const handleDeleteCustomer = (customer: CustomerRow) => {
    if (editingCustomer?.uid === customer.uid) {
      closeForm();
    }
    if (selectedUid === customer.uid) {
      setSelectedUid(null);
    }

    if (customer.source === 'preview') {
      const nextPreview = previewRecords.filter((_, idx) => idx !== customer.sourceIndex);
      setPreviewRecords(nextPreview);
      showNote('Deleted from current view.');
      return;
    }

    if (customer.source === 'manual' && customer.docId) {
      const deletedId = customer.docId;
      const nextManual = manualCustomers.filter((m) => m.id !== deletedId);
      setManualCustomers(nextManual);
      recordDeletedCustomerId(deletedId)
        .then((ids) => saveAllCustomersToLocalDisk(nextManual, importedCustomers, ids))
        .catch(() => saveManualCustomers(nextManual));
      deleteManualCustomerOnServer(deletedId)
        .then(() => setServerOnline(true))
        .catch(() => undefined);
      showNote(`Deleted ${customer.name}.`);
      return;
    }

    if (customer.source === 'imported' && customer.docId) {
      const deletedId = customer.docId;
      const nextImported = importedCustomers.filter((m) => m.id !== deletedId);
      setImportedCustomers(nextImported);
      recordDeletedCustomerId(deletedId)
        .then((ids) => saveAllCustomersToLocalDisk(manualCustomers, nextImported, ids))
        .catch(() => saveImportedCustomers(nextImported));
      deleteImportedCustomerOnServer(deletedId)
        .then(() => setServerOnline(true))
        .catch(() => undefined);
      showNote(`Deleted ${customer.name}.`);
    }
  };

  const handleToggleCheckRow = (uid: string) => {
    setCheckedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleToggleCheckAllVisible = (visibleUids: string[]) => {
    setCheckedUids((prev) => {
      const next = new Set(prev);
      const allChecked =
        visibleUids.length > 0 && visibleUids.every((uid) => next.has(uid));
      if (allChecked) {
        for (const uid of visibleUids) next.delete(uid);
      } else {
        for (const uid of visibleUids) next.add(uid);
      }
      return next;
    });
  };

  const handleMigrateCustomers = (options: MigrationOptions) => {
    const targetSet = new Set(options.targetUids);
    const targets = allRows.filter((r) => targetSet.has(r.uid) && r.type !== 'FTTH');
    if (targets.length === 0) return;

    setMigrationUndo({
      previewRecords: previewRecords.map((r) => ({ ...r })),
      manualCustomers: manualCustomers.map((m) => ({ ...m })),
      importedCustomers: importedCustomers.map((m) => ({ ...m })),
      mapping: { ...mapping },
      headers: [...headers],
      count: targets.length,
    });

    const previewTargetIndices = new Map<number, CustomerRow>();
    const manualTargetIds = new Map<string, CustomerRow>();
    const importedTargetIds = new Map<string, CustomerRow>();

    for (const t of targets) {
      if (t.source === 'preview') previewTargetIndices.set(t.sourceIndex, t);
      else if (t.source === 'manual' && t.docId) manualTargetIds.set(t.docId, t);
      else if (t.source === 'imported' && t.docId) importedTargetIds.set(t.docId, t);
    }

    if (previewTargetIndices.size > 0) {
      let nextMap = { ...mapping };
      let nextHeaders = [...headers];
      const nextPreview = previewRecords.map((rec, idx) => {
        const row = previewTargetIndices.get(idx);
        if (!row) return rec;
        const edited = applyEditToRawRecord(rec, nextMap, nextHeaders, {
          cid: row.cid,
          name: row.name === '(no name)' ? '' : row.name,
          phone: row.phone,
          address: row.address,
          branch: row.branch === 'Unspecified' ? '' : row.branch,
          area: row.area === 'Unspecified' ? '' : row.area,
          olt: options.targetOlt || row.olt,
          odfName: row.odfName,
          odfColorCode: row.odfColorCode,
          sw: row.sw,
          dsPort: row.dsPort,
          lastDsBoxGps: row.lastDsBoxGps,
          ip: row.ip,
          vlanId: row.vlanId,
          onuSn: row.onuSn,
          cat: row.cat,
          type: 'FTTH',
          status: 'Active',
          plan: options.newPlan || row.plan,
          lat: row.lat,
          lng: row.lng,
        });
        nextMap = edited.nextMap;
        nextHeaders = edited.nextHeaders;
        return {
          ...edited.nextRec,
          'Migrated From': row.type,
          'Migrated Date': options.migrationDate,
        };
      });
      setPreviewRecords(nextPreview);
      setMapping(nextMap);
      setHeaders(nextHeaders);
    }

    if (manualTargetIds.size > 0) {
      const nextManual = manualCustomers.map((m) => {
        const row = manualTargetIds.get(m.id);
        if (!row) return m;
        return {
          ...m,
          type: 'FTTH',
          status: 'Active',
          olt: options.targetOlt || m.olt,
          plan: options.newPlan || m.plan,
          migratedFrom: row.type,
          migratedAt: options.migrationDate,
        };
      });
      setManualCustomers(nextManual);
      saveManualCustomers(nextManual);
    }

    if (importedTargetIds.size > 0) {
      const nextImported = importedCustomers.map((m) => {
        const row = importedTargetIds.get(m.id);
        if (!row) return m;
        return {
          ...m,
          type: 'FTTH',
          status: 'Active',
          olt: options.targetOlt || m.olt,
          plan: options.newPlan || m.plan,
          migratedFrom: row.type,
          migratedAt: options.migrationDate,
        };
      });
      setImportedCustomers(nextImported);
      saveImportedCustomers(nextImported);
    }

    if (manualTargetIds.size > 0 || importedTargetIds.size > 0) {
      migrateCustomersOnServer({
        manualIds: Array.from(manualTargetIds.keys()),
        importedIds: Array.from(importedTargetIds.keys()),
        migrationDate: options.migrationDate,
        targetOlt: options.targetOlt,
        newPlan: options.newPlan,
      })
        .then(() => setServerOnline(true))
        .catch(() => undefined);
    }

    setCheckedUids(new Set());
    setMigrationOpen(false);
    showNote(
      `Migrated ${targets.length.toLocaleString()} customer${
        targets.length === 1 ? '' : 's'
      } to Active FTTH.`
    );
  };

  const handleMigrateSingle = (customer: CustomerRow) => {
    handleMigrateCustomers({
      targetUids: [customer.uid],
      migrationDate: new Date().toISOString().slice(0, 10),
      targetOlt: '',
      newPlan: '',
    });
  };

  const handleUndoMigration = () => {
    if (!migrationUndo) return;
    setPreviewRecords(migrationUndo.previewRecords);
    setManualCustomers(migrationUndo.manualCustomers);
    saveManualCustomers(migrationUndo.manualCustomers);
    setImportedCustomers(migrationUndo.importedCustomers);
    saveImportedCustomers(migrationUndo.importedCustomers);
    syncAllToServer(migrationUndo.manualCustomers, migrationUndo.importedCustomers)
      .then(() => setServerOnline(true))
      .catch(() => undefined);
    setMapping(migrationUndo.mapping);
    setHeaders(migrationUndo.headers);
    const restoredCount = migrationUndo.count;
    setMigrationUndo(null);
    showNote(`Reverted migration for ${restoredCount.toLocaleString()} customer${restoredCount === 1 ? '' : 's'}.`);
  };

  const cleanShareUrlParams = () => {
    try {
      const cleanParams = new URLSearchParams(window.location.search);
      cleanParams.delete('shareId');
      const qs = cleanParams.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    } catch {
      // Ignore
    }
  };

  const getAllShareableData = useCallback((): {
    manual: StoredCustomer[];
    imported: StoredCustomer[];
  } => {
    const previewStored =
      previewRecords.length > 0 ? previewRowsToStored(allRows, mapping) : [];
    if (isPreview) {
      return {
        manual: manualCustomers,
        imported: previewStored,
      };
    }
    if (previewStored.length > 0) {
      return {
        manual: manualCustomers,
        imported:
          importedCustomers.length > 0
            ? [...importedCustomers, ...previewStored]
            : previewStored,
      };
    }
    return {
      manual: manualCustomers,
      imported: importedCustomers,
    };
  }, [allRows, importedCustomers, isPreview, manualCustomers, mapping, previewRecords.length]);

  const handleSaveUnsavedToLive = async (): Promise<boolean> => {
    if (previewRecords.length === 0) return false;
    const previewStored = previewRowsToStored(allRows, mapping);
    if (previewStored.length === 0) return false;

    const nextImported =
      !isPreview && importedCustomers.length > 0
        ? [...importedCustomers, ...previewStored]
        : previewStored;

    setImportedCustomers(nextImported);
    await saveImportedCustomers(nextImported);
    await replaceImportedOnServer(nextImported)
      .then(() => setServerOnline(true))
      .catch(() => undefined);

    setPreviewRecords([]);
    setHeaders([]);
    setMapping({});
    setWorkbook(null);
    setIsPreview(false);
    setIsSample(false);
    setConfirmReplaceImport(false);
    setSubtitle(`${nextImported.length.toLocaleString()} customers saved on the shared dashboard.`);
    showNote(`Saved ${previewStored.length.toLocaleString()} customers to the live shared dashboard.`);
    setFitTrigger((c) => c + 1);
    return true;
  };

  const handleCopyGeneratedLink = async () => {
    if (!generatedShareLink) return;
    const ok = await copyTextToClipboard(generatedShareLink.url);
    setGeneratedShareLink((curr) => (curr ? { ...curr, copied: ok } : null));
    if (ok) {
      showNote('Copied share link to clipboard.');
    } else {
      showNote('Select the link in the box and copy it manually.');
    }
  };

  const handleCopyLiveShareLink = async () => {
    // Automatically publish unsaved loaded rows if no saved imported list would be overwritten
    let publishedCount = 0;
    if (previewRecords.length > 0 && importedCustomers.length === 0) {
      const saved = await handleSaveUnsavedToLive();
      if (saved) publishedCount = previewRecords.length;
    }
    const totalCount =
      manualCustomers.length +
      (importedCustomers.length > 0 ? importedCustomers.length : publishedCount);
    const url = window.location.origin + window.location.pathname;
    const copied = await copyTextToClipboard(url);
    setGeneratedShareLink({
      url,
      label: `Live dashboard link (${totalCount.toLocaleString()} customers)`,
      copied,
    });
    if (copied) {
      setCopiedShareMode('live');
      setTimeout(() => setCopiedShareMode((m) => (m === 'live' ? null : m)), 2500);
      if (previewRecords.length > 0 && importedCustomers.length > 0) {
        showNote(
          'Copied live link. Click "Save all to live dashboard" if you also want loaded preview rows on the live URL.'
        );
      } else {
        showNote(`Copied live dashboard link (${totalCount.toLocaleString()} customers).`);
      }
    } else {
      showNote('Live dashboard link ready below — select and copy it.');
    }
  };

  const handleCopyShortShareLink = async () => {
    const { manual, imported } = getAllShareableData();
    const total = manual.length + imported.length;
    if (total === 0) {
      showNote('Add or load customers before sharing.');
      return;
    }
    try {
      const res = await createServerShareSnapshot(manual, imported);
      setServerOnline(true);
      const base = window.location.origin + window.location.pathname;
      const url = `${base}?shareId=${encodeURIComponent(res.id)}`;
      const copied = await copyTextToClipboard(url);
      setGeneratedShareLink({
        url,
        label: `Short server share link (${res.count.toLocaleString()} customers)`,
        copied,
      });
      if (copied) {
        setCopiedShareMode('short');
        setTimeout(() => setCopiedShareMode((m) => (m === 'short' ? null : m)), 2500);
        showNote(`Copied short share link with all ${res.count.toLocaleString()} customers.`);
      } else {
        showNote(
          `Short share link created for ${res.count.toLocaleString()} customers — copy it from the box below.`
        );
      }
    } catch {
      showNote(
        'Could not create server snapshot link. Use "Copy link with all data" or "Download all data (.json)".'
      );
    }
  };

  const handleCopySnapshotLink = async () => {
    const { manual, imported } = getAllShareableData();
    const total = manual.length + imported.length;
    if (total === 0) {
      showNote('Add or load customers before sharing.');
      return;
    }
    try {
      const base = window.location.origin + window.location.pathname;
      const url = await buildShareSnapshotUrl(base, manual, imported);
      const copied = await copyTextToClipboard(url);
      setGeneratedShareLink({
        url,
        label: `Portable full-data link (${total.toLocaleString()} customers)`,
        copied,
      });
      if (url.length > 100000) {
        showNote(
          `Dataset is very large (${total.toLocaleString()} customers). For best reliability, use "Copy short share link" or "Download all data (.json)".`
        );
      } else if (copied) {
        setCopiedShareMode('snapshot');
        setTimeout(() => setCopiedShareMode((m) => (m === 'snapshot' ? null : m)), 2500);
        showNote(`Copied link with all ${total.toLocaleString()} customers.`);
      } else {
        showNote(
          `Full-data share link ready for ${total.toLocaleString()} customers — copy it from the box below.`
        );
      }
    } catch {
      showNote('Could not generate full-data link. Use "Download all data (.json)" instead.');
    }
  };

  const handleDownloadShareFile = () => {
    const { manual, imported } = getAllShareableData();
    const total = manual.length + imported.length;
    if (total === 0) {
      showNote('There is no customer data to download.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `fiber-customers-backup-${stamp}.json`;
    const json = serializeShareBundleJson(manual, imported);
    downloadBlob(filename, json, 'application/json;charset=utf-8;');
    showNote(`Saved ${filename} with all ${total.toLocaleString()} customers to your computer.`);
  };

  const handleLinkSaveDiskFile = async () => {
    const res = await pickSaveDiskFile();
    if (res.status === 'cancelled') return;
    if (res.status === 'blocked') {
      setPickerBlocked(true);
      handleDownloadShareFile();
      return;
    }
    setPickerBlocked(false);
    setDiskHandle(res.handle);
    setDiskPermission('granted');
    const { manual, imported } = getAllShareableData();
    const ok = await writeDiskFile(res.handle, manual, imported);
    if (ok) {
      setLastSavedAt(new Date().toLocaleTimeString());
      showNote(`Linked "${res.handle.name}" — every entry now auto-saves to your computer disk.`);
    } else {
      showNote(`Linked "${res.handle.name}", but could not write immediately.`);
    }
  };

  const handleOpenDiskFile = async () => {
    const res = await pickOpenDiskFile();
    if (res.status === 'cancelled') return;
    if (res.status === 'blocked') {
      setPickerBlocked(true);
      showNote('Use "Load backup (.json)" to load a file from your computer in this embedded frame.');
      return;
    }
    if (res.status === 'invalid') {
      showNote('That file does not contain valid Fiber Customer Map data.');
      return;
    }
    setPickerBlocked(false);
    setDiskHandle(res.handle);
    setDiskPermission('granted');
    const total = res.manual.length + res.imported.length;
    setManualCustomers(res.manual);
    setImportedCustomers(res.imported);
    await saveAllCustomersToLocalDisk(res.manual, res.imported);
    syncAllToServer(res.manual, res.imported)
      .then(() => setServerOnline(true))
      .catch(() => undefined);
    setPreviewRecords([]);
    setHeaders([]);
    setMapping({});
    setWorkbook(null);
    setIsPreview(false);
    setIsSample(false);
    setSubtitle(`Loaded from computer file "${res.handle.name}".`);
    showNote(`Loaded ${total.toLocaleString()} customers from "${res.handle.name}" and enabled auto-save.`);
    setFitTrigger((c) => c + 1);
  };

  const handleReconnectDiskFile = async () => {
    if (!diskHandle) return;
    const granted = await requestDiskPermission(diskHandle, 'readwrite');
    if (!granted) {
      showNote('Permission was not granted for the linked computer file.');
      return;
    }
    setDiskPermission('granted');
    const diskData = await readDiskFile(diskHandle);
    const localTotal = manualCustomers.length + importedCustomers.length;
    if (diskData && (diskData.manual.length > 0 || diskData.imported.length > 0)) {
      if (localTotal === 0) {
        setManualCustomers(diskData.manual);
        setImportedCustomers(diskData.imported);
        await saveAllCustomersToLocalDisk(diskData.manual, diskData.imported);
        syncAllToServer(diskData.manual, diskData.imported)
          .then(() => setServerOnline(true))
          .catch(() => undefined);
        setFitTrigger((c) => c + 1);
        showNote(`Restored ${(diskData.manual.length + diskData.imported.length).toLocaleString()} customers from "${diskHandle.name}".`);
        return;
      }
      // Merge disk file + current entries so nothing is lost
      const mMap = new Map(manualCustomers.map((m) => [m.id, m]));
      const iMap = new Map(importedCustomers.map((m) => [m.id, m]));
      for (const m of diskData.manual) {
        if (!mMap.has(m.id)) mMap.set(m.id, m);
      }
      for (const m of diskData.imported) {
        if (!iMap.has(m.id)) iMap.set(m.id, m);
      }
      const mergedM = Array.from(mMap.values());
      const mergedI = Array.from(iMap.values());
      setManualCustomers(mergedM);
      setImportedCustomers(mergedI);
      await saveAllCustomersToLocalDisk(mergedM, mergedI);
      await writeDiskFile(diskHandle, mergedM, mergedI);
      syncAllToServer(mergedM, mergedI)
        .then(() => setServerOnline(true))
        .catch(() => undefined);
      setFitTrigger((c) => c + 1);
      showNote(`Synced ${(mergedM.length + mergedI.length).toLocaleString()} customers with "${diskHandle.name}".`);
      return;
    }
    const { manual, imported } = getAllShareableData();
    await writeDiskFile(diskHandle, manual, imported);
    showNote(`Reconnected "${diskHandle.name}" for auto-saving.`);
  };

  const handleSyncDiskNow = async () => {
    if (!diskHandle) return;
    const { manual, imported } = getAllShareableData();
    const ok = await writeDiskFile(diskHandle, manual, imported);
    if (ok) {
      setLastSavedAt(new Date().toLocaleTimeString());
      showNote(`Saved ${(manual.length + imported.length).toLocaleString()} customers to "${diskHandle.name}".`);
    } else {
      setDiskPermission('prompt');
      showNote('Click "Reconnect disk file" to grant permission to save to your computer file.');
    }
  };

  const handleUnlinkDiskFile = async () => {
    await clearSavedDiskHandle();
    setDiskHandle(null);
    setDiskPermission('none');
    showNote('Unlinked PC file. Browser local disk storage (OPFS + IndexedDB) stays active.');
  };

  const handleApplyIncomingShare = async (mode: 'merge' | 'replace') => {
    if (!incomingShare) return;
    let nextManual: StoredCustomer[];
    let nextImported: StoredCustomer[];
    if (mode === 'replace') {
      nextManual = incomingShare.manual;
      nextImported = incomingShare.imported;
    } else {
      const existingManualIds = new Set(manualCustomers.map((m) => m.id));
      const existingImportedIds = new Set(importedCustomers.map((m) => m.id));
      nextManual = [
        ...manualCustomers,
        ...incomingShare.manual.filter((m) => !existingManualIds.has(m.id)),
      ];
      nextImported = [
        ...importedCustomers,
        ...incomingShare.imported.filter((m) => !existingImportedIds.has(m.id)),
      ];
    }
    setManualCustomers(nextManual);
    setImportedCustomers(nextImported);
    await Promise.all([
      saveManualCustomers(nextManual),
      saveImportedCustomers(nextImported),
    ]);
    syncAllToServer(nextManual, nextImported)
      .then(() => setServerOnline(true))
      .catch(() => undefined);
    setIncomingShare(null);
    cleanShareUrlParams();
    setSubtitle('Showing shared dashboard customers. Load an Excel file to add or replace.');
    showNote(
      `Saved ${(nextManual.length + nextImported.length).toLocaleString()} customers to the shared dashboard.`
    );
    setFitTrigger((c) => c + 1);
  };

  const handleDismissIncomingShare = () => {
    setIncomingShare(null);
    cleanShareUrlParams();
  };

  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      showNote('There are no customers to save.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `fiber-customers-${stamp}.csv`;
    const csv = aoaToCsv(exportRowsToAoa(filteredRows, mapping));
    downloadBlob(filename, csv, 'text/csv;charset=utf-8;');
    showNote(`Downloaded ${filename}.`);
  };

  const handleExportExcel = () => {
    if (filteredRows.length === 0) {
      showNote('There are no customers to save.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `fiber-customers-${stamp}.xlsx`;
    const ws = XLSX.utils.aoa_to_sheet(exportRowsToAoa(filteredRows, mapping));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Customers');
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    downloadBlob(
      filename,
      data,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    showNote(`Downloaded ${filename}.`);
  };

  const handleExportHtml = () => {
    if (filteredRows.length === 0) {
      showNote('There are no customers to save.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `fiber-customers-${stamp}.html`;
    const html = exportRowsToHtml(filteredRows, mapping, 'Fiber Customer Map');
    downloadBlob(filename, html, 'text/html;charset=utf-8;');
    showNote(`Downloaded ${filename}.`);
  };

  const handleExportAllFiles = async () => {
    const { manual, imported } = getAllShareableData();
    if (filteredRows.length === 0 && manual.length + imported.length === 0) {
      showNote('There are no customers to download.');
      return;
    }
    setDownloadingAll(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const zip = new JSZip();

      if (filteredRows.length > 0) {
        const aoa = exportRowsToAoa(filteredRows, mapping);

        // Excel (.xlsx)
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Customers');
        const xlsxData = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
        zip.file(`fiber-customers-${stamp}.xlsx`, xlsxData);

        // CSV (.csv)
        const csv = aoaToCsv(aoa);
        zip.file(`fiber-customers-${stamp}.csv`, csv);

        // Standalone HTML (.html)
        const html = exportRowsToHtml(filteredRows, mapping, 'Fiber Customer Map');
        zip.file(`fiber-customers-${stamp}.html`, html);
      }

      if (manual.length + imported.length > 0) {
        const json = serializeShareBundleJson(manual, imported);
        zip.file(`fiber-customers-backup-${stamp}.json`, json);
      }

      const readme = [
        'Fiber Customer Map — Export Package',
        `Generated: ${new Date().toLocaleString()}`,
        `Filtered customers (Excel / CSV / HTML): ${filteredRows.length.toLocaleString()}`,
        `Total backup customers (JSON): ${(manual.length + imported.length).toLocaleString()}`,
        '',
        'Included files:',
        `- fiber-customers-${stamp}.xlsx   Excel spreadsheet`,
        `- fiber-customers-${stamp}.csv    CSV spreadsheet`,
        `- fiber-customers-${stamp}.html   Standalone HTML report (open in any browser, print/PDF, offline GPS plot)`,
        `- fiber-customers-backup-${stamp}.json  Full dashboard backup (re-import via Share/Load Excel)`,
      ].join('\r\n');
      zip.file('README.txt', readme);

      const blob = await zip.generateAsync({ type: 'blob' });
      const zipName = `fiber-customers-all-files-${stamp}.zip`;
      downloadBlob(zipName, blob, 'application/zip');
      showNote(`Downloaded ${zipName} (Excel, CSV, HTML & JSON).`);
    } catch {
      showNote('Could not create ZIP archive. Please download files individually.');
    } finally {
      setDownloadingAll(false);
    }
  };

  const hasSavedData = manualCustomers.length > 0 || importedCustomers.length > 0;

  return (
    <>
      {gmpQuotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div
        className={`min-h-screen w-full px-3 py-3 pb-6 sm:px-5 sm:py-4 ${
          isDraggingFile ? 'outline-2 outline-offset-[-6px] outline-dashed outline-[var(--accent)]' : ''
        }`}
      >
        <div className="flex w-full flex-col gap-3.5">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-head text-2xl font-bold tracking-tight text-[var(--fg)] text-balance">
              Fiber Customer Map
            </h1>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {isSample && <span>Example dataset · </span>}
              {subtitle}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--muted)]">
              <span>
                {!storageReady
                  ? 'Loading saved customers...'
                  : serverOnline
                  ? 'Saved on this computer & synced live.'
                  : 'Saved on this computer local disk.'}
              </span>
              {lastSavedAt && storageReady && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setLocalDiskOpen((v) => !v)}
                    className="cursor-pointer hover:text-[var(--fg)] hover:underline underline-offset-2"
                  >
                    Disk saved {lastSavedAt}
                    {diskHandle && diskPermission === 'granted' ? ` (${diskHandle.name})` : ''}
                  </button>
                </>
              )}
              {statusNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--accent)]">{statusNote}</span>
                </>
              )}
              {migrationUndo && (
                <button
                  type="button"
                  onClick={handleUndoMigration}
                  className="cursor-pointer font-medium text-[var(--fg)] underline underline-offset-2 hover:text-[var(--accent)]"
                >
                  Undo migration
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {workbook && workbook.SheetNames.length > 1 && (
              <div className="flex items-center gap-2">
                <label htmlFor="sheet-select" className="text-xs text-[var(--muted)]">
                  Sheet
                </label>
                <select
                  id="sheet-select"
                  value={sheetSelection}
                  onChange={(e) => loadSheetFromWorkbook(workbook, e.target.value)}
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-sm text-[var(--fg)]"
                >
                  <option value="__all">All sheets</option>
                  {workbook.SheetNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!hasSavedData && !isPreview && !isSample && (
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                Load example data
              </button>
            )}

            {allRows.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMigrationOpen((o) => !o);
                  if (formOpen) closeForm();
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  migrationOpen
                    ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                    : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
                }`}
              >
                <ArrowRightLeft className="h-4 w-4" />
                Migrate Active → FTTH
              </button>
            )}

            <button
              type="button"
              onClick={() => setLocalDiskOpen((d) => !d)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                localDiskOpen
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
              }`}
            >
              <HardDrive className="h-4 w-4" />
              Local disk
            </button>

            <button
              type="button"
              onClick={() => setShareOpen((s) => !s)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                shareOpen
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] hover:bg-[var(--surface2)]'
              }`}
            >
              <Share2 className="h-4 w-4" />
              Share all data
            </button>

            <button
              type="button"
              onClick={() => {
                setMigrationOpen(false);
                handleOpenAddForm();
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
            >
              <Plus className="h-4 w-4" />
              Add customer
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-sm font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
            >
              <Upload className="h-4 w-4" />
              Load Excel file
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm,.csv,.json"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              title={isFullscreen ? 'Exit full screen' : 'Full screen'}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] transition-colors hover:bg-[var(--surface2)]"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] transition-colors hover:bg-[var(--surface2)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Reconnect Linked Local Disk File Prompt (after PC/Browser restart) */}
        {diskHandle && diskPermission === 'prompt' && (
          <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[var(--fg)]">
                Your computer disk file{' '}
                <strong className="font-mono-num">{diskHandle.name}</strong> was linked previously.
                Reconnect to sync and continue auto-saving every new entry to disk.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleReconnectDiskFile}
                  className="cursor-pointer rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
                >
                  Reconnect {diskHandle.name}
                </button>
                <button
                  type="button"
                  onClick={handleUnlinkDiskFile}
                  className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Computer Local Disk Storage Panel */}
        <LocalDiskPanel
          open={localDiskOpen}
          totalCount={allRows.length}
          persistentGranted={persistentGranted}
          lastSavedAt={lastSavedAt}
          diskFileName={diskHandle?.name ?? null}
          diskPermission={diskPermission}
          pickerBlocked={pickerBlocked}
          onLinkSaveFile={handleLinkSaveDiskFile}
          onOpenDiskFile={handleOpenDiskFile}
          onReconnectDiskFile={handleReconnectDiskFile}
          onSyncDiskNow={handleSyncDiskNow}
          onUnlinkDiskFile={handleUnlinkDiskFile}
          onDownloadBackup={handleDownloadShareFile}
          onRestoreBackupFile={handleImportShareFile}
          onClose={() => setLocalDiskOpen(false)}
        />

        {/* Share All Customer Data Panel */}
        <SharePanel
          open={shareOpen}
          totalCount={allRows.length}
          manualCount={manualCustomers.length}
          importedCount={isPreview ? 0 : importedCustomers.length}
          unsavedPreviewCount={previewRecords.length}
          serverOnline={serverOnline}
          copiedMode={copiedShareMode}
          generatedLink={generatedShareLink}
          onCopyGeneratedLink={handleCopyGeneratedLink}
          onSaveUnsavedFirst={handleSaveUnsavedToLive}
          onCopyLiveLink={handleCopyLiveShareLink}
          onCopyShortShareLink={handleCopyShortShareLink}
          onCopySnapshotLink={handleCopySnapshotLink}
          onDownloadShareFile={handleDownloadShareFile}
          onImportShareFile={handleImportShareFile}
          onClose={() => setShareOpen(false)}
        />

        {/* Incoming Share Link Prompt */}
        {incomingShare && (
          <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[var(--fg)]">
                This shared link includes{' '}
                <strong className="tabular-nums">
                  {(incomingShare.manual.length + incomingShare.imported.length).toLocaleString()}
                </strong>{' '}
                customer entries.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyIncomingShare('merge')}
                  className="cursor-pointer rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
                >
                  Add to dashboard
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyIncomingShare('replace')}
                  className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
                >
                  Replace current entries
                </button>
                <button
                  type="button"
                  onClick={handleDismissIncomingShare}
                  className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Excel Import Preview Banner */}
        {isPreview && previewRecords.length > 0 && (
          <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-[var(--fg)]">
                Preview: <strong className="tabular-nums">{previewRecords.length.toLocaleString()}</strong>{' '}
                customers from your Excel file. They are not saved yet.
                {importedCustomers.length > 0 && (
                  <span className="text-[var(--muted)]">
                    {' '}
                    Saving replaces the {importedCustomers.length.toLocaleString()} customers saved
                    from an earlier Excel file.
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveImportToBrowser}
                  className="cursor-pointer rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-sm font-semibold text-[var(--accent-ink)] whitespace-nowrap transition-opacity hover:opacity-90"
                >
                  {confirmReplaceImport
                    ? `Replace ${importedCustomers.length.toLocaleString()} saved customers?`
                    : 'Save to shared dashboard'}
                </button>
                <button
                  type="button"
                  onClick={handleDiscardPreview}
                  className="cursor-pointer rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium text-[var(--fg)] whitespace-nowrap transition-colors hover:bg-[var(--surface2)]"
                >
                  Discard preview
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Add / Edit Form Panel */}
        <CustomerFormPanel
          open={formOpen}
          editingCustomer={editingCustomer}
          allRows={allRows}
          pickTarget={pickTarget}
          pickedCoords={pickedFromMap}
          pickedDsBoxCoords={pickedDsBoxFromMap}
          onTogglePick={(target) => {
            setPickTarget((prev) => {
              const next = prev === target ? null : target;
              if (next) {
                setTimeout(() => {
                  mapWorkspaceRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                }, 40);
              }
              return next;
            });
          }}
          onPinPreviewChange={setPinCoords}
          onDsBoxPinPreviewChange={setDsBoxPinCoords}
          onSave={handleSaveCustomer}
          onClose={closeForm}
        />

        {/* Active -> FTTH Migration Panel */}
        <MigrationPanel
          open={migrationOpen}
          allRows={allRows}
          filteredRows={filteredRows}
          checkedUids={checkedUids}
          onMigrate={handleMigrateCustomers}
          onClose={() => setMigrationOpen(false)}
        />

        {/* Filters & Column Mapping */}
        <FilterToolbar
          allRows={allRows}
          filters={filters}
          headers={headers}
          mapping={mapping}
          onFilterChange={handleFilterChange}
          onResetFilters={handleResetFilters}
          onMappingChange={handleMappingChange}
        />

        {/* Summary KPI Cards */}
        <KpiStrip filteredRows={filteredRows} totalRowsCount={allRows.length} />

        {/* Main Workspace: Interactive Map + Branch Breakdown & Selected Detail */}
        <div
          ref={mapWorkspaceRef}
          className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(340px,1fr)]"
        >
          <CustomerMapCanvas
            rows={filteredRows}
            allRowsCount={allRows.length}
            selectedUid={selectedUid}
            selectedCustomer={selectedCustomer}
            pickTarget={pickTarget}
            pin={pinCoords}
            dsBoxPin={dsBoxPinCoords}
            fitTrigger={fitTrigger}
            centerTrigger={centerTrigger}
            theme={theme}
            onSelectCustomer={(uid) => setSelectedUid(uid)}
            onPickLocation={(lat, lng) => {
              if (pickTarget === 'dsBox') {
                setDsBoxPinCoords({ lat, lng });
                setPickedDsBoxFromMap({ lat, lng });
              } else {
                setPinCoords({ lat, lng });
                setPickedFromMap({ lat, lng });
              }
              setPickTarget(null);
            }}
          />

          <div className="flex min-w-0 flex-col gap-4">
            <BranchBreakdown
              rows={filteredRows}
              activeBranch={filters.branch}
              onToggleBranch={handleToggleBranch}
            />
            <CustomerDetailPanel
              customer={selectedCustomer}
              onEdit={handleStartEdit}
              onDelete={handleDeleteCustomer}
              onMigrateOne={handleMigrateSingle}
            />
          </div>
        </div>

        {/* Customer List Table */}
        <CustomerTable
          rows={filteredRows}
          allRows={allRows}
          mapping={mapping}
          selectedUid={selectedUid}
          checkedUids={checkedUids}
          sort={sort}
          limit={limit}
          onSort={handleSort}
          onShowMore={() => setLimit((l) => l + 200)}
          onSelectRow={(uid) => {
            setSelectedUid(uid);
            setCenterTrigger((prev) => ({ uid, seq: (prev?.seq ?? 0) + 1 }));
          }}
          onToggleCheckRow={handleToggleCheckRow}
          onToggleCheckAllVisible={handleToggleCheckAllVisible}
          onOpenMigrationForChecked={() => {
            if (formOpen) closeForm();
            setMigrationOpen(true);
          }}
          onEditRow={handleStartEdit}
          onDeleteRow={handleDeleteCustomer}
          onExportExcel={handleExportExcel}
          onExportCsv={handleExportCsv}
          onExportHtml={handleExportHtml}
          onExportJson={handleDownloadShareFile}
          onExportAllFiles={handleExportAllFiles}
          downloadingAll={downloadingAll}
        />
      </div>
    </div>
    </>
  );
}
