import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  refreshAccessSession,
  registerAuthCallbacks,
  setAuthSessionMemory,
} from '../lib/apiClient';
import {
  enrollOfflineTrustedProfile,
  revokeOfflineProfile,
  verifyOfflineCredentials,
  type OfflineAuthUserPayload,
} from '../lib/offlineDb';

export type AuthUser = OfflineAuthUserPayload;
export type AuthMode = 'ONLINE' | 'OFFLINE_TRUSTED';

const OFFLINE_RESTRICTED_PERMS = new Set([
  'users:manage',
  'roles:manage',
  'devices:manage',
  'payments:approve',
  'hostel:configure',
  'org:manage',
  'subscriptions:manage',
  'platform:settings',
]);

interface BootstrapStatus {
  dbConfigured: boolean;
  dbConnected: boolean;
  needsInitialSetup: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  authMode: AuthMode;
  bootstrap: BootstrapStatus | null;
  loadingBootstrap: boolean;
  restoringSession: boolean;
  refreshBootstrap: () => Promise<void>;
  setSession: (token: string, user: AuthUser, rawPasswordForOfflineEnroll?: string) => void;
  offlineLogin: (identifier: string, password: string) => Promise<AuthUser>;
  hasPermission: (permission: string) => boolean;
  logout: () => Promise<void>;
  logoutAllDevices: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('ONLINE');
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [restoringSession, setRestoringSession] = useState(true);

  const clearLocalState = useCallback(() => {
    setAuthSessionMemory(null, null, null);
    setToken(null);
    setUser(null);
    setAuthMode('ONLINE');
  }, []);

  const refreshBootstrap = useCallback(async () => {
    setLoadingBootstrap(true);
    try {
      const res = await fetch('/api/auth/bootstrap-status');
      const data = (await res.json()) as BootstrapStatus;
      setBootstrap(data);
    } catch {
      setBootstrap({
        dbConfigured: false,
        dbConnected: false,
        needsInitialSetup: false,
      });
    } finally {
      setLoadingBootstrap(false);
    }
  }, []);

  useEffect(() => {
    registerAuthCallbacks({
      onRefreshed: (newToken, refreshedUser) => {
        setToken(newToken);
        setUser(refreshedUser);
        setAuthMode('ONLINE');
      },
      onInvalidated: (reason) => {
        clearLocalState();
        if (reason) {
          toast.error(reason);
        }
      },
    });
  }, [clearLocalState]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await refreshBootstrap();
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await refreshAccessSession();
      }
      if (active) setRestoringSession(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, [refreshBootstrap]);

  // Re-verify offline session against cloud when internet returns
  useEffect(() => {
    const onOnline = async () => {
      if (authMode === 'OFFLINE_TRUSTED' && user) {
        const refreshed = await refreshAccessSession();
        if (!refreshed) {
          await revokeOfflineProfile(user.id);
          clearLocalState();
          toast.error('Internet restored: session verification failed or device revoked. Please sign in again.');
        } else {
          toast.success('Internet restored: session verified with cloud server.');
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authMode, clearLocalState, user]);

  const setSession = useCallback(
    (newToken: string, newUser: AuthUser, rawPasswordForOfflineEnroll?: string) => {
      setAuthSessionMemory(newToken, newUser.hostelId, newUser.id);
      setToken(newToken);
      setUser(newUser);
      setAuthMode('ONLINE');
      if (rawPasswordForOfflineEnroll) {
        void enrollOfflineTrustedProfile(rawPasswordForOfflineEnroll, newUser);
      }
    },
    []
  );

  const offlineLogin = useCallback(async (identifier: string, password: string) => {
    const verified = await verifyOfflineCredentials(identifier, password);
    setAuthSessionMemory('OFFLINE_TRUSTED_SESSION', verified.user.hostelId, verified.user.id);
    setToken('OFFLINE_TRUSTED_SESSION');
    setUser(verified.user);
    setAuthMode('OFFLINE_TRUSTED');
    return verified.user;
  }, []);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (authMode === 'OFFLINE_TRUSTED' && OFFLINE_RESTRICTED_PERMS.has(permission)) {
        return false;
      }
      if (user.role === 'SUPER_ADMIN' || user.roleName === 'SUPER_ADMIN') {
        return true;
      }
      return Array.isArray(user.permissions) && user.permissions.includes(permission);
    },
    [authMode, user]
  );

  const logout = useCallback(async () => {
    try {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-HMS-Client': 'web',
            ...(token && token !== 'OFFLINE_TRUSTED_SESSION'
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          body: JSON.stringify({}),
        });
      }
    } catch {
      // Clear local state regardless
    } finally {
      clearLocalState();
    }
  }, [clearLocalState, token]);

  const logoutAllDevices = useCallback(async () => {
    try {
      if (token && token !== 'OFFLINE_TRUSTED_SESSION') {
        await fetch('/api/auth/logout-all', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-HMS-Client': 'web',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({}),
        });
      }
      if (user?.id) {
        await revokeOfflineProfile(user.id);
      }
    } finally {
      clearLocalState();
    }
  }, [clearLocalState, token, user?.id]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authMode,
        bootstrap,
        loadingBootstrap,
        restoringSession,
        refreshBootstrap,
        setSession,
        offlineLogin,
        hasPermission,
        logout,
        logoutAllDevices,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
