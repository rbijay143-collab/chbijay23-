import { StoredCustomer } from '../types/customer';

export interface SharePayload {
  v: 1;
  manual: StoredCustomer[];
  imported: StoredCustomer[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressText(text: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') {
    return encoded;
  }
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  await writer.write(encoded);
  await writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function decompressBytes(bytes: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(bytes));
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(buf);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

export async function buildShareSnapshotUrl(
  baseUrl: string,
  manual: StoredCustomer[],
  imported: StoredCustomer[]
): Promise<string> {
  const payload: SharePayload = { v: 1, manual, imported };
  const json = JSON.stringify(payload);
  const compressed = await compressText(json);
  const prefix = typeof CompressionStream === 'undefined' ? 'raw:' : 'z:';
  const encoded = prefix + bytesToBase64Url(compressed);
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#share=${encoded}`;
}

export async function parseShareSnapshotFromHash(
  hash: string
): Promise<SharePayload | null> {
  if (!hash || !hash.includes('share=')) return null;
  const match = hash.match(/share=([^&]+)/);
  if (!match) return null;
  const token = decodeURIComponent(match[1]);

  let jsonText = '';
  if (token.startsWith('z:')) {
    const bytes = base64UrlToBytes(token.slice(2));
    jsonText = await decompressBytes(bytes);
  } else if (token.startsWith('raw:')) {
    const bytes = base64UrlToBytes(token.slice(4));
    jsonText = new TextDecoder().decode(bytes);
  } else {
    const bytes = base64UrlToBytes(token);
    jsonText = await decompressBytes(bytes);
  }

  const parsed = JSON.parse(jsonText) as Partial<SharePayload>;
  if (!parsed || typeof parsed !== 'object') return null;
  return {
    v: 1,
    manual: Array.isArray(parsed.manual) ? parsed.manual : [],
    imported: Array.isArray(parsed.imported) ? parsed.imported : [],
  };
}

export function serializeShareBundleJson(
  manual: StoredCustomer[],
  imported: StoredCustomer[]
): string {
  const payload: SharePayload = { v: 1, manual, imported };
  return JSON.stringify(payload, null, 2);
}

export function parseShareBundleJson(text: string): SharePayload | null {
  try {
    const parsed = JSON.parse(text) as Partial<SharePayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.manual) && !Array.isArray(parsed.imported)) return null;
    return {
      v: 1,
      manual: Array.isArray(parsed.manual) ? parsed.manual : [],
      imported: Array.isArray(parsed.imported) ? parsed.imported : [],
    };
  } catch {
    return null;
  }
}
