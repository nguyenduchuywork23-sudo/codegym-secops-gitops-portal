'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  getAccessToken,
  setAccessToken,
  silentRefreshAccessToken,
  UserProfile,
} from '@/lib/api-client';

interface LoginResult {
  requiresTwoFactor: boolean;
  tempToken?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyTwoFactor: (tempToken: string, code: string) => Promise<void>;
  acceptOAuthAccessToken: (accessToken: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    let token = getAccessToken();
    if (!token) {
      token = await silentRefreshAccessToken();
    }
    if (!token) {
      setUser(null);
      return;
    }

    try {
      const profile = await apiFetch<UserProfile>('/auth/me');
      setUser(profile);
    } catch {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshProfile().finally(() => setIsLoading(false));
  }, [refreshProfile]);

  const login = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const res = await apiFetch<any>('/auth/login', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ email, password }),
    });

    if (res.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        tempToken: res.tempToken,
      };
    }

    setAccessToken(res.accessToken);
    setUser(res.user);
    return { requiresTwoFactor: false };
  }, []);

  const verifyTwoFactor = useCallback(async (tempToken: string, code: string) => {
    const res = await apiFetch<any>('/auth/2fa/verify', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ tempToken, code }),
    });

    setAccessToken(res.accessToken);
    setUser(res.user);
  }, []);

  const acceptOAuthAccessToken = useCallback(async (accessToken: string) => {
    setAccessToken(accessToken);
    const profile = await apiFetch<UserProfile>('/auth/me');
    setUser(profile);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // Ignore network failure during logout cleanup
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const hasRole = useCallback(
    (role: string) => Boolean(user?.roles?.includes(role.toUpperCase())),
    [user],
  );

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.permissions.includes(permission)) return true;
      const [mod] = permission.split(':');
      return user.permissions.includes(`${mod}:*`);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        verifyTwoFactor,
        acceptOAuthAccessToken,
        logout,
        refreshProfile,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>');
  }
  return ctx;
}
