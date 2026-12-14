import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Smartphone, ArrowRight, Sparkles } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../context/AuthContext';
import { apiFetch, setSessionToken } from '../lib/api';
import { CareSyncLogo } from '../components/illustrations/MedicalIllustrations';
import { Badge, Button, useToast } from '../components/ui/Primitives';

export function LoginPage() {
  const { login, refreshUser, demoEnabled } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast(`Welcome back, ${user.fullName}!`, 'success');
      navigate(getRoleHomePath(user.role));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async () => {
    try {
      const res = await apiFetch<{ message: string; demoOtpPreview?: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpSentInfo(res.message);
      if (res.demoOtpPreview) setOtp(res.demoOtpPreview);
      toast('OTP prepared', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not send OTP', 'error');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token?: string; user: { role: Parameters<typeof getRoleHomePath>[0]; fullName: string } }>(
        '/api/auth/otp/verify',
        { method: 'POST', body: JSON.stringify({ phone, otp }) }
      );
      if (res.token) setSessionToken(res.token);
      await refreshUser();
      toast(`Welcome, ${res.user.fullName}`, 'success');
      navigate(getRoleHomePath(res.user.role));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'OTP verification failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EFE9FF] via-[#F4F0FA] to-[#EDE5FF] flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto space-y-5">
        <div className="flex justify-center">
          <Link to="/">
            <CareSyncLogo size="lg" />
          </Link>
        </div>

        <div className="cs-card p-6 sm:p-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-extrabold text-[#1F1738]">Sign in to RamReddy Caresync</h1>
            <p className="mt-1 text-sm text-[#6B6085]">Your Health. Our Priority.</p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#EFE9FA] mb-6">
            <button
              type="button"
              onClick={() => setMode('password')}
              className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'password' ? 'bg-white text-[#1F1738] shadow-xs' : 'text-[#6B6085]'
              }`}
            >
              Email & Password
            </button>
            <button
              type="button"
              onClick={() => setMode('otp')}
              className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                mode === 'otp' ? 'bg-white text-[#1F1738] shadow-xs' : 'text-[#6B6085]'
              }`}
            >
              Mobile OTP
            </button>
          </div>

          {mode === 'password' ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1F1738] mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#6B6085] absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#1F1738]">Password</label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-[#7C3AED] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#6B6085] absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign In'} <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1F1738] mb-1.5">Mobile Number</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Smartphone className="h-4 w-4 text-[#6B6085] absolute left-3.5 top-3.5" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919866000010"
                      className="w-full h-11 pl-10 pr-3 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>
                  <Button type="button" variant="secondary" onClick={handleRequestOtp}>
                    Send OTP
                  </Button>
                </div>
              </div>
              {otpSentInfo && (
                <div className="rounded-2xl bg-[#EDE5FF] border border-[#DDD6FE] p-3 text-xs text-[#5B21B6]">
                  {otpSentInfo}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#1F1738] mb-1.5">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="482910"
                  className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm tracking-widest font-bold focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Verifying...' : 'Verify & Sign In'}
              </Button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-[#E2D9F3] flex flex-col gap-3 text-center text-xs">
            <p className="text-[#6B6085]">
              New to RamReddy Caresync?{' '}
              <Link to="/register" className="font-bold text-[#7C3AED] hover:underline">
                Create a Patient Account
              </Link>
            </p>
            {demoEnabled && (
              <Link
                to="/demo-login"
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#F3E8FF] py-2.5 font-bold text-[#6D28D9] hover:bg-[#E9D5FF]"
              >
                <Sparkles className="h-4 w-4" /> Explore All 5 Demo Dashboards
                <Badge tone="navy" className="ml-1">Instant</Badge>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
