import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AuthUser } from '../../context/AuthContext';
import { ApiError, apiFetch, isStaticDemoMode, setSessionToken } from '../api';
import { getStaticCsvReport } from '../staticDemoApi';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('Static Demo API Fallback (Cloudflare Workers SPA Mode)', () => {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const originalFetch = globalThis.fetch;
  let realtimeEvents = 0;

  beforeAll(() => {
    const target = new EventTarget();
    const mockWindow = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
      dispatchEvent: (ev: Event) => {
        if (ev.type === 'ramreddy:static-realtime') realtimeEvents += 1;
        return target.dispatchEvent(ev);
      },
    };
    (globalThis as Record<string, unknown>).window = mockWindow;

    // Simulate Cloudflare Workers Static Assets SPA fallback (200 text/html for /api/*)
    globalThis.fetch = async () =>
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
  });

  afterAll(() => {
    (globalThis as Record<string, unknown>).window = originalWindow;
    globalThis.fetch = originalFetch;
  });

  it('activates static demo mode on HTML /api response and keeps demo landing enabled', async () => {
    expect(isStaticDemoMode()).toBe(false);
    const demoCfg = await apiFetch<{ enabled: boolean }>('/api/auth/demo-config');
    expect(demoCfg.enabled).toBe(true);
    expect(isStaticDemoMode()).toBe(true);
  });

  it('supports all four primary demo logins and portals without backend', async () => {
    const roles: Array<{
      role: 'patient' | 'doctor' | 'hospital' | 'super_admin';
      probeUrl: string;
    }> = [
      { role: 'patient', probeUrl: '/api/appointments' },
      { role: 'doctor', probeUrl: '/api/ops/doctor/overview' },
      { role: 'hospital', probeUrl: '/api/ops/hospital/overview' },
      { role: 'super_admin', probeUrl: '/api/admin/overview' },
    ];

    for (const item of roles) {
      const loginRes = await apiFetch<{ token?: string; user: AuthUser }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role: item.role }),
      });
      expect(loginRes.token).toMatch(/^static_/);
      expect(loginRes.user.role).toBe(item.role);
      setSessionToken(loginRes.token!);

      const meRes = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      expect(meRes.user.role).toBe(item.role);

      const portalData = await apiFetch<Record<string, unknown>>(item.probeUrl);
      expect(portalData).toBeTruthy();
    }
  });

  it('restricts receptionist login to front-desk modules and denies settings/clinical access', async () => {
    const loginRes = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'reception@caresync.demo', password: 'Reception@123' }),
    });
    expect(loginRes.user.role).toBe('hospital');
    expect(loginRes.user.hospitalStaffRole).toBe('receptionist');
    setSessionToken(loginRes.token);

    const workspace = await apiFetch<{ doctors: unknown[]; patients: unknown[] }>('/api/ops/hospital/workspace');
    expect(workspace.doctors.length).toBeGreaterThan(0);

    await expect(
      apiFetch('/api/ops/hospital/settings', {
        method: 'PUT',
        body: JSON.stringify({ hospitalId: 'hosp-01', settings: { sms: true } }),
      })
    ).rejects.toMatchObject({ status: 403 });

    await expect(apiFetch('/api/clinical/records')).rejects.toMatchObject({ status: 403 });
    await expect(apiFetch('/api/clinical/prescriptions')).rejects.toMatchObject({ status: 403 });
  });

  it('prevents double-booking, checks in via QR, issues Rx, and exports CSV', async () => {
    const patLogin = await apiFetch<{ token: string }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'patient' }),
    });
    setSessionToken(patLogin.token);

    const bookPayload = {
      doctorId: 'doc-01',
      hospitalId: 'hosp-01',
      slotDate: '2099-05-12',
      startTime: '11:30',
      consultationType: 'in_person',
      reasonForVisit: 'Static Demo Check',
      paymentMethod: 'upi',
    };

    const booked = await apiFetch<{ appointmentId: string; appointmentCode: string; qrToken: string }>(
      '/api/appointments',
      { method: 'POST', body: JSON.stringify(bookPayload) }
    );
    expect(booked.appointmentCode).toMatch(/^CS-APT-/);

    try {
      await apiFetch('/api/appointments', { method: 'POST', body: JSON.stringify(bookPayload) });
      throw new Error('Expected 409 double-booking error');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(409);
    }

    const hospLogin = await apiFetch<{ token: string }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'hospital' }),
    });
    setSessionToken(hospLogin.token);

    const checkin = await apiFetch<{ ok: boolean; tokenNumber: number }>('/api/ops/queue/check-in', {
      method: 'POST',
      body: JSON.stringify({ qrToken: booked.qrToken }),
    });
    expect(checkin.ok).toBe(true);
    expect(checkin.tokenNumber).toBeGreaterThan(0);

    const docLogin = await apiFetch<{ token: string }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role: 'doctor' }),
    });
    setSessionToken(docLogin.token);

    const rx = await apiFetch<{ ok: boolean; prescriptionCode: string }>('/api/clinical/prescriptions', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: booked.appointmentId,
        diagnosis: 'Routine evaluation normal',
        medicines: [{ medicineName: 'Paracetamol', strength: '500mg', durationDays: 3 }],
      }),
    });
    expect(rx.ok).toBe(true);
    expect(rx.prescriptionCode).toMatch(/^CS-RX-/);

    const csv = getStaticCsvReport('hosp-01');
    expect(csv).toContain(booked.appointmentCode);
    expect(realtimeEvents).toBeGreaterThan(0);
  });
});
