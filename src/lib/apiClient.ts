import {
  cacheApiResponse,
  getClientDeviceMetadata,
  listPendingOutbox,
  markOutboxConflict,
  queueOfflineMutation,
  readCachedApiResponse,
  removeOutboxItem,
  revokeOfflineProfile,
  setLastSyncTimestamp,
  type OfflineAuthUserPayload,
  type OutboxEntityType,
} from './offlineDb';

let memoryAccessToken: string | null = null;
let memoryHostelId: string | null = null;
let memoryUserId: string | null = null;
let sessionRefreshListener: ((token: string, user: OfflineAuthUserPayload) => void) | null = null;
let sessionInvalidatedListener: ((reason?: string) => void) | null = null;
let inflightRefreshPromise: Promise<string | null> | null = null;

export function setAuthSessionMemory(
  token: string | null,
  hostelId: string | null,
  userId?: string | null
) {
  memoryAccessToken = token;
  memoryHostelId = hostelId;
  memoryUserId = userId ?? null;
}

export function registerAuthCallbacks(callbacks: {
  onRefreshed: (token: string, user: OfflineAuthUserPayload) => void;
  onInvalidated: (reason?: string) => void;
}) {
  sessionRefreshListener = callbacks.onRefreshed;
  sessionInvalidatedListener = callbacks.onInvalidated;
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

export async function refreshAccessSession(): Promise<string | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-HMS-Client': 'web',
        },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          if (memoryUserId) {
            await revokeOfflineProfile(memoryUserId);
          }
          setAuthSessionMemory(null, null, null);
          sessionInvalidatedListener?.(errBody.error || 'Session expired or revoked.');
        }
        return null;
      }

      const data = (await res.json()) as {
        token: string;
        user: OfflineAuthUserPayload;
      };
      setAuthSessionMemory(data.token, data.user.hostelId, data.user.id);
      sessionRefreshListener?.(data.token, data.user);
      return data.token;
    } catch {
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();

  return inflightRefreshPromise;
}

async function fetchWithRefresh(input: string, init: RequestInit): Promise<Response> {
  const buildHeaders = (token: string | null) => {
    const h = new Headers(init.headers);
    h.set('X-HMS-Client', 'web');
    if (token) {
      h.set('Authorization', `Bearer ${token}`);
    }
    return h;
  };

  let res = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(memoryAccessToken),
  });

  if (res.status === 401 && memoryAccessToken !== 'OFFLINE_TRUSTED_SESSION') {
    const nextToken = await refreshAccessSession();
    if (nextToken) {
      res = await fetch(input, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(nextToken),
      });
    }
  }

  return res;
}

export async function apiGet<T>(path: string): Promise<T> {
  const cacheKey = `${memoryHostelId || 'default'}:${path}`;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await readCachedApiResponse<T>(cacheKey);
    if (cached) {
      return cached.data;
    }
    throw new ApiError('Offline and no cached data available for this view.', 0, 'OFFLINE_NO_CACHE');
  }

  try {
    const res = await fetchWithRefresh(path, { method: 'GET' });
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
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  payload?: unknown,
  offlineQueueSpec?: {
    entityType: OutboxEntityType;
  }
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine && offlineQueueSpec) {
    const queued = await queueOfflineMutation({
      entityType: offlineQueueSpec.entityType,
      operation: 'CREATE',
      expectedVersion: 1,
      payload: (payload as Record<string, unknown>) || {},
    });
    return {
      queuedOffline: true,
      provisional: offlineQueueSpec.entityType === 'BED_ALLOCATION',
      outboxItem: queued,
    } as T;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const res = await fetchWithRefresh(path, {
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

  if (memoryAccessToken === 'OFFLINE_TRUSTED_SESSION') {
    const refreshed = await refreshAccessSession();
    if (!refreshed) {
      throw new Error('Offline session cannot sync until re-verified online. Please sign in.');
    }
  }

  const pending = (await listPendingOutbox()).filter((i) => i.status === 'PENDING');
  if (pending.length === 0) {
    return { applied: 0, conflicts: 0 };
  }

  const deviceMeta = getClientDeviceMetadata();
  const res = await fetchWithRefresh('/api/sync/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      deviceKey: deviceMeta.deviceId,
      deviceName: deviceMeta.deviceName,
      platform: deviceMeta.deviceType,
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
    } else if (r.status === 'CONFLICT' || r.status === 'FAILED') {
      await markOutboxConflict(match.id, r.message || 'Conflict requires manual review');
      conflicts += 1;
    }
  }

  await setLastSyncTimestamp(data.syncedAt || new Date().toISOString());
  return { applied, conflicts };
}
