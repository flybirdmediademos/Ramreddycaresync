import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Stethoscope,
  Users,
  Calendar,
  IndianRupee,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, Skeleton, useToast } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { apiFetch, formatInr } from '../../lib/api';

interface AdminOverview {
  kpis: {
    total_hospitals: number;
    active_hospitals: number;
    pending_approvals: number;
    total_doctors: number;
    total_patients: number;
    total_appointments: number;
    completed_consultations: number;
    gross_payment_volume: number;
    platform_revenue: number;
  };
  hospitals: Array<{
    id: string;
    name: string;
    city: string;
    verification_status: string;
    plan_name: string | null;
    doctor_count: number;
    appointment_count: number;
  }>;
  doctors: Array<{
    id: string;
    user_id: string;
    full_name: string;
    email: string;
    specialization_name: string;
    registration_number: string;
    is_verified: number;
    is_active: number;
  }>;
  specializations: Array<{
    id: string;
    name: string;
    is_active: number;
  }>;
  plans: Array<{
    id: string;
    name: string;
    target_type: string;
    billing_cycle: string;
    price_inr: number;
    commission_percent: number;
  }>;
  reviews: Array<{
    id: string;
    doctor_name: string;
    hospital_name: string;
    rating: number;
    comment: string;
    moderation_status: string;
  }>;
  tickets: Array<{
    id: string;
    ticket_code: string;
    user_name: string;
    role_code: string;
    subject: string;
    priority: string;
    status: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_name: string | null;
    actor_role: string | null;
    action: string;
    entity_type: string;
    created_at: string;
  }>;
  monthlyGrowth: Array<{
    date: string;
    bookings: number;
    revenue: number;
  }>;
}

