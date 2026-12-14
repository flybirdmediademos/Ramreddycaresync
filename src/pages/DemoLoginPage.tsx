import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserRound,
  Stethoscope,
  Building2,
  ShieldCheck,
  Copy,
  Check,
  ArrowRight,
  Sparkles,
  LogIn,
} from 'lucide-react';
import { getRoleHomePath, useAuth, type UserRole } from '../context/AuthContext';
import { CareSyncLogo } from '../components/illustrations/MedicalIllustrations';
import { Badge, Button, useToast } from '../components/ui/Primitives';
import { useI18n } from '../lib/i18n';
import heroBannerImg from '../assets/hero-consultation.jpg';

interface DemoCardInfo {
  role: UserRole;
  title: string;
  email: string;
  password: string;
  description: string;
  bg: string;
  accent: string;
  badge: string;
  icon: React.ReactNode;
}

const DEMO_ROLES: DemoCardInfo[] = [
  {
    role: 'patient',
    title: 'Patient Demo',
    email: 'patient@caresync.demo',
    password: 'Patient@123',
    description: 'Find doctors, book appointments and manage health records.',
    bg: 'bg-[#EDE5FF]',
    accent: 'text-[#6D28D9]',
    badge: 'Ananya Reddy',
    icon: <UserRound className="h-6 w-6 text-[#6D28D9]" />,
  },
  {
    role: 'doctor',
    title: 'Doctor Demo',
    email: 'doctor@caresync.demo',
    password: 'Doctor@123',
    description: 'Manage schedules, patients, consultations and prescriptions.',
    bg: 'bg-[#F3E8FF]',
    accent: 'text-[#7C3AED]',
    badge: 'Dr. Arjun Kumar',
    icon: <Stethoscope className="h-6 w-6 text-[#7C3AED]" />,
  },
  {
    role: 'hospital',
    title: 'Hospital Demo',
    email: 'hospital@caresync.demo',
    password: 'Hospital@123',
    description: 'Unified hospital operations: schedules, appointments, QR check-in, live queues, billing and staff.',
    bg: 'bg-[#ECFDF5]',
    accent: 'text-[#16A34A]',
    badge: 'Ramesh Naidu',
    icon: <Building2 className="h-6 w-6 text-[#16A34A]" />,
  },
  {
    role: 'super_admin',
    title: 'Super Admin Demo',
    email: 'admin@caresync.demo',
    password: 'Admin@123',
    description: 'Manage the complete healthcare platform.',
    bg: 'bg-[#EFE9FA]',
    accent: 'text-[#2E2A4A]',
    badge: 'Vikramaditya Rao',
    icon: <ShieldCheck className="h-6 w-6 text-[#2E2A4A]" />,
  },
];

