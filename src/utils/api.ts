import { StoredCustomer } from '../types/customer';

export interface SharedStoreResponse {
  version: number;
  updatedAt: string;
  manual: StoredCustomer[];
  imported: StoredCustomer[];
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchSharedCustomers(): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>('/api/customers');
}

export async function syncAllToServer(
  manual: StoredCustomer[],
  imported: StoredCustomer[]
): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>('/api/customers/sync', {
    method: 'PUT',
    body: JSON.stringify({ manual, imported }),
  });
}

export async function addManualCustomerOnServer(
  customer: StoredCustomer
): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>('/api/customers/manual', {
    method: 'POST',
    body: JSON.stringify(customer),
  });
}

export async function updateManualCustomerOnServer(
  id: string,
  patch: Partial<StoredCustomer>
): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>(`/api/customers/manual/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function deleteManualCustomerOnServer(id: string): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>(`/api/customers/manual/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function replaceImportedOnServer(
  items: StoredCustomer[]
): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>('/api/customers/imported', {
    method: 'PUT',
    body: JSON.stringify({ items }),
  });
}

export async function updateImportedCustomerOnServer(
  id: string,
  patch: Partial<StoredCustomer>
): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>(`/api/customers/imported/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function deleteImportedCustomerOnServer(id: string): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>(`/api/customers/imported/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function migrateCustomersOnServer(payload: {
  manualIds: string[];
  importedIds: string[];
  migrationDate: string;
  targetOlt: string;
  newPlan: string;
}): Promise<SharedStoreResponse> {
  return requestJson<SharedStoreResponse>('/api/customers/migrate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createServerShareSnapshot(
  manual: StoredCustomer[],
  imported: StoredCustomer[]
): Promise<{ id: string; count: number }> {
  return requestJson<{ id: string; count: number }>('/api/shares', {
    method: 'POST',
    body: JSON.stringify({ manual, imported }),
  });
}

export async function fetchServerShareSnapshot(
  id: string
): Promise<{ manual: StoredCustomer[]; imported: StoredCustomer[] }> {
  return requestJson<{ manual: StoredCustomer[]; imported: StoredCustomer[] }>(
    `/api/shares/${encodeURIComponent(id)}`
  );
}
