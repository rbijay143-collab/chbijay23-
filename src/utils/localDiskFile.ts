import { StoredCustomer } from '../types/customer';
import { parseShareBundleJson, serializeShareBundleJson } from './shareLink';
import { idbDeleteValue, idbGetValue, idbSetValue } from './storage';

const DISK_HANDLE_KEY = 'local_disk_file_handle';

type PermissionState = 'granted' | 'denied' | 'prompt';

export interface DiskFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface WindowWithPickers {
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<DiskFileHandle>;
  showOpenFilePicker?: (opts?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<DiskFileHandle[]>;
}

export function supportsFileSystemPicker(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as WindowWithPickers;
  return typeof w.showSaveFilePicker === 'function';
}

export async function getSavedDiskHandle(): Promise<DiskFileHandle | null> {
  return idbGetValue<DiskFileHandle>(DISK_HANDLE_KEY);
}

export async function saveDiskHandle(handle: DiskFileHandle): Promise<void> {
  try {
    await idbSetValue(DISK_HANDLE_KEY, handle);
  } catch {
    // Ignore IDB failure
  }
}

export async function clearSavedDiskHandle(): Promise<void> {
  await idbDeleteValue(DISK_HANDLE_KEY);
}

export async function checkDiskPermission(
  handle: DiskFileHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<PermissionState> {
  try {
    if (typeof handle.queryPermission === 'function') {
      return await handle.queryPermission({ mode });
    }
    return 'granted';
  } catch {
    return 'prompt';
  }
}

export async function requestDiskPermission(
  handle: DiskFileHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  try {
    if (typeof handle.requestPermission === 'function') {
      const res = await handle.requestPermission({ mode });
      return res === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function pickSaveDiskFile(): Promise<
  | { status: 'ok'; handle: DiskFileHandle }
  | { status: 'blocked' }
  | { status: 'cancelled' }
> {
  const w = window as unknown as WindowWithPickers;
  if (typeof w.showSaveFilePicker !== 'function') {
    return { status: 'blocked' };
  }
  try {
    const handle = await w.showSaveFilePicker({
      suggestedName: 'fiber-customers-database.json',
      types: [
        {
          description: 'Fiber Customer Database (JSON)',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
    await saveDiskHandle(handle);
    return { status: 'ok', handle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return { status: 'blocked' };
    }
    return { status: 'blocked' };
  }
}

export async function pickOpenDiskFile(): Promise<
  | {
      status: 'ok';
      handle: DiskFileHandle;
      manual: StoredCustomer[];
      imported: StoredCustomer[];
    }
  | { status: 'blocked' }
  | { status: 'cancelled' }
  | { status: 'invalid' }
> {
  const w = window as unknown as WindowWithPickers;
  if (typeof w.showOpenFilePicker !== 'function') {
    return { status: 'blocked' };
  }
  try {
    const handles = await w.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: 'Fiber Customer Database (JSON)',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
    const handle = handles[0];
    if (!handle) return { status: 'cancelled' };
    const data = await readDiskFile(handle);
    if (!data) return { status: 'invalid' };
    await saveDiskHandle(handle);
    return {
      status: 'ok',
      handle,
      manual: data.manual,
      imported: data.imported,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return { status: 'blocked' };
    }
    return { status: 'blocked' };
  }
}

export async function readDiskFile(
  handle: DiskFileHandle
): Promise<{ manual: StoredCustomer[]; imported: StoredCustomer[] } | null> {
  try {
    const file = await handle.getFile();
    const text = await file.text();
    const parsed = parseShareBundleJson(text);
    if (!parsed) return null;
    return {
      manual: parsed.manual,
      imported: parsed.imported,
    };
  } catch {
    return null;
  }
}

export async function writeDiskFile(
  handle: DiskFileHandle,
  manual: StoredCustomer[],
  imported: StoredCustomer[]
): Promise<boolean> {
  try {
    const perm = await checkDiskPermission(handle, 'readwrite');
    if (perm !== 'granted') return false;
    const writable = await handle.createWritable();
    await writable.write(serializeShareBundleJson(manual, imported));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}
