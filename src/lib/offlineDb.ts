import { openDB, type DBSchema } from 'idb';

export type OutboxEntityType =
  | 'VISITOR'
  | 'MAINTENANCE'
  | 'EXPENSE'
  | 'ATTENDANCE'
  | 'ROOM'
  | 'BED'
  | 'BED_ALLOCATION'
  | 'RESIDENT'
  | 'ADMISSION';

export interface OutboxMutation {
  id: string;
  idempotencyKey: string;
  entityType: OutboxEntityType;
  operation: 'CREATE' | 'UPDATE';
  expectedVersion: number;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'PENDING' | 'CONFLICT' | 'FAILED';
  errorMessage?: string;
}

export interface OfflineAuthUserPayload {
  id: string;
  name: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  roleName: string;
  roleLabel: string;
  permissions: string[];
  organizationId: string;
  hostelId: string;
  hostelIds: string[];
  hostelName: string;
  hostelLocation: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  deviceId: string;
}

export interface OfflineAuthProfileRecord {
  identifierKey: string;
  userId: string;
  deviceId: string;
  saltHex: string;
  ivHex: string;
  ciphertextHex: string;
  offlineExpiresAt: number;
  enrolledAt: string;
  userSummary: {
    id: string;
    name: string;
    role: string;
    roleLabel: string;
    hostelName: string;
  };
}

interface HmsOfflineDB extends DBSchema {
  cachedQueries: {
    key: string;
    value: {
      cacheKey: string;
      data: unknown;
      updatedAt: string;
    };
  };
  syncOutbox: {
    key: string;
    value: OutboxMutation;
  };
  syncMeta: {
    key: string;
    value: {
      key: string;
      value: string;
    };
  };
  offlineAuthProfiles: {
    key: string;
    value: OfflineAuthProfileRecord;
  };
}

const DB_NAME = 'sri_srinivasa_hms_offline';
const DB_VERSION = 2;
const OFFLINE_TRUST_TTL_MS = 72 * 60 * 60 * 1000;
const DEVICE_ID_STORAGE_KEY = 'hms_trusted_device_id';

async function getDb() {
  return openDB<HmsOfflineDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('cachedQueries')) {
        db.createObjectStore('cachedQueries', { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains('syncOutbox')) {
        db.createObjectStore('syncOutbox', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('syncMeta')) {
        db.createObjectStore('syncMeta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('offlineAuthProfiles')) {
        db.createObjectStore('offlineAuthProfiles', { keyPath: 'identifierKey' });
      }
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function normalizeIdentifierKey(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[\s\-+()]/g, '');
  if (digits.startsWith('91') && digits.length === 12 && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (/^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  return trimmed.toLowerCase();
}

async function deriveOfflineAesKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function getClientDeviceId(): string {
  if (typeof window === 'undefined') return 'server-ssr-device';
  try {
    let existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!existing || existing.length < 8) {
      existing = `dev-${crypto.randomUUID()}`;
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return 'ephemeral-web-device';
  }
}

export function getClientDeviceMetadata(): {
  deviceId: string;
  deviceName: string;
  deviceType: 'WINDOWS_DESKTOP' | 'ANDROID_PWA' | 'WEB';
} {
  const deviceId = getClientDeviceId();
  if (typeof navigator === 'undefined') {
    return { deviceId, deviceName: 'Web Terminal', deviceType: 'WEB' };
  }
  const ua = navigator.userAgent || '';
  const isElectron = ua.includes('Electron');
  const isStandalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isAndroid = /Android/i.test(ua);

  const deviceType: 'WINDOWS_DESKTOP' | 'ANDROID_PWA' | 'WEB' = isElectron
    ? 'WINDOWS_DESKTOP'
    : isAndroid || isStandalone
    ? 'ANDROID_PWA'
    : 'WEB';

  const deviceName =
    deviceType === 'WINDOWS_DESKTOP'
      ? 'Windows Desktop Software'
      : deviceType === 'ANDROID_PWA'
      ? 'Android Installable PWA'
      : /Windows/i.test(ua)
      ? 'Windows Web Browser'
      : /Mac/i.test(ua)
      ? 'macOS Web Browser'
      : 'Web Console Browser';

  return { deviceId, deviceName, deviceType };
}

export async function enrollOfflineTrustedProfile(
  password: string,
  user: OfflineAuthUserPayload
): Promise<void> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return;
  try {
    const db = await getDb();
    const keys = Array.from(
      new Set(
        [user.email ? normalizeIdentifierKey(user.email) : '', user.phone ? normalizeIdentifierKey(user.phone) : ''].filter(
          Boolean
        )
      )
    );
    const enc = new TextEncoder();
    const payloadBytes = enc.encode(
      JSON.stringify({
        user,
        deviceId: user.deviceId || getClientDeviceId(),
        enrolledAt: new Date().toISOString(),
      })
    );
    const expiresAt = Date.now() + OFFLINE_TRUST_TTL_MS;

    for (const identifierKey of keys) {
      const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
      const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
      const aesKey = await deriveOfflineAesKey(password, salt);
      const cipherBuffer = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        payloadBytes
      );

      await db.put('offlineAuthProfiles', {
        identifierKey,
        userId: user.id,
        deviceId: user.deviceId || getClientDeviceId(),
        saltHex: bytesToHex(salt),
        ivHex: bytesToHex(iv),
        ciphertextHex: bytesToHex(new Uint8Array(cipherBuffer)),
        offlineExpiresAt: expiresAt,
        enrolledAt: new Date().toISOString(),
        userSummary: {
          id: user.id,
          name: user.name || user.fullName,
          role: user.role,
          roleLabel: user.roleLabel || user.role,
          hostelName: user.hostelName,
        },
      });
    }
  } catch {
    // Ignore IndexedDB unavailability
  }
}

export async function verifyOfflineCredentials(
  identifier: string,
  password: string
): Promise<{ user: OfflineAuthUserPayload; deviceId: string; offlineExpiresAt: number }> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Secure Web Crypto API is unavailable for offline verification.');
  }
  const db = await getDb();
  const key = normalizeIdentifierKey(identifier);
  const record = await db.get('offlineAuthProfiles', key);

  if (!record) {
    throw new Error(
      'No trusted offline profile exists on this device for that email or mobile number. Sign in online first.'
    );
  }

  if (Date.now() > record.offlineExpiresAt) {
    await revokeOfflineProfile(record.userId);
    throw new Error(
      'Offline trusted access window (72h) has expired. Reconnect to internet to authenticate.'
    );
  }

  try {
    const salt = hexToBytes(record.saltHex);
    const iv = hexToBytes(record.ivHex);
    const ciphertext = hexToBytes(record.ciphertextHex);
    const aesKey = await deriveOfflineAesKey(password, salt);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      ciphertext
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuffer)) as {
      user: OfflineAuthUserPayload;
      deviceId: string;
    };
    return {
      user: parsed.user,
      deviceId: parsed.deviceId,
      offlineExpiresAt: record.offlineExpiresAt,
    };
  } catch {
    throw new Error('Invalid password for offline trusted profile.');
  }
}

