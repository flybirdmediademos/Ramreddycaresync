import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, isStaticDemoMode, setSessionToken } from '../lib/api';
import { useI18n, type LangCode } from '../lib/i18n';

export type UserRole =
  | 'patient'
  | 'doctor'
  | 'hospital'
  | 'super_admin';

export type HospitalStaffRole = 'hospital_owner' | 'hospital_admin' | 'receptionist' | 'staff';

export interface AuthUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
  preferredLanguage: LangCode;
  isDemo: boolean;
  patientId?: string;
  doctorId?: string;
  hospitalIds?: string[];
  hospitalStaffRole?: HospitalStaffRole;
  hospitalPermissions?: string[];
}

export function hasHospitalPermission(user: AuthUser | null | undefined, perm: string): boolean {
  if (!user || user.role !== 'hospital') return false;
  const perms = user.hospitalPermissions || [];
  if (perms.includes('*')) return true;
  return perms.includes(perm);
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  demoEnabled: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: (role: UserRole) => Promise<AuthUser>;
  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    gender?: string;
    city?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  lastRealtimeTick: number;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case 'patient':
      return '/patient/dashboard';
    case 'doctor':
      return '/doctor/dashboard';
    case 'hospital':
      return '/hospital/dashboard';
    case 'super_admin':
      return '/admin/dashboard';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [lastRealtimeTick, setLastRealtimeTick] = useState(0);
  const { setLang } = useI18n();

  const refreshUser = useCallback(async () => {
    try {
      const [meRes, demoRes] = await Promise.allSettled([
        apiFetch<{ user: AuthUser }>('/api/auth/me'),
        apiFetch<{ enabled: boolean }>('/api/auth/demo-config'),
      ]);
      if (demoRes.status === 'fulfilled' && typeof demoRes.value?.enabled === 'boolean') {
        setDemoEnabled(demoRes.value.enabled);
      }
      if (meRes.status === 'fulfilled') {
        setUser(meRes.value.user);
        setLang(meRes.value.user.preferredLanguage || 'en');
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [setLang]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Subscribe to Server-Sent Events (or local static demo updates) for real-time updates
  useEffect(() => {
    if (!user) return;
    const bump = () => setLastRealtimeTick((n) => n + 1);
    if (isStaticDemoMode()) {
      window.addEventListener('ramreddy:static-realtime', bump);
      return () => window.removeEventListener('ramreddy:static-realtime', bump);
    }
    const es = new EventSource('/api/events');
    es.addEventListener('slot_updated', bump);
    es.addEventListener('appointment_created', bump);
    es.addEventListener('appointment_updated', bump);
    es.addEventListener('queue_updated', bump);
    es.addEventListener('prescription_created', bump);
    es.addEventListener('notification_created', bump);
    return () => es.close();
  }, [user]);

  const establishSession = async (res: { token?: string; user: AuthUser }) => {
    if (res.token) {
      setSessionToken(res.token);
    }
    const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
    setUser(me.user);
    setLang(me.user.preferredLanguage || 'en');
    return me.user;
  };

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ token?: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    return establishSession(res);
  };

  const demoLogin = async (role: UserRole) => {
    const res = await apiFetch<{ token?: string; user: AuthUser }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    return establishSession(res);
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    gender?: string;
    city?: string;
  }) => {
    const res = await apiFetch<{ token?: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return establishSession(res);
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setSessionToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        demoEnabled,
        refreshUser,
        login,
        demoLogin,
        register,
        logout,
        lastRealtimeTick,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
