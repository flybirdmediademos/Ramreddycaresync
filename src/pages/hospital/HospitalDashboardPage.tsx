import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Stethoscope,
  Calendar,
  IndianRupee,
  Download,
  Users,
  QrCode,
  CalendarPlus,
  Activity,
  Bell,
  ShieldAlert,
  CheckCheck,
  UserPlus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, Skeleton, useToast } from '../../components/ui/Primitives';
import { hasHospitalPermission, useAuth } from '../../context/AuthContext';
import { apiFetch, formatInr } from '../../lib/api';
import { HospitalFrontDeskTabs } from './HospitalFrontDeskTabs';
import { HospitalOperationsTabs } from './HospitalOperationsTabs';
import { HospitalFinanceAdminTabs } from './HospitalFinanceAdminTabs';
import type {
  HospitalAppointmentRow,
  HospitalOverviewData,
  HospitalWorkspaceData,
} from './hospitalTypes';

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  category: string;
  is_read: number;
  action_url: string | null;
  created_at: string;
}

export function HospitalDashboardPage() {
  const { user, lastRealtimeTick } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const tab = searchParams.get('tab') || 'overview';
  const [overview, setOverview] = useState<HospitalOverviewData | null>(null);
  const [workspace, setWorkspace] = useState<HospitalWorkspaceData | null>(null);
  const [allAppointments, setAllAppointments] = useState<HospitalAppointmentRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [loading, setLoading] = useState(true);

  const canOverview = hasHospitalPermission(user, 'overview.view');
  const canAppointments = hasHospitalPermission(user, 'appointments.manage');
  const canWalkIn = hasHospitalPermission(user, 'walkin.book');
  const canCheckIn = hasHospitalPermission(user, 'checkin.manage');
  const canQueue = hasHospitalPermission(user, 'queue.manage');
  const canPatients = hasHospitalPermission(user, 'patients.manage');
  const canDoctors = hasHospitalPermission(user, 'doctors.manage');
  const canSchedules = hasHospitalPermission(user, 'schedules.manage');
  const canDepartments = hasHospitalPermission(user, 'departments.manage');
  const canBilling = hasHospitalPermission(user, 'billing.manage');
  const canReports = hasHospitalPermission(user, 'reports.view');
  const canStaff = hasHospitalPermission(user, 'staff.manage');
  const canBranches = hasHospitalPermission(user, 'branches.manage');
  const canProfile = hasHospitalPermission(user, 'profile.manage');
  const canSettings = hasHospitalPermission(user, 'settings.manage');

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, wsRes, aptRes, notifRes] = await Promise.all([
        apiFetch<HospitalOverviewData>('/api/ops/hospital/overview'),
        apiFetch<HospitalWorkspaceData>('/api/ops/hospital/workspace'),
        apiFetch<{ appointments: HospitalAppointmentRow[] }>('/api/appointments'),
        apiFetch<{ notifications: NotificationRow[] }>('/api/ops/notifications'),
      ]);
      setOverview(ovRes);
      setWorkspace(wsRes);
      setAllAppointments(aptRes.appointments);
      setNotifications(notifRes.notifications);
      if (ovRes.branches[0]) {
        setSelectedBranch((prev) => prev || ovRes.branches[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, lastRealtimeTick]);

  const switchTab = (nextTab: string) => {
    setSearchParams(nextTab === 'overview' ? {} : { tab: nextTab });
  };

  const markAllNotificationsRead = async () => {
    await apiFetch('/api/ops/notifications/mark-read', { method: 'POST', body: JSON.stringify({}) });
    toast('All notifications marked read', 'success');
    await loadAll();
  };

  if (loading || !overview || !workspace) {
    return (
      <AppShell title="Hospital Dashboard">
        <Skeleton className="h-96" />
      </AppShell>
    );
  }

  const tabPermissionMap: Record<string, boolean> = {
    overview: canOverview,
    notifications: true,
    appointments: canAppointments,
    walkin: canWalkIn,
    checkin: canCheckIn,
    queue: canQueue,
    patients: canPatients,
    doctors: canDoctors,
    schedules: canSchedules,
    departments: canDepartments,
    billing: canBilling,
    reports: canReports,
    staff: canStaff,
    branches: canBranches,
    settings: canProfile || canSettings,
  };

  const isAuthorizedForTab = tabPermissionMap[tab] ?? false;

  return (
    <AppShell title="Hospital Unified Dashboard">
      <div className="space-y-6">
        {/* Hospital Header & Staff Permission Badge */}
        <div className="cs-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">Unified Hospital Portal</Badge>
              <Badge tone={overview.permissions.includes('*') ? 'navy' : 'lavender'}>
                {overview.staffRole.replace('_', ' ')}
                {!overview.permissions.includes('*') ? ' · Scoped Staff Access' : ''}
              </Badge>
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold text-[#1F1738]">{overview.hospital.name}</h2>
            <p className="text-xs text-[#6B6085]">
              {overview.hospital.address}, {overview.hospital.area}, {overview.hospital.city} · Emergency:{' '}
              {overview.hospital.emergency_phone || overview.hospital.phone}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="h-10 rounded-xl border border-[#E2D9F3] bg-[#F7F3FC] px-3 text-xs font-bold"
            >
              {overview.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.area})
                </option>
              ))}
            </select>
            {canReports && (
              <a href={`/api/ops/hospital/export-csv?hospitalId=${overview.hospital.id}`}>
                <Button size="sm" variant="outline">
                  <Download className="h-4 w-4" /> Export CSV
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Restricted Access Guard */}
        {!isAuthorizedForTab && (
          <div className="cs-card p-8 text-center space-y-3 border-[#FECACA]">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#1F1738]">Restricted Staff Module</h3>
            <p className="text-xs text-[#6B6085] max-w-md mx-auto">
              Your hospital staff role ({overview.staffRole.replace('_', ' ')}) is restricted to assigned front-desk modules. Contact the Hospital Owner to request access.
            </p>
            <Button size="sm" onClick={() => switchTab('overview')}>
              Return to Overview
            </Button>
          </div>
        )}

        {/* OVERVIEW & ANALYTICS */}
        {tab === 'overview' && isAuthorizedForTab && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Active Doctors',
                  val: overview.doctors.filter((d) => d.affiliation_active === 1).length,
                  icon: <Stethoscope className="h-5 w-5 text-[#7C3AED]" />,
                  bg: 'bg-[#EDE5FF]',
                },
                {
                  label: "Today's Appointments",
                  val: overview.metrics.today_appointments || 0,
                  icon: <Calendar className="h-5 w-5 text-[#7C3AED]" />,
                  bg: 'bg-[#F3E8FF]',
                },
                {
                  label: 'Waiting in Queue',
                  val: overview.metrics.waiting_now || 0,
                  icon: <Users className="h-5 w-5 text-[#EA580C]" />,
                  bg: 'bg-[#FFF1E6]',
                },
                {
                  label: canReports ? 'Total Revenue' : 'Daily Settled',
                  val: formatInr(
                    (canReports ? overview.metrics.monthly_revenue : overview.metrics.daily_revenue) || 0
                  ),
                  icon: <IndianRupee className="h-5 w-5 text-[#16A34A]" />,
                  bg: 'bg-[#ECFDF5]',
                },
              ].map((k) => (
                <div key={k.label} className="cs-card p-5 flex items-center gap-3.5">
                  <div className={`h-12 w-12 rounded-2xl ${k.bg} flex items-center justify-center shrink-0`}>
                    {k.icon}
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-[#1F1738]">{k.val}</div>
                    <div className="text-xs text-[#6B6085]">{k.label}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Desk Shortcuts */}
            <div className="cs-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#1F1738]">Quick Hospital Desk Actions</h3>
              <div className="flex flex-wrap gap-2.5">
                {canCheckIn && (
                  <Button size="sm" variant="navy" onClick={() => switchTab('checkin')}>
                    <QrCode className="h-4 w-4" /> QR Check-In & Token
                  </Button>
                )}
                {canWalkIn && (
                  <Button size="sm" onClick={() => switchTab('walkin')}>
                    <CalendarPlus className="h-4 w-4" /> Walk-In Booking
                  </Button>
                )}
                {canQueue && (
                  <Button size="sm" variant="secondary" onClick={() => switchTab('queue')}>
                    <Activity className="h-4 w-4" /> Live Queue ({workspace.queue.length})
                  </Button>
                )}
                {canAppointments && (
                  <Button size="sm" variant="outline" onClick={() => switchTab('appointments')}>
                    <Calendar className="h-4 w-4" /> Today's Appointments ({workspace.appointments.length})
                  </Button>
                )}
                {canPatients && (
                  <Button size="sm" variant="outline" onClick={() => switchTab('patients')}>
                    <UserPlus className="h-4 w-4" /> Patient Search & Register
                  </Button>
                )}
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 cs-card p-5">
                <h3 className="text-base font-extrabold text-[#1F1738] mb-4">
                  Department-Wise Appointment Volume
                </h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.deptStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2D9F3" />
                      <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="appointments" fill="#7C3AED" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 cs-card p-5 space-y-3">
                <h3 className="text-base font-extrabold text-[#1F1738]">Operational Mix</h3>
                <div className="space-y-2.5 text-xs">
                  <div className="rounded-2xl bg-[#F7F3FC] p-3.5 flex justify-between items-center">
                    <span className="font-semibold text-[#6B6085]">Online Bookings Today</span>
                    <span className="font-extrabold text-[#1F1738]">{overview.metrics.online_today || 0}</span>
                  </div>
                  <div className="rounded-2xl bg-[#F7F3FC] p-3.5 flex justify-between items-center">
                    <span className="font-semibold text-[#6B6085]">Walk-In Bookings Today</span>
                    <span className="font-extrabold text-[#1F1738]">{overview.metrics.walk_in_today || 0}</span>
                  </div>
                  <div className="rounded-2xl bg-[#ECFDF5] p-3.5 flex justify-between items-center">
                    <span className="font-semibold text-[#16A34A]">Completed Consultations</span>
                    <span className="font-extrabold text-[#16A34A]">{overview.metrics.completed_total || 0}</span>
                  </div>
                  <div className="rounded-2xl bg-[#FFF1E6] p-3.5 flex justify-between items-center">
                    <span className="font-semibold text-[#C2410C]">No-Shows / Cancelled</span>
                    <span className="font-extrabold text-[#C2410C]">
                      {(overview.metrics.no_show_total || 0) + (overview.metrics.cancelled_total || 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FRONT DESK, APPOINTMENTS, WALK-IN, CHECK-IN, QUEUE, PATIENTS */}
        {isAuthorizedForTab &&
          ['appointments', 'walkin', 'checkin', 'queue', 'patients'].includes(tab) && (
            <HospitalFrontDeskTabs
              tab={tab}
              workspace={workspace}
              allAppointments={allAppointments}
              canCheckIn={canCheckIn}
              canQueue={canQueue}
              canWalkIn={canWalkIn}
              canPatients={canPatients}
              canAppointments={canAppointments}
              canBilling={canBilling}
              onRefresh={loadAll}
              onSwitchTab={switchTab}
            />
          )}

        {/* DOCTORS, SCHEDULES, DEPARTMENTS */}
        {isAuthorizedForTab && ['doctors', 'schedules', 'departments'].includes(tab) && (
          <HospitalOperationsTabs
            tab={tab}
            data={overview}
            today={workspace.today}
            canDoctors={canDoctors}
            canSchedules={canSchedules}
            canDepartments={canDepartments}
            onRefresh={loadAll}
          />
        )}

        {/* BILLING, INVOICES, REPORTS, STAFF, BRANCHES, PROFILE & SETTINGS */}
        {isAuthorizedForTab &&
          ['billing', 'reports', 'staff', 'branches', 'settings'].includes(tab) && (
            <HospitalFinanceAdminTabs
              tab={tab}
              data={overview}
              allAppointments={allAppointments}
              canBilling={canBilling}
              canReports={canReports}
              canStaff={canStaff}
              canBranches={canBranches}
              canProfile={canProfile}
              canSettings={canSettings}
              onRefresh={loadAll}
            />
          )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="cs-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1F1738] flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#7C3AED]" /> Hospital Notifications ({notifications.length})
              </h3>
              <Button size="sm" variant="secondary" onClick={markAllNotificationsRead}>
                <CheckCheck className="h-3.5 w-3.5" /> Mark All Read
              </Button>
            </div>
            <div className="space-y-2 text-xs">
              {notifications.length === 0 ? (
                <p className="text-[#6B6085] py-4">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-3.5 flex items-start justify-between gap-3 ${
                      n.is_read === 0
                        ? 'bg-[#EDE5FF]/60 border-[#DDD6FE]'
                        : 'bg-[#F7F3FC] border-[#E2D9F3]'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-[#1F1738]">{n.title}</div>
                      <div className="text-[#6B6085] mt-0.5">{n.message}</div>
                      <div className="text-[11px] text-[#958AAD] mt-1">{n.created_at}</div>
                    </div>
                    {n.is_read === 0 && <Badge tone="lavender">New</Badge>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