export async function listOfflineTrustedProfiles(): Promise<OfflineAuthProfileRecord[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('offlineAuthProfiles');
    const byUser = new Map<string, OfflineAuthProfileRecord>();
    for (const item of all) {
      if (Date.now() <= item.offlineExpiresAt && !byUser.has(item.userId)) {
        byUser.set(item.userId, item);
      }
    }
    return Array.from(byUser.values());
  } catch {
    return [];
  }
}

export async function revokeOfflineProfile(userId?: string): Promise<void> {
  try {
    const db = await getDb();
    if (!userId) {
      await db.clear('offlineAuthProfiles');
      return;
    }
    const all = await db.getAll('offlineAuthProfiles');
    for (const item of all) {
      if (item.userId === userId) {
        await db.delete('offlineAuthProfiles', item.identifierKey);
      }
    }
  } catch {
    // noop
  }
}

export async function cacheApiResponse(cacheKey: string, data: unknown): Promise<void> {
  try {
    const db = await getDb();
    const now = new Date().toISOString();
    await db.put('cachedQueries', { cacheKey, data, updatedAt: now });
    await db.put('syncMeta', { key: 'lastSyncAt', value: now });
  } catch {
    // Ignore IndexedDB quota/private browsing errors
  }
}

export async function readCachedApiResponse<T>(
  cacheKey: string
): Promise<{ data: T; updatedAt: string } | null> {
  try {
    const db = await getDb();
    const entry = await db.get('cachedQueries', cacheKey);
    if (!entry) return null;
    return { data: entry.data as T, updatedAt: entry.updatedAt };
  } catch {
    return null;
  }
}

export async function queueOfflineMutation(
  input: Omit<OutboxMutation, 'id' | 'idempotencyKey' | 'createdAt' | 'status'>
): Promise<OutboxMutation> {
  const db = await getDb();
  const item: OutboxMutation = {
    id: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: 'PENDING',
    ...input,
  };
  await db.put('syncOutbox', item);
  return item;
}

export async function listPendingOutbox(): Promise<OutboxMutation[]> {
  try {
    const db = await getDb();
    return await db.getAll('syncOutbox');
  } catch {
    return [];
  }
}

export async function removeOutboxItem(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('syncOutbox', id);
}

export async function markOutboxConflict(id: string, message: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get('syncOutbox', id);
  if (!existing) return;
  existing.status = 'CONFLICT';
  existing.errorMessage = message;
  await db.put('syncOutbox', existing);
}

export async function listProvisionalAllocations(): Promise<OutboxMutation[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('syncOutbox');
    return all.filter((item) => item.entityType === 'BED_ALLOCATION');
  } catch {
    return [];
  }
}

export async function listProvisionalAdmissions(): Promise<OutboxMutation[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('syncOutbox');
    return all.filter((item) => item.entityType === 'RESIDENT' || item.entityType === 'ADMISSION');
  } catch {
    return [];
  }
}

export async function listOutboxConflicts(): Promise<OutboxMutation[]> {
  try {
    const db = await getDb();
    const all = await db.getAll('syncOutbox');
    return all.filter((item) => item.status === 'CONFLICT' || item.status === 'FAILED');
  } catch {
    return [];
  }
}

export async function resolveOutboxConflict(id: string): Promise<void> {
  await removeOutboxItem(id);
}

export async function getSyncMetadata(): Promise<{
  lastSyncAt: string | null;
  pendingCount: number;
  conflictCount: number;
}> {
  try {
    const db = await getDb();
    const [lastSync, outbox] = await Promise.all([
      db.get('syncMeta', 'lastSyncAt'),
      db.getAll('syncOutbox'),
    ]);
    return {
      lastSyncAt: lastSync?.value ?? null,
      pendingCount: outbox.filter((o) => o.status === 'PENDING').length,
      conflictCount: outbox.filter((o) => o.status === 'CONFLICT').length,
    };
  } catch {
    return { lastSyncAt: null, pendingCount: 0, conflictCount: 0 };
  }
}

export async function setLastSyncTimestamp(ts: string): Promise<void> {
  try {
    const db = await getDb();
    await db.put('syncMeta', { key: 'lastSyncAt', value: ts });
  } catch {
    // noop
  }
}
