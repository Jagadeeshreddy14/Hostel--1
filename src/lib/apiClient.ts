import {
  cacheApiResponse,
  listPendingOutbox,
  markOutboxConflict,
  queueOfflineMutation,
  readCachedApiResponse,
  removeOutboxItem,
  setLastSyncTimestamp,
} from './offlineDb';

let memoryAccessToken: string | null = null;
let memoryHostelId: string | null = null;

export function setAuthSessionMemory(token: string | null, hostelId: string | null) {
  memoryAccessToken = token;
  memoryHostelId = hostelId;
}

export function getAccessTokenMemory(): string | null {
  return memoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface FetchResult<T> {
  data: T;
  fromCache: boolean;
  cachedAt?: string;
}

export async function apiGet<T>(path: string): Promise<T> {
  const cacheKey = `${memoryHostelId || 'default'}:${path}`;
  const headers: Record<string, string> = {};
  if (memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await readCachedApiResponse<T>(cacheKey);
    if (cached) {
      return cached.data;
    }
    throw new ApiError('Offline and no cached data available for this view.', 0, 'OFFLINE_NO_CACHE');
  }

  try {
    const res = await fetch(path, { headers });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status >= 500) {
        const cached = await readCachedApiResponse<T>(cacheKey);
        if (cached) return cached.data;
      }
      throw new ApiError(body.error || 'Request failed', res.status, body.code);
    }
    await cacheApiResponse(cacheKey, body);
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    const cached = await readCachedApiResponse<T>(cacheKey);
    if (cached) {
      return cached.data;
    }
    throw new ApiError('Network unavailable and no cached data found.', 0, 'NETWORK_ERROR');
  }
}

export async function apiSend<T>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH',
  payload?: unknown,
  offlineQueueSpec?: {
    entityType: 'VISITOR' | 'MAINTENANCE' | 'EXPENSE' | 'ATTENDANCE';
  }
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine && offlineQueueSpec) {
    const queued = await queueOfflineMutation({
      entityType: offlineQueueSpec.entityType,
      operation: 'CREATE',
      expectedVersion: 1,
      payload: (payload as Record<string, unknown>) || {},
    });
    return { queuedOffline: true, outboxItem: queued } as T;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(body.error || 'Operation failed', res.status, body.code);
  }
  return body as T;
}

export async function flushOfflineOutbox(): Promise<{
  applied: number;
  conflicts: number;
}> {
  if (!memoryAccessToken || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { applied: 0, conflicts: 0 };
  }

  const pending = (await listPendingOutbox()).filter((i) => i.status === 'PENDING');
  if (pending.length === 0) {
    return { applied: 0, conflicts: 0 };
  }

  const res = await fetch('/api/sync/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${memoryAccessToken}`,
    },
    body: JSON.stringify({
      deviceKey: 'browser-pwa-client',
      deviceName: 'Web / PWA Client',
      platform: 'WEB',
      operations: pending.map((p) => ({
        idempotencyKey: p.idempotencyKey,
        entityType: p.entityType,
        operation: p.operation,
        expectedVersion: p.expectedVersion,
        payload: p.payload,
      })),
    }),
  });

  if (!res.ok) {
    throw new Error('Synchronization request failed.');
  }

  const data = (await res.json()) as {
    syncedAt: string;
    results: Array<{ idempotencyKey: string; status: string; message?: string }>;
  };

  let applied = 0;
  let conflicts = 0;

  for (const r of data.results) {
    const match = pending.find((p) => p.idempotencyKey === r.idempotencyKey);
    if (!match) continue;
    if (r.status === 'APPLIED' || r.status === 'DEDUPLICATED') {
      await removeOutboxItem(match.id);
      applied += 1;
    } else if (r.status === 'CONFLICT') {
      await markOutboxConflict(match.id, r.message || 'Conflict requires manual review');
      conflicts += 1;
    }
  }

  await setLastSyncTimestamp(data.syncedAt || new Date().toISOString());
  return { applied, conflicts };
}