export function SuperAdminDashboardPage() {
  const { lastRealtimeTick } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const tab = searchParams.get('tab') || 'overview';
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [newSpec, setNewSpec] = useState('');

  const loadData = async () => {
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lastRealtimeTick]);

  const setHospitalStatus = async (id: string, status: string) => {
    await apiFetch(`/api/admin/hospitals/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    toast(`Hospital updated to ${status}`, 'success');
    await loadData();
  };

  const toggleDoctorVerify = async (id: string, next: boolean) => {
    await apiFetch(`/api/admin/doctors/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ isVerified: next }),
    });
    toast(`Doctor verification updated`, 'success');
    await loadData();
  };

  const toggleSpec = async (id: string, isActive: boolean) => {
    await apiFetch(`/api/admin/specializations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    toast('Specialization updated', 'success');
    await loadData();
  };

  const addSpec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpec.trim()) return;
    await apiFetch('/api/admin/specializations', {
      method: 'POST',
      body: JSON.stringify({ name: newSpec.trim() }),
    });
    setNewSpec('');
    toast('Specialization added!', 'success');
    await loadData();
  };

  const resolveTicket = async (id: string) => {
    await apiFetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved' }),
    });
    toast('Support ticket resolved', 'success');
    await loadData();
  };

  if (loading || !data) {
    return (
      <AppShell title="Super Admin">
        <Skeleton className="h-96" />
      </AppShell>
    );
  }

  return (
    <AppShell title="RamReddy Caresync Platform Super Admin">
      <div className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'overview', label: 'Platform Overview' },
            { id: 'hospitals', label: `Hospitals (${data.hospitals.length})` },
            { id: 'clinical', label: 'Doctors & Specializations' },
            { id: 'governance', label: 'Subscriptions, Tickets & Audit' },
          ].map((tItem) => (
            <button
              key={tItem.id}
              type="button"
              onClick={() => setSearchParams(tItem.id === 'overview' ? {} : { tab: tItem.id })}
              className={`rounded-2xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === tItem.id
                  ? 'bg-[#2E2A4A] text-white'
                  : 'bg-white border border-[#E2D9F3] text-[#6B6085]'
              }`}
            >
              {tItem.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Active Hospitals', val: `${data.kpis.active_hospitals}/${data.kpis.total_hospitals}`, icon: <Building2 className="h-5 w-5 text-[#7C3AED]" />, bg: 'bg-[#EDE5FF]' },
                { label: 'Verified Doctors', val: data.kpis.total_doctors, icon: <Stethoscope className="h-5 w-5 text-[#7C3AED]" />, bg: 'bg-[#F3E8FF]' },
                { label: 'Total Patients', val: data.kpis.total_patients, icon: <Users className="h-5 w-5 text-[#16A34A]" />, bg: 'bg-[#ECFDF5]' },
                { label: 'Total Appointments', val: data.kpis.total_appointments, icon: <Calendar className="h-5 w-5 text-[#EA580C]" />, bg: 'bg-[#FFF1E6]' },
                { label: 'Platform Commission', val: formatInr(data.kpis.platform_revenue), icon: <IndianRupee className="h-5 w-5 text-[#2E2A4A]" />, bg: 'bg-[#EFE9FA]' },
              ].map((k) => (
                <div key={k.label} className="cs-card p-4 flex items-center gap-3">
                  <div className={`h-11 w-11 rounded-2xl ${k.bg} flex items-center justify-center shrink-0`}>
                    {k.icon}
                  </div>
                  <div>
                    <div className="text-lg font-extrabold text-[#1F1738]">{k.val}</div>
                    <div className="text-[11px] text-[#6B6085]">{k.label}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="cs-card p-5">
              <h3 className="text-base font-extrabold text-[#1F1738] mb-4">Booking Growth & Revenue Trend</h3>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyGrowth}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2D9F3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="bookings" stroke="#7C3AED" fill="#DDD6FE" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* HOSPITALS */}
        {tab === 'hospitals' && (
          <div className="cs-card p-5 space-y-4">
            <h3 className="text-base font-extrabold text-[#1F1738]">Hospital Tenants & Approvals</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2D9F3] text-[#6B6085]">
                    <th className="py-2 pr-3">Hospital</th>
                    <th className="py-2 pr-3">City</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Doctors / Appts</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9FA]">
                  {data.hospitals.map((h) => (
                    <tr key={h.id}>
                      <td className="py-3 pr-3 font-bold text-[#1F1738]">{h.name}</td>
                      <td className="py-3 pr-3">{h.city}</td>
                      <td className="py-3 pr-3">{h.plan_name || 'Standard'}</td>
                      <td className="py-3 pr-3">
                        {h.doctor_count} docs · {h.appointment_count} appts
                      </td>
                      <td className="py-3 pr-3">
                        <Badge tone={h.verification_status === 'approved' ? 'green' : 'amber'}>
                          {h.verification_status}
                        </Badge>
                      </td>
                      <td className="py-3 flex gap-1.5">
                        {h.verification_status !== 'approved' && (
                          <Button size="sm" onClick={() => setHospitalStatus(h.id, 'approved')}>
                            Approve
                          </Button>
                        )}
                        {h.verification_status === 'approved' && (
                          <Button size="sm" variant="outline" onClick={() => setHospitalStatus(h.id, 'suspended')}>
                            Suspend
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DOCTORS & SPECIALIZATIONS */}
        {tab === 'clinical' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 cs-card p-5 space-y-3">
              <h3 className="text-base font-extrabold text-[#1F1738]">Doctor Verifications</h3>
              <div className="space-y-2 max-h-[480px] overflow-y-auto">
                {data.doctors.map((d) => (
                  <div key={d.id} className="rounded-2xl bg-[#F7F3FC] p-3 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-bold text-[#1F1738]">{d.full_name}</div>
                      <div className="text-[#6B6085]">
                        {d.specialization_name} · Reg: {d.registration_number}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={d.is_verified === 1 ? 'outline' : 'primary'}
                      onClick={() => toggleDoctorVerify(d.id, d.is_verified !== 1)}
                    >
                      {d.is_verified === 1 ? 'Verified' : 'Verify'}
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 cs-card p-5 space-y-3">
              <h3 className="text-base font-extrabold text-[#1F1738]">Specializations ({data.specializations.length})</h3>
              <form onSubmit={addSpec} className="flex gap-2">
                <input
                  value={newSpec}
                  onChange={(e) => setNewSpec(e.target.value)}
                  placeholder="Add new specialization..."
                  className="flex-1 h-10 rounded-xl border border-[#E2D9F3] px-3 text-xs"
                />
                <Button type="submit" size="sm">
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </form>
              <div className="space-y-1.5 max-h-96 overflow-y-auto text-xs">
                {data.specializations.map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between rounded-xl bg-[#F7F3FC] px-3 py-2">
                    <span className="font-semibold text-[#1F1738]">{sp.name}</span>
                    <button
                      type="button"
                      onClick={() => toggleSpec(sp.id, sp.is_active !== 1)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                        sp.is_active === 1 ? 'bg-[#ECFDF5] text-[#16A34A]' : 'bg-[#EFE9FA] text-[#6B6085]'
                      }`}
                    >
                      {sp.is_active === 1 ? 'Active' : 'Inactive'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* GOVERNANCE: PLANS, TICKETS, AUDIT LOGS */}
        {tab === 'governance' && (
          <div className="space-y-5">
            <div className="grid md:grid-cols-3 gap-4">
              {data.plans.map((pl) => (
                <div key={pl.id} className="cs-card p-5 space-y-2">
                  <Badge tone="lavender">{pl.target_type}</Badge>
                  <h3 className="text-base font-extrabold text-[#1F1738]">{pl.name}</h3>
                  <div className="text-2xl font-extrabold text-[#7C3AED]">
                    {formatInr(pl.price_inr)}{' '}
                    <span className="text-xs font-normal text-[#6B6085]">/ {pl.billing_cycle}</span>
                  </div>
                  <div className="text-xs text-[#6B6085]">Platform Commission: {pl.commission_percent}%</div>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-5">
              <div className="cs-card p-5 space-y-3">
                <h3 className="text-base font-extrabold text-[#1F1738]">Support Tickets</h3>
                {data.tickets.map((tk) => (
                  <div key={tk.id} className="rounded-2xl bg-[#F7F3FC] p-3 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#1F1738]">
                        {tk.ticket_code}: {tk.subject}
                      </div>
                      <div className="text-[#6B6085]">
                        {tk.user_name} ({tk.role_code})
                      </div>
                    </div>
                    {tk.status !== 'resolved' ? (
                      <Button size="sm" onClick={() => resolveTicket(tk.id)}>
                        Resolve
                      </Button>
                    ) : (
                      <Badge tone="green">Resolved</Badge>
                    )}
                  </div>
                ))}
              </div>

              <div className="cs-card p-5 space-y-3">
                <h3 className="text-base font-extrabold text-[#1F1738]">Security & Audit Logs</h3>
                <div className="space-y-1.5 max-h-72 overflow-y-auto text-xs">
                  {data.auditLogs.map((al) => (
                    <div key={al.id} className="rounded-xl bg-[#F7F3FC] px-3 py-2 flex justify-between">
                      <div>
                        <span className="font-bold text-[#1F1738]">{al.action}</span>
                        <span className="ml-2 text-[#6B6085]">by {al.actor_name || al.actor_role}</span>
                      </div>
                      <span className="text-[#958AAD]">{al.created_at.slice(0, 16)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
