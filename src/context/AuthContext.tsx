import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { setAuthSessionMemory } from '../lib/apiClient';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  roleName: string;
  organizationId: string;
  hostelId: string;
  hostelName: string;
  hostelLocation: string;
}

interface BootstrapStatus {
  dbConfigured: boolean;
  dbConnected: boolean;
  needsInitialSetup: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  bootstrap: BootstrapStatus | null;
  loadingBootstrap: boolean;
  refreshBootstrap: () => Promise<void>;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapStatus | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);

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
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const setSession = useCallback((newToken: string, newUser: AuthUser) => {
    setAuthSessionMemory(newToken, newUser.hostelId);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    setAuthSessionMemory(null, null);
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        bootstrap,
        loadingBootstrap,
        refreshBootstrap,
        setSession,
        logout,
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