export function DemoLoginPage() {
  const { demoLogin, demoEnabled } = useAuth();
  const { toast } = useToast();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);
  const [copiedRole, setCopiedRole] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  if (!demoEnabled) {
    return (
      <div className="min-h-screen bg-[#F4F0FA] flex items-center justify-center p-6">
        <div className="cs-card p-8 max-w-md text-center">
          <CareSyncLogo />
          <h1 className="mt-6 text-xl font-bold">Demo Login Disabled</h1>
          <p className="mt-2 text-sm text-[#6B6085]">
            Public demo access is disabled in production mode. Please sign in with your registered credentials.
          </p>
          <Link to="/login" className="mt-6 inline-block">
            <Button>Go to Sign In</Button>
          </Link>
        </div>
      </div>
    );
  }

  const handleCopy = async (card: DemoCardInfo) => {
    try {
      await navigator.clipboard.writeText(`Email: ${card.email}\nPassword: ${card.password}`);
      setCopiedRole(card.role);
      toast(`Copied credentials for ${card.title}`, 'success');
      setTimeout(() => setCopiedRole(null), 2000);
    } catch {
      toast('Copy failed; please select text manually.', 'error');
    }
  };

  const handleOneClick = async (role: UserRole) => {
    setLoadingRole(role);
    setLoginError(null);
    try {
      const user = await demoLogin(role);
      toast(`Signed in as ${user.fullName}`, 'success');
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Demo login failed';
      setLoginError(msg);
      toast(msg, 'error');
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EFE9FF] via-[#F4F0FA] to-[#EDE5FF]">
      <header className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between">
        <CareSyncLogo />
        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-white border border-[#E2D9F3] px-4 py-2 text-xs sm:text-sm font-semibold text-[#1F1738] hover:bg-[#F7F3FC]"
          >
            <LogIn className="h-4 w-4 text-[#7C3AED]" /> Sign In
          </Link>
          <Link to="/register">
            <Button size="sm">Register</Button>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 pt-4">
        {/* Hero */}
        <div className="cs-card p-6 sm:p-10 mb-8 bg-white/95 backdrop-blur-sm overflow-hidden relative">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <Badge tone="lavender">
                <Sparkles className="h-3.5 w-3.5" /> Reddy Hospital Management · Live Interactive Demo
              </Badge>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#1F1738]">
                {t('demoTitle')}
              </h1>
              <p className="text-lg sm:text-xl font-bold text-[#7C3AED]">{t('demoSubtitle')}</p>
              <p className="text-sm sm:text-base text-[#6B6085] max-w-2xl leading-relaxed">
                {t('demoDesc')} All four role portals connect to the same live PostgreSQL/SQLite backend, real-time slot locking engine, digital prescriptions, and unified hospital queues.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-xs text-[#6B6085]">
                <span className="rounded-full bg-[#EDE5FF] px-3 py-1 font-semibold text-[#6D28D9]">
                  6 Hospitals (Hyd, VSP, VJA, GNT, VZM, RJY)
                </span>
                <span className="rounded-full bg-[#ECFDF5] px-3 py-1 font-semibold text-[#16A34A]">
                  20 Verified Specialists
                </span>
                <span className="rounded-full bg-[#FFF1E6] px-3 py-1 font-semibold text-[#C2410C]">
                  Fictional Demonstration Data
                </span>
              </div>
            </div>
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl overflow-hidden border border-[#E2D9F3] shadow-lg">
                <img
                  src={heroBannerImg}
                  alt="RamReddy Caresync Doctor Consultation"
                  decoding="async"
                  className="w-full h-56 sm:h-64 object-cover object-top"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Inline error banner if login fails */}
        {loginError && (
          <div className="mb-5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#991B1B]">
            {loginError}
          </div>
        )}

        {/* 4 Role Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {DEMO_ROLES.map((card) => (
            <div
              key={card.role}
              className="cs-card p-6 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:border-[#7C3AED]/30"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className={`h-12 w-12 rounded-2xl ${card.bg} flex items-center justify-center`}>
                    {card.icon}
                  </div>
                  <Badge tone="slate">{card.badge}</Badge>
                </div>
                <h2 className="mt-4 text-lg font-bold text-[#1F1738]">{card.title}</h2>
                <p className="mt-1.5 text-sm text-[#6B6085] leading-relaxed">{card.description}</p>

                <div className="mt-4 rounded-2xl bg-[#F7F3FC] border border-[#E2D9F3] p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#6B6085]">Email:</span>
                    <span className="font-mono font-semibold text-[#1F1738]">{card.email}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#6B6085]">Password:</span>
                    <span className="font-mono font-semibold text-[#1F1738]">{card.password}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopy(card)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2D9F3] bg-white px-3.5 h-11 text-xs font-semibold text-[#1F1738] hover:bg-[#F7F3FC] cursor-pointer"
                >
                  {copiedRole === card.role ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#6B6085]" /> Copy
                    </>
                  )}
                </button>
                <Button
                  variant="navy"
                  className="flex-1"
                  disabled={loadingRole !== null}
                  onClick={() => handleOneClick(card.role)}
                >
                  {loadingRole === card.role ? 'Signing in...' : 'One-Click Demo Login'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
