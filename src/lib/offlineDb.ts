import { openDB, type DBSchema } from 'idb';

export interface OutboxMutation {
  id: string;
  idempotencyKey: string;
  entityType: 'VISITOR' | 'MAINTENANCE' | 'EXPENSE' | 'ATTENDANCE';
  operation: 'CREATE' | 'UPDATE';
  expectedVersion: number;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'PENDING' | 'CONFLICT' | 'FAILED';
  errorMessage?: string;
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
}

const DB_NAME = 'sri_srinivasa_hms_offline';
const DB_VERSION = 1;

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
    },
  });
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
