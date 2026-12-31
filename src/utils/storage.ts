import { StoredCustomer } from '../types/customer';

const DB_NAME = 'fiber_customer_map_db';
const DB_VERSION = 1;
const STORE_NAME = 'datasets';
const MANUAL_KEY = 'manual_customers';
const IMPORTED_KEY = 'imported_customers';
const DELETED_KEY = 'deleted_customer_ids';
const UPDATED_KEY = 'local_updated_at';
const LEGACY_LS_KEY = 'fiber-customer-map-local-v1';
const THEME_KEY = 'fiber-customer-map-theme';
const OPFS_FILE_NAME = 'fiber-customers-local-disk.json';

let cachedDeletedIds: string[] | null = null;

interface DiskSnapshot {
  version: 1;
  updatedAt: string;
  manual: StoredCustomer[];
  imported: StoredCustomer[];
  deletedIds?: string[];
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function idbGetValue<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSetValue<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function idbDeleteValue(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore delete failure
  }
}

function lsGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`fcm_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function lsSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(`fcm_${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors for very large datasets
  }
}

async function idbGet<T>(key: string): Promise<T | null> {
  const val = await idbGetValue<T>(key);
  if (val !== null) return val;
  return lsGet<T>(key);
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  lsSet(key, value);
  try {
    await idbSetValue(key, value);
  } catch {
    // Ignore IDB failure if localStorage succeeded
  }
}

async function readFromOpfs(): Promise<DiskSnapshot | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(OPFS_FILE_NAME);
    const file = await handle.getFile();
    const text = await file.text();
    const parsed = JSON.parse(text) as Partial<DiskSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      manual: Array.isArray(parsed.manual) ? parsed.manual : [],
      imported: Array.isArray(parsed.imported) ? parsed.imported : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
    };
  } catch {
    return null;
  }
}

async function writeToOpfs(snapshot: DiskSnapshot): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return false;
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(OPFS_FILE_NAME, { create: true });
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(snapshot));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage) return false;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) {
      return true;
    }
    if (navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore permission error
  }
  return false;
}

export async function loadPersistedData(): Promise<{
  manual: StoredCustomer[];
  imported: StoredCustomer[];
  deletedIds: string[];
  updatedAt: string;
}> {
  const [idbManual, idbImported, idbDeleted, idbUpdated, opfs] = await Promise.all([
    idbGet<StoredCustomer[]>(MANUAL_KEY),
    idbGet<StoredCustomer[]>(IMPORTED_KEY),
    idbGet<string[]>(DELETED_KEY),
    idbGet<string>(UPDATED_KEY),
    readFromOpfs(),
  ]);

  let manual = Array.isArray(idbManual) ? idbManual : [];
  let imported = Array.isArray(idbImported) ? idbImported : [];
  let deletedIds = Array.isArray(idbDeleted) ? idbDeleted : [];
  let updatedAt = typeof idbUpdated === 'string' ? idbUpdated : '';

  // Recover from OPFS if IndexedDB/localStorage was empty or OPFS is newer
  if (opfs) {
    const idbEmpty = manual.length === 0 && imported.length === 0;
    const opfsHasData = opfs.manual.length > 0 || opfs.imported.length > 0;
    if ((idbEmpty && opfsHasData) || (opfs.updatedAt && (!updatedAt || opfs.updatedAt > updatedAt))) {
      manual = opfs.manual;
      imported = opfs.imported;
      deletedIds = opfs.deletedIds ?? deletedIds;
      updatedAt = opfs.updatedAt;
      await Promise.all([
        idbSet(MANUAL_KEY, manual),
        idbSet(IMPORTED_KEY, imported),
        idbSet(DELETED_KEY, deletedIds),
        idbSet(UPDATED_KEY, updatedAt),
      ]);
    }
  }

  // Migrate any legacy entries from fiber-customer-map-local-v1
  try {
    const legacyRaw = localStorage.getItem(LEGACY_LS_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const migrated: StoredCustomer[] = parsed.map((m, idx) => ({
          id: m.docId || `legacy-${Date.now()}-${idx}`,
          cid: m.cid || '',
          name: m.name || '',
          phone: m.phone || '',
          address: m.address || '',
          branch: m.branch || '',
          area: m.area || '',
          olt: m.olt || '',
          sw: m.sw || '',
          cat: m.cat || '',
          type: m.type || 'FTTH',
          status: m.status || 'Active',
          plan: m.plan || '',
          lat: typeof m.lat === 'number' ? m.lat : null,
          lng: typeof m.lng === 'number' ? m.lng : null,
          createdAt: m.createdAt,
          extra: m.extra,
        }));
        manual = [...manual, ...migrated];
        await idbSet(MANUAL_KEY, manual);
        localStorage.removeItem(LEGACY_LS_KEY);
      }
    }
  } catch {
    // Ignore legacy migration errors
  }

  return { manual, imported, deletedIds, updatedAt };
}

async function persistSnapshotBundle(
  manual: StoredCustomer[],
  imported: StoredCustomer[],
  deletedIds?: string[]
): Promise<string> {
  const now = new Date().toISOString();
  const nextDeleted =
    deletedIds ??
    cachedDeletedIds ??
    (await idbGet<string[]>(DELETED_KEY)) ??
    [];
  cachedDeletedIds = nextDeleted;
  await Promise.all([
    idbSet(MANUAL_KEY, manual),
    idbSet(IMPORTED_KEY, imported),
    idbSet(DELETED_KEY, nextDeleted),
    idbSet(UPDATED_KEY, now),
    writeToOpfs({
      version: 1,
      updatedAt: now,
      manual,
      imported,
      deletedIds: nextDeleted,
    }),
  ]);
  return now;
}

export async function saveManualCustomers(manual: StoredCustomer[]): Promise<void> {
  const imported = (await idbGet<StoredCustomer[]>(IMPORTED_KEY)) ?? [];
  await persistSnapshotBundle(manual, imported);
}

export async function saveImportedCustomers(imported: StoredCustomer[]): Promise<void> {
  const manual = (await idbGet<StoredCustomer[]>(MANUAL_KEY)) ?? [];
  await persistSnapshotBundle(manual, imported);
}

export async function saveAllCustomersToLocalDisk(
  manual: StoredCustomer[],
  imported: StoredCustomer[],
  deletedIds?: string[]
): Promise<string> {
  return persistSnapshotBundle(manual, imported, deletedIds);
}

export async function recordDeletedCustomerId(id: string): Promise<string[]> {
  const curr =
    cachedDeletedIds ?? (await idbGet<string[]>(DELETED_KEY)) ?? [];
  if (curr.includes(id)) return curr;
  const next = [...curr.slice(-499), id];
  cachedDeletedIds = next;
  await idbSet(DELETED_KEY, next);
  return next;
}

export async function clearDeletedCustomerIds(ids: string[]): Promise<string[]> {
  const curr =
    cachedDeletedIds ?? (await idbGet<string[]>(DELETED_KEY)) ?? [];
  const remove = new Set(ids);
  const next = curr.filter((id) => !remove.has(id));
  cachedDeletedIds = next;
  await idbSet(DELETED_KEY, next);
  return next;
}

export function getSavedTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Default light
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
