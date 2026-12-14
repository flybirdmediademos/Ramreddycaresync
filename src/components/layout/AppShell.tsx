import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Search,
  Calendar,
  FileText,
  User,
  Bell,
  LogOut,
  ArrowLeft,
  Menu,
  X,
  Stethoscope,
  Building2,
  ShieldCheck,
  Sparkles,
  CheckCheck,
  Globe,
  WifiOff,
  Activity,
  QrCode,
  UserPlus,
  CalendarPlus,
  Clock,
  CreditCard,
  Users,
  BarChart3,
  Settings,
  Layers,
} from 'lucide-react';
import { hasHospitalPermission, useAuth, type UserRole } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { useI18n, type LangCode } from '../../lib/i18n';
import { CareSyncLogo } from '../illustrations/MedicalIllustrations';
import { Badge, cn } from '../ui/Primitives';

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  permission?: string;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  category: string;
  is_read: number;
  action_url: string | null;
  created_at: string;
  delivery_mode: string;
}

export function AppShell({
  title,
  showBack = false,
  children,
}: {
  title?: string;
  showBack?: boolean;
  children: React.ReactNode;
}) {
  const { user, logout, demoEnabled, lastRealtimeTick } = useAuth();
  const { lang, setLang, t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ notifications: NotificationRow[]; unreadCount: number }>(
        '/api/ops/notifications'
      );
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [user?.id, lastRealtimeTick]);

  const markAllRead = async () => {
    await apiFetch('/api/ops/notifications/mark-read', { method: 'POST', body: JSON.stringify({}) });
    await loadNotifications();
  };

  const changeLanguage = async (next: LangCode) => {
    setLang(next);
    if (user) {
      await apiFetch('/api/auth/language', { method: 'PATCH', body: JSON.stringify({ language: next }) }).catch(
        () => undefined
      );
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate(demoEnabled ? '/demo-login' : '/login');
  };

  const roleNavSections: Record<UserRole, NavSection[]> = {
    patient: [
      {
        items: [
          { label: t('navHome'), path: '/patient/dashboard', icon: <Home className="h-5 w-5" /> },
          { label: t('navDoctors'), path: '/patient/doctors', icon: <Search className="h-5 w-5" /> },
          { label: t('navAppointments'), path: '/patient/appointments', icon: <Calendar className="h-5 w-5" /> },
          { label: t('navRecords'), path: '/patient/records', icon: <FileText className="h-5 w-5" /> },
          { label: t('navProfile'), path: '/patient/profile', icon: <User className="h-5 w-5" /> },
        ],
      },
    ],
    doctor: [
      {
        items: [
          { label: 'Overview', path: '/doctor/dashboard', icon: <Home className="h-5 w-5" /> },
          { label: 'Schedule', path: '/doctor/dashboard?tab=schedule', icon: <Calendar className="h-5 w-5" /> },
          { label: 'Patients', path: '/doctor/dashboard?tab=patients', icon: <Stethoscope className="h-5 w-5" /> },
          { label: 'Prescriptions', path: '/doctor/dashboard?tab=prescriptions', icon: <FileText className="h-5 w-5" /> },
          { label: 'Profile', path: '/doctor/dashboard?tab=profile', icon: <User className="h-5 w-5" /> },
        ],
      },
    ],
    hospital: [
      {
        title: 'Overview',
        items: [
          { label: 'Overview & Analytics', path: '/hospital/dashboard', icon: <Home className="h-4 w-4" />, permission: 'overview.view' },
          { label: 'Notifications', path: '/hospital/dashboard?tab=notifications', icon: <Bell className="h-4 w-4" />, permission: 'notifications.view' },
        ],
      },
      {
        title: 'Front Desk & Patients',
        items: [
          { label: 'Appointments', path: '/hospital/dashboard?tab=appointments', icon: <Calendar className="h-4 w-4" />, permission: 'appointments.manage' },
          { label: 'Walk-in Booking', path: '/hospital/dashboard?tab=walkin', icon: <CalendarPlus className="h-4 w-4" />, permission: 'walkin.book' },
          { label: 'QR & Check-in', path: '/hospital/dashboard?tab=checkin', icon: <QrCode className="h-4 w-4" />, permission: 'checkin.manage' },
          { label: 'Live Patient Queue', path: '/hospital/dashboard?tab=queue', icon: <Activity className="h-4 w-4" />, permission: 'queue.manage' },
          { label: 'Patients & Register', path: '/hospital/dashboard?tab=patients', icon: <UserPlus className="h-4 w-4" />, permission: 'patients.manage' },
        ],
      },
      {
        title: 'Clinical Operations',
        items: [
          { label: 'Doctors Management', path: '/hospital/dashboard?tab=doctors', icon: <Stethoscope className="h-4 w-4" />, permission: 'doctors.manage' },
          { label: 'Doctor Schedules', path: '/hospital/dashboard?tab=schedules', icon: <Clock className="h-4 w-4" />, permission: 'schedules.manage' },
          { label: 'Departments', path: '/hospital/dashboard?tab=departments', icon: <Layers className="h-4 w-4" />, permission: 'departments.manage' },
        ],
      },
      {
        title: 'Finance & Admin',
        items: [
          { label: 'Billing & Invoices', path: '/hospital/dashboard?tab=billing', icon: <CreditCard className="h-4 w-4" />, permission: 'billing.manage' },
          { label: 'Reports & Analytics', path: '/hospital/dashboard?tab=reports', icon: <BarChart3 className="h-4 w-4" />, permission: 'reports.view' },
          { label: 'Staff Management', path: '/hospital/dashboard?tab=staff', icon: <Users className="h-4 w-4" />, permission: 'staff.manage' },
          { label: 'Hospital Branches', path: '/hospital/dashboard?tab=branches', icon: <Building2 className="h-4 w-4" />, permission: 'branches.manage' },
          { label: 'Profile & Settings', path: '/hospital/dashboard?tab=settings', icon: <Settings className="h-4 w-4" />, permission: 'settings.manage' },
        ],
      },
    ],
    super_admin: [
      {
        items: [
          { label: 'Overview', path: '/admin/dashboard', icon: <Home className="h-5 w-5" /> },
          { label: 'Hospitals', path: '/admin/dashboard?tab=hospitals', icon: <Building2 className="h-5 w-5" /> },
          { label: 'Clinical', path: '/admin/dashboard?tab=clinical', icon: <Stethoscope className="h-5 w-5" /> },
          { label: 'Governance', path: '/admin/dashboard?tab=governance', icon: <ShieldCheck className="h-5 w-5" /> },
        ],
      },
    ],
  };

  const rawSections = user ? roleNavSections[user.role] : roleNavSections.patient;
  const navSections = rawSections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => {
        if (!item.permission || user?.role !== 'hospital') return true;
        if (item.path.includes('tab=settings')) {
          return hasHospitalPermission(user, 'settings.manage') || hasHospitalPermission(user, 'profile.manage');
        }
        return hasHospitalPermission(user, item.permission);
      }),
    }))
    .filter((sec) => sec.items.length > 0);
  const navItems = navSections.flatMap((s) => s.items);
  const dockItems =
    user?.role === 'hospital'
      ? navItems.filter((i) =>
          [
            '/hospital/dashboard',
            '/hospital/dashboard?tab=appointments',
            '/hospital/dashboard?tab=checkin',
            '/hospital/dashboard?tab=queue',
            '/hospital/dashboard?tab=billing',
            '/hospital/dashboard?tab=walkin',
          ].includes(i.path)
        ).slice(0, 5)
      : navItems.slice(0, 5);
  const fullPath = `${location.pathname}${location.search}`;
  const isNavActive = (itemPath: string) => {
    if (itemPath.includes('?')) return fullPath === itemPath;
    if (itemPath === '/patient/doctors' && location.pathname.startsWith('/patient/doctors')) return true;
    return location.pathname === itemPath && !location.search;
  };

  return (
    <div className="min-h-screen bg-[#F4F0FA] flex flex-col md:flex-row">
      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-[#E2D9F3] z-30">
        <div className="p-5 border-b border-[#E2D9F3]">
          <Link to={user ? navItems[0].path : '/'}>
            <CareSyncLogo />
          </Link>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-4">
          {navSections.map((section, idx) => (
            <div key={section.title || idx} className="space-y-1">
              {section.title && (
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#958AAD]">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const active = isNavActive(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={cn(
                      'flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all',
                      active
                        ? 'bg-[#2E2A4A] text-white shadow-md shadow-[#2E2A4A]/15'
                        : 'text-[#6B6085] hover:bg-[#EDE5FF] hover:text-[#6D28D9]'
                    )}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}

          {user?.role === 'patient' && (
            <Link
              to="/patient/services"
              className={cn(
                'flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-semibold transition-all',
                location.pathname.startsWith('/patient/services')
                  ? 'bg-[#2E2A4A] text-white shadow-md'
                  : 'text-[#6B6085] hover:bg-[#EDE5FF] hover:text-[#6D28D9]'
              )}
            >
              <Sparkles className="h-5 w-5" />
              <span>Video, Labs & Pharmacy</span>
            </Link>
          )}
        </div>

        <div className="p-4 border-t border-[#E2D9F3] space-y-3">
          {/* Language switcher */}
          <div className="flex items-center justify-between bg-[#F7F3FC] rounded-xl px-3 py-2 border border-[#E2D9F3]">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B6085]">
              <Globe className="h-3.5 w-3.5" /> Language
            </span>
            <select
              value={lang}
              onChange={(e) => changeLanguage(e.target.value as LangCode)}
              className="text-xs font-bold text-[#1F1738] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="en">English</option>
              <option value="te">తెలుగు</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>

          {user && (
            <div className="rounded-2xl bg-[#F3E8FF]/70 p-3 border border-[#E9D5FF]">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-[#1F1738]">{user.fullName}</div>
                  <div className="truncate text-xs text-[#6B6085]">
                    {user.role === 'hospital' && user.hospitalStaffRole
                      ? `Hospital · ${user.hospitalStaffRole.replace('_', ' ')}`
                      : user.role.replace('_', ' ')}
                  </div>
                </div>
                {user.isDemo && <Badge tone="lavender">Demo</Badge>}
              </div>
              <div className="mt-3 flex gap-2">
                {demoEnabled && (
                  <Link
                    to="/demo-login"
                    className="flex-1 text-center rounded-xl bg-white border border-[#E2D9F3] py-1.5 text-xs font-semibold text-[#2E2A4A] hover:bg-[#F7F3FC]"
                  >
                    Switch Role
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white border border-[#E2D9F3] px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN COLUMN */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen">
        {/* Network offline warning */}
        {!online && (
          <div className="bg-[#FEF3C7] text-[#92400E] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2">
            <WifiOff className="h-4 w-4" />
            Offline mode: Active internet connection required for appointment booking & live queue updates.
          </div>
        )}

        {/* TOP BAR (Mobile + Desktop Notification Header) */}
        <header className="sticky top-0 z-20 bg-[#F4F0FA]/90 backdrop-blur-md border-b border-[#E2D9F3]/80 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {showBack ? (
              <button
                onClick={() => navigate(-1)}
                aria-label="Back"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#E2D9F3] text-[#1F1738] shadow-xs hover:bg-[#EFE9FA] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <div className="md:hidden">
                <CareSyncLogo size="sm" />
              </div>
            )}
            {title && (
              <h1 className="text-base sm:text-lg font-bold text-[#1F1738] truncate">{title}</h1>
            )}
          </div>

          <div className="flex items-center gap-2">
            {demoEnabled && user?.isDemo && (
              <Link
                to="/demo-login"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#EDE5FF] px-3 py-1.5 text-xs font-semibold text-[#6D28D9] hover:bg-[#E2D4FE]"
              >
                Demo Mode · Switch Account
              </Link>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#E2D9F3] text-[#1F1738] hover:bg-[#EDE5FF] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-3xl bg-white border border-[#E2D9F3] shadow-2xl p-4 z-50 cs-animate-in">
                  <div className="flex items-center justify-between pb-3 border-b border-[#E2D9F3]">
                    <span className="text-sm font-bold text-[#1F1738]">Notifications</span>
                    <button
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EFE9FA]">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-[#6B6085]">You are all caught up.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.action_url) navigate(n.action_url);
                          }}
                          className={cn(
                            'py-3 px-2 rounded-xl cursor-pointer hover:bg-[#F7F3FC]',
                            n.is_read === 0 && 'bg-[#EDE5FF]/55'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1F1738]">{n.title}</span>
                            {n.is_read === 0 && <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />}
                          </div>
                          <p className="mt-1 text-xs text-[#6B6085] leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Mobile menu trigger for Admin/Hospital/Reception */}
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
              className="md:hidden flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#E2D9F3] text-[#1F1738] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile quick drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-[#E2D9F3] p-4 space-y-2 cs-animate-in">
            <div className="flex items-center justify-between pb-2 border-b border-[#EFE9FA]">
              <span className="text-sm font-bold">{user?.fullName}</span>
              <select
                value={lang}
                onChange={(e) => changeLanguage(e.target.value as LangCode)}
                className="text-xs font-semibold rounded-lg border border-[#E2D9F3] px-2 py-1"
              >
                <option value="en">English</option>
                <option value="te">తెలుగు</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>
            {user?.role === 'patient' && (
              <Link
                to="/patient/services"
                onClick={() => setMobileMenuOpen(false)}
                className="block rounded-xl px-3 py-2 text-sm font-semibold text-[#6D28D9] bg-[#EDE5FF]"
              >
                Video Consult, Lab Tests & Pharmacy
              </Link>
            )}
            {user?.role === 'hospital' && (
              <div className="space-y-2 max-h-60 overflow-y-auto py-1">
                {navSections.map((sec, idx) => (
                  <div key={sec.title || idx} className="space-y-1">
                    {sec.title && (
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#958AAD] px-1">
                        {sec.title}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-1.5">
                      {sec.items.map((item) => (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            'flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold',
                            isNavActive(item.path)
                              ? 'bg-[#2E2A4A] text-white'
                              : 'bg-[#F7F3FC] text-[#1F1738]'
                          )}
                        >
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              {demoEnabled && (
                <Link
                  to="/demo-login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex-1 text-center rounded-xl bg-[#F3E8FF] text-[#6D28D9] py-2 text-xs font-bold"
                >
                  Switch Demo Role
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="flex-1 rounded-xl bg-[#FEF2F2] text-[#DC2626] py-2 text-xs font-bold cursor-pointer"
              >
                Logout
              </button>
            </div>
          </div>
        )}

        {/* PAGE CONTENT */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-28 md:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* SIGNATURE FLOATING DARK PILL DOCK ON MOBILE (Matching Reference Image) */}
      <nav className="md:hidden fixed bottom-3 inset-x-3 z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="cs-dock rounded-[26px] px-2 py-2 flex items-center justify-around gap-1">
          {dockItems.map((item) => {
            const active = isNavActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-semibold transition-all',
                  active
                    ? 'bg-white/15 text-white shadow-inner'
                    : 'text-white/65 hover:text-white'
                )}
              >
                {item.icon}
                {active && <span className="truncate max-w-[78px]">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
