import { getStaticCsvReport, staticDemoRequest } from './staticDemoApi';

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const SESSION_TOKEN_KEY = 'caresync_session_token';
const STATIC_MODE_KEY = 'caresync_static_demo_mode';

let staticDemoMode = false;

export function isStaticDemoMode(): boolean {
  if (staticDemoMode) return true;
  try {
    if (
      typeof window !== 'undefined' &&
      (window.sessionStorage.getItem(STATIC_MODE_KEY) === '1' ||
        window.sessionStorage.getItem(SESSION_TOKEN_KEY)?.startsWith('static_'))
    ) {
      staticDemoMode = true;
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

export function enableStaticDemoMode(): void {
  staticDemoMode = true;
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(STATIC_MODE_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

export function getSessionToken(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      if (token.startsWith('static_')) {
        enableStaticDemoMode();
      }
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function runStaticFallback<T>(path: string, options: RequestInit): Promise<T> {
  enableStaticDemoMode();
  try {
    return await staticDemoRequest<T>(path, options);
  } catch (err) {
    const e = err as { message?: string; status?: number; data?: Record<string, unknown> };
    const status = typeof e?.status === 'number' ? e.status : 400;
    if (status === 401 && path === '/api/auth/me') {
      setSessionToken(null);
    }
    throw new ApiError(
      String(e?.data?.error || e?.message || `Request failed (${status})`),
      status,
      e?.data && typeof e.data === 'object' ? e.data : {}
    );
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (path.startsWith('/api/') && isStaticDemoMode()) {
    return runStaticFallback<T>(path, options);
  }

  const token = getSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    if (path.startsWith('/api/')) {
      return runStaticFallback<T>(path, options);
    }
    throw err;
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  if (path.startsWith('/api/') && !isJson) {
    // Static hosts (e.g. Cloudflare Workers SPA fallback) return HTML instead of JSON for /api/*
    return runStaticFallback<T>(path, options);
  }

  const data = isJson ? await res.json() : {};

  if (!res.ok) {
    if (res.status === 401 && path === '/api/auth/me') {
      setSessionToken(null);
    }
    throw new ApiError(
      String((data as Record<string, unknown>)?.error || `Request failed (${res.status})`),
      res.status,
      data as Record<string, unknown>
    );
  }

  return data as T;
}

export function downloadHospitalCsvReport(hospitalId: string): void {
  if (isStaticDemoMode()) {
    const csv = getStaticCsvReport(hospitalId);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ramreddy-caresync-${hospitalId}-report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }
  window.location.assign(`/api/ops/hospital/export-csv?hospitalId=${encodeURIComponent(hospitalId)}`);
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
