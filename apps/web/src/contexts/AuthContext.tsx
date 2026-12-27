import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authService } from '@/services/auth.service';
import { clearSession } from '@/services/api/api-client';
import { SESSION_EXPIRED_EVENT } from '@/services/api/api-config';
import { tokenStore } from '@/services/api/token-store';
import type { LoginRequest, Role, User } from '@/types/api';

export interface Permissions {
  viewCosts: 'all' | 'none';
  viewMargins: boolean;
  manageClientsAndQuote: boolean;
  viewCommunications: boolean;
  viewInventory: boolean;
  manageInventory: boolean;
  registerEntriesAndMermas: boolean;
  approveBelowMargin: boolean;
  changeSettings: boolean;
  manageUsers: boolean;
}

const PERMISSIONS_BY_ROLE: Record<Role, Permissions> = {
  Administrador: {
    viewCosts: 'all',
    viewMargins: true,
    manageClientsAndQuote: true,
    viewCommunications: true,
    viewInventory: true,
    manageInventory: true,
    registerEntriesAndMermas: true,
    approveBelowMargin: true,
    changeSettings: true,
    manageUsers: true,
  },
  Vendedor: {
    viewCosts: 'none',
    viewMargins: false,
    manageClientsAndQuote: true,
    viewCommunications: true,
    viewInventory: true,
    manageInventory: false,
    registerEntriesAndMermas: false,
    approveBelowMargin: false,
    changeSettings: false,
    manageUsers: false,
  },
  Almacén: {
    viewCosts: 'all',
    viewMargins: false,
    manageClientsAndQuote: false,
    viewCommunications: false,
    viewInventory: true,
    manageInventory: true,
    registerEntriesAndMermas: true,
    approveBelowMargin: false,
    changeSettings: false,
    manageUsers: false,
  },
};

export function getPermissions(role: Role | null | undefined): Permissions {
  if (!role) {
    return {
      viewCosts: 'none',
      viewMargins: false,
      manageClientsAndQuote: false,
      viewCommunications: false,
      viewInventory: false,
      manageInventory: false,
      registerEntriesAndMermas: false,
      approveBelowMargin: false,
      changeSettings: false,
      manageUsers: false,
    };
  }
  return PERMISSIONS_BY_ROLE[role];
}

export function homeRouteForRole(role: Role | null | undefined): string {
  return role === 'Almacén' ? '/inventario' : '/';
}

interface AuthContextValue {
  user: User | null;
  role: Role | null;
  permissions: Permissions;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (request: LoginRequest) => Promise<User>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => tokenStore.getUser());
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(tokenStore.getSession()));

  const setUser = useCallback((next: User) => {
    tokenStore.setUser(next);
    setUserState(next);
  }, []);

  const handleExpired = useCallback(() => {
    setUserState(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, [handleExpired]);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authService.me();
      setUser(me);
    } catch {
      clearSession();
      setUserState(null);
    } finally {
      setIsLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    if (tokenStore.getSession()) {
      void refreshUser();
    } else {
      setIsLoading(false);
    }
  }, [refreshUser]);

  const login = useCallback(async (request: LoginRequest) => {
    const response = await authService.login(request);
    const session = tokenStore.setSession(response);
    setUserState(session.user);
    setIsLoading(false);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = tokenStore.getRefreshToken();
    try {
      if (refreshToken) await authService.logout(refreshToken);
    } catch {} finally {
      clearSession();
      setUserState(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      if (tokenStore.getAccessToken()) await authService.logoutAll();
    } catch {} finally {
      clearSession();
      setUserState(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role: user?.role ?? null,
      permissions: getPermissions(user?.role),
      isAuthenticated: Boolean(user && tokenStore.getAccessToken()),
      isLoading,
      login,
      logout,
      logoutAll,
      refreshUser,
      setUser,
    }),
    [user, isLoading, login, logout, logoutAll, refreshUser, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return context;
}
