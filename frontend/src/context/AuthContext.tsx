/**
 * Production-Grade AuthContext for RoadSense AI.
 * - Stores short-lived JWT access tokens in React memory ONLY (never localStorage/sessionStorage).
 * - Restores sessions silently on reload via HttpOnly rs_refresh cookie + X-CSRF-Token header.
 * - Implements single-flight refresh deduplication.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AuthResponse,
  LoginRequest,
  ProfileActivity,
  ProfileUpdateRequest,
  RegisterRequest,
  User,
} from '../types/auth';

const API_BASE = '/api';

export function getCookieValue(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

interface AuthContextValue {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (req: LoginRequest) => Promise<User>;
  register: (req: RegisterRequest) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<string | null>;
  updateProfile: (req: ProfileUpdateRequest) => Promise<User>;
  getActivity: () => Promise<ProfileActivity>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(null);
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  const setMemoryToken = useCallback((token: string | null) => {
    tokenRef.current = token;
    setAccessToken(token);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const refresh = useCallback(async (): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const promise = (async (): Promise<string | null> => {
      const csrf = getCookieValue('rs_csrf');
      if (!csrf) {
        setMemoryToken(null);
        setUser(null);
        return null;
      }

      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
          },
        });
        if (!res.ok) {
          setMemoryToken(null);
          setUser(null);
          return null;
        }
        const data: AuthResponse = await res.json();
        setMemoryToken(data.access_token);
        setUser(data.user);
        return data.access_token;
      } catch {
        setMemoryToken(null);
        setUser(null);
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = promise;
    return promise;
  }, [setMemoryToken]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refresh();
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  const login = useCallback(
    async (req: LoginRequest): Promise<User> => {
      setError(null);
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const msg = errBody.detail || 'Invalid email or password';
        setError(msg);
        throw new Error(msg);
      }

      const data: AuthResponse = await res.json();
      setMemoryToken(data.access_token);
      setUser(data.user);
      return data.user;
    },
    [setMemoryToken]
  );

  const register = useCallback(
    async (req: RegisterRequest): Promise<User> => {
      setError(null);
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const msg = errBody.detail || 'Registration failed';
        setError(msg);
        throw new Error(msg);
      }

      const data: AuthResponse = await res.json();
      setMemoryToken(data.access_token);
      setUser(data.user);
      return data.user;
    },
    [setMemoryToken]
  );

  const logout = useCallback(async () => {
    const csrf = getCookieValue('rs_csrf');
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
      });
    } catch {
      // Always clear memory state even if network fails
    } finally {
      setMemoryToken(null);
      setUser(null);
      setError(null);
    }
  }, [setMemoryToken]);

  const authorizedFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      let token = tokenRef.current;
      if (!token) {
        token = await refresh();
      }
      const res = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(init.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (res.status === 401) {
        const nextToken = await refresh();
        if (nextToken) {
          return fetch(url, {
            ...init,
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(init.headers || {}),
              Authorization: `Bearer ${nextToken}`,
            },
          });
        }
      }
      return res;
    },
    [refresh]
  );

  const updateProfile = useCallback(
    async (req: ProfileUpdateRequest): Promise<User> => {
      const res = await authorizedFetch(`${API_BASE}/profile/me`, {
        method: 'PATCH',
        body: JSON.stringify(req),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Could not update profile');
      }
      const updated: User = await res.json();
      setUser(updated);
      return updated;
    },
    [authorizedFetch]
  );

  const getActivity = useCallback(async (): Promise<ProfileActivity> => {
    const res = await authorizedFetch(`${API_BASE}/profile/activity`);
    if (!res.ok) {
      throw new Error('Could not load session activity');
    }
    return res.json();
  }, [authorizedFetch]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      const res = await authorizedFetch(`${API_BASE}/profile/change-password`, {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Could not change password');
      }
    },
    [authorizedFetch]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated: Boolean(user && accessToken),
        isLoading,
        error,
        login,
        register,
        logout,
        refresh,
        updateProfile,
        getActivity,
        changePassword,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
