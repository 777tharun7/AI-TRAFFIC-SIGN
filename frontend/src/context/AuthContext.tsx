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

const STATIC_USERS_KEY = 'rs_ghpages_demo_users_v1';
const STATIC_LOGIN_LOG_KEY = 'rs_ghpages_login_history_v1';

export interface StaticLoginEvent {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  role: User['role'];
  event: 'LOGIN' | 'REGISTER' | 'ROLE_CHANGE';
  timestamp: string;
  user_agent: string;
}

export function isStaticGitHubPages(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h.endsWith('github.io') || h.endsWith('github.com');
}

export function recordStaticLoginEvent(ev: Omit<StaticLoginEvent, 'id' | 'timestamp' | 'user_agent'>) {
  try {
    const raw = localStorage.getItem(STATIC_LOGIN_LOG_KEY);
    const list: StaticLoginEvent[] = raw ? JSON.parse(raw) : [];
    const next: StaticLoginEvent = {
      ...ev,
      id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Browser',
    };
    localStorage.setItem(STATIC_LOGIN_LOG_KEY, JSON.stringify([next, ...list].slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

export function getStaticLoginHistory(): StaticLoginEvent[] {
  try {
    const raw = localStorage.getItem(STATIC_LOGIN_LOG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function loadStaticDemoUsers(): Array<User & { _pw: string }> {
  const defaults: Array<User & { _pw: string }> = [
    {
      id: 'demo-citizen-1',
      full_name: 'Devanboina Tharun',
      email: 'citizen@roadsense-ai.local',
      role: 'citizen',
      organization: 'Hyderabad Commuter',
      badge_or_vehicle: 'TS 09 EV 4412',
      phone: '+91 98765 43210',
      preferred_junction: 'Cyber Towers X Road',
      avatar_initials: 'DT',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
      _pw: 'Citizen@2026!',
    },
    {
      id: 'demo-operator-1',
      full_name: 'Dr. P. Venkatesh',
      email: 'operator@roadsense-ai.local',
      role: 'operator',
      organization: 'Hyderabad Traffic Operations Center',
      badge_or_vehicle: 'TOC-HYD-01',
      phone: '+91 90000 11111',
      preferred_junction: 'Cyber Towers X Road',
      avatar_initials: 'PV',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
      _pw: 'Operator@2026!',
    },
    {
      id: 'demo-officer-1',
      full_name: 'Insp. K. Sridhar',
      email: 'officer@roadsense-ai.local',
      role: 'officer',
      organization: 'Cyberabad Traffic Police',
      badge_or_vehicle: 'TPS-CYB-204',
      phone: '+91 90000 22222',
      preferred_junction: 'Cyber Towers X Road',
      avatar_initials: 'KS',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
      _pw: 'Officer@2026!',
    },
    {
      id: 'demo-admin-1',
      full_name: 'RoadSense System Admin',
      email: 'admin@roadsense-ai.local',
      role: 'admin',
      organization: 'RoadSense AI Platform',
      badge_or_vehicle: 'ADMIN-001',
      phone: '+91 90000 33333',
      preferred_junction: 'Cyber Towers X Road',
      avatar_initials: 'SA',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
      _pw: 'Admin@2026!',
    },
  ];
  try {
    const raw = localStorage.getItem(STATIC_USERS_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Array<User & { _pw: string }>;
    const byEmail = new Map<string, User & { _pw: string }>();
    for (const u of defaults) byEmail.set(u.email.toLowerCase(), u);
    for (const u of saved) byEmail.set(u.email.toLowerCase(), u);
    return Array.from(byEmail.values());
  } catch {
    return defaults;
  }
}

function saveStaticDemoUsers(users: Array<User & { _pw: string }>) {
  try {
    localStorage.setItem(STATIC_USERS_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota errors
  }
}

function stripPw(u: User & { _pw: string }): User {
  const { _pw: _ignored, ...safe } = u;
  return safe;
}

export function getStaticDemoUsersList(): User[] {
  return loadStaticDemoUsers().map(stripPw);
}

export function updateStaticDemoUserRole(userId: string, role: User['role']): User | null {
  const users = loadStaticDemoUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) return null;
  users[idx].role = role;
  saveStaticDemoUsers(users);
  recordStaticLoginEvent({
    user_id: users[idx].id,
    full_name: users[idx].full_name,
    email: users[idx].email,
    role,
    event: 'ROLE_CHANGE',
  });
  return stripPw(users[idx]);
}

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
      if (isStaticGitHubPages()) {
        const users = loadStaticDemoUsers();
        const found = users.find(
          (u) => u.email.toLowerCase() === req.email.trim().toLowerCase()
        );
        if (!found || found._pw !== req.password) {
          const msg = 'Invalid email or password (use a registered account or a quick demo persona below).';
          setError(msg);
          throw new Error(msg);
        }
        found.last_login_at = new Date().toISOString();
        saveStaticDemoUsers(users);
        recordStaticLoginEvent({
          user_id: found.id,
          full_name: found.full_name,
          email: found.email,
          role: found.role,
          event: 'LOGIN',
        });
        const safeUser = stripPw(found);
        setMemoryToken('static-demo-memory-token');
        setUser(safeUser);
        return safeUser;
      }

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
      if (isStaticGitHubPages()) {
        const users = loadStaticDemoUsers();
        const emailLower = req.email.trim().toLowerCase();
        if (users.some((u) => u.email.toLowerCase() === emailLower)) {
          const msg = 'An account with this email already exists.';
          setError(msg);
          throw new Error(msg);
        }
        const now = new Date().toISOString();
        const created: User & { _pw: string } = {
          id: `demo-cit-${Date.now()}`,
          full_name: req.full_name.trim(),
          email: emailLower,
          role: 'citizen',
          organization: 'Hyderabad Commuter',
          badge_or_vehicle: 'TS 09 EV 4412',
          phone: req.phone?.trim() || '',
          preferred_junction: 'Cyber Towers X Road',
          avatar_initials: makeInitials(req.full_name),
          created_at: now,
          last_login_at: now,
          _pw: req.password,
        };
        users.push(created);
        saveStaticDemoUsers(users);
        recordStaticLoginEvent({
          user_id: created.id,
          full_name: created.full_name,
          email: created.email,
          role: created.role,
          event: 'REGISTER',
        });
        const safeUser = stripPw(created);
        setMemoryToken('static-demo-memory-token');
        setUser(safeUser);
        return safeUser;
      }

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
      if (isStaticGitHubPages() && user) {
        const users = loadStaticDemoUsers();
        const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
        if (idx >= 0) {
          users[idx] = {
            ...users[idx],
            ...req,
            avatar_initials: makeInitials(req.full_name || users[idx].full_name),
          };
          saveStaticDemoUsers(users);
          const safe = stripPw(users[idx]);
          setUser(safe);
          return safe;
        }
      }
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
    [authorizedFetch, user]
  );

  const getActivity = useCallback(async (): Promise<ProfileActivity> => {
    if (isStaticGitHubPages()) {
      const history = getStaticLoginHistory().filter(
        (h) => !user || h.email.toLowerCase() === user.email.toLowerCase()
      );
      return {
        active_session_count: 1,
        sessions: history.slice(0, 10).map((h) => ({
          jti: h.id,
          created_at: h.timestamp,
          expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          revoked: false,
          user_agent: `${h.event} • ${h.user_agent}`,
        })),
      };
    }
    const res = await authorizedFetch(`${API_BASE}/profile/activity`);
    if (!res.ok) {
      throw new Error('Could not load session activity');
    }
    return res.json();
  }, [authorizedFetch, user]);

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
