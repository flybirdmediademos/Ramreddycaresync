import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CareSyncLogo } from '../components/illustrations/MedicalIllustrations';
import { Button, useToast } from '../components/ui/Primitives';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    gender: 'Female',
    city: 'Hyderabad',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await register(form);
      toast('Account created! Welcome to RamReddy Caresync.', 'success');
      navigate('/patient/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registration failed', 'error');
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
          <h1 className="text-2xl font-extrabold text-[#1F1738]">Create Patient Account</h1>
          <p className="mt-1 text-sm text-[#6B6085]">Book appointments & manage family health records.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g., Priya Reddy"
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="priya@example.com"
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98490 00000"
                  className="w-full h-11 px-3 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">City</label>
                <select
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full h-11 px-3 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
                >
                  <option>Hyderabad</option>
                  <option>Visakhapatnam</option>
                  <option>Vijayawada</option>
                  <option>Guntur</option>
                  <option>Vizianagaram</option>
                  <option>Rajahmundry</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full h-11 px-3 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Password (min 8 characters)</label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full h-11 px-4 rounded-2xl border border-[#E2D9F3] bg-[#F7F3FC] text-sm focus:outline-none focus:border-[#7C3AED] focus:bg-white"
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Creating Account...' : 'Register & Continue'}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-[#6B6085]">
            Already registered?{' '}
            <Link to="/login" className="font-bold text-[#7C3AED] hover:underline">
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
