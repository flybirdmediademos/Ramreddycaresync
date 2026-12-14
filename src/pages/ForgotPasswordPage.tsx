import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { CareSyncLogo } from '../components/illustrations/MedicalIllustrations';
import { Button, useToast } from '../components/ui/Primitives';

export function ForgotPasswordPage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string; demoResetCode?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setDemoNotice(
        res.demoResetCode
          ? `Demo Email Adapter active: use reset code ${res.demoResetCode}`
          : res.message
      );
      if (res.demoResetCode) setResetToken(res.demoResetCode);
      setStep('reset');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Request failed', 'error');
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, resetToken, newPassword }),
      });
      toast('Password updated! Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Reset failed', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EFE9FF] via-[#F4F0FA] to-[#EDE5FF] flex flex-col justify-center p-4">
      <div className="max-w-md w-full mx-auto space-y-5">
        <div className="flex justify-center">
          <CareSyncLogo />
        </div>
        <div className="cs-card p-6 sm:p-8">
          <h1 className="text-xl font-extrabold text-[#1F1738]">
            {step === 'request' ? 'Reset Your Password' : 'Set New Password'}
          </h1>
          <p className="mt-1 text-sm text-[#6B6085]">
            Enter your account email to receive a password reset token.
          </p>

          {step === 'request' ? (
            <form onSubmit={requestReset} className="mt-5 space-y-4">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
              <Button type="submit" className="w-full">
                Send Reset Instructions
              </Button>
            </form>
          ) : (
            <form onSubmit={confirmReset} className="mt-5 space-y-4">
              {demoNotice && (
                <div className="rounded-2xl bg-[#EDE5FF] p-3 text-xs font-medium text-[#5B21B6]">
                  {demoNotice}
                </div>
              )}
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Reset token"
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
              <Button type="submit" className="w-full">
                Update Password
              </Button>
            </form>
          )}

          <div className="mt-4 text-center">
            <Link to="/login" className="text-xs font-semibold text-[#7C3AED] hover:underline">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
