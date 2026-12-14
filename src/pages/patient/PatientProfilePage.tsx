import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Globe, Bell, LogOut, Sparkles } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { Badge, Button, useToast } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { apiFetch } from '../../lib/api';
import { useI18n, type LangCode } from '../../lib/i18n';

export function PatientProfilePage() {
  const { user, logout, demoEnabled } = useAuth();
  const { lang, setLang } = useI18n();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [prefs, setPrefs] = useState({
    inApp: true,
    webPush: false,
    email: true,
    sms: false,
    whatsapp: false,
  });

  useEffect(() => {
    apiFetch<{
      preferences?: {
        in_app_enabled: number;
        web_push_enabled: number;
        email_enabled: number;
        sms_enabled: number;
        whatsapp_enabled: number;
      };
    }>('/api/ops/notifications')
      .then((res) => {
        if (res.preferences) {
          setPrefs({
            inApp: res.preferences.in_app_enabled === 1,
            webPush: res.preferences.web_push_enabled === 1,
            email: res.preferences.email_enabled === 1,
            sms: res.preferences.sms_enabled === 1,
            whatsapp: res.preferences.whatsapp_enabled === 1,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  const savePrefs = async () => {
    await apiFetch('/api/ops/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
    toast('Notification preferences updated!', 'success');
  };

  const handleLanguage = async (next: LangCode) => {
    setLang(next);
    await apiFetch('/api/auth/language', { method: 'PATCH', body: JSON.stringify({ language: next }) });
    toast('Language preference saved!', 'success');
  };

  return (
    <AppShell title="My Profile & Preferences" showBack>
      <div className="max-w-2xl space-y-5">
        <div className="cs-card p-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-[#2E2A4A] text-white font-extrabold text-xl flex items-center justify-center">
              {user?.fullName?.slice(0, 1)}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#1F1738]">{user?.fullName}</h2>
              <p className="text-xs text-[#6B6085]">{user?.email}</p>
              <div className="mt-1 flex gap-2">
                <Badge tone="blue">Patient</Badge>
                {user?.isDemo && <Badge tone="lavender">Fictional Demo Account</Badge>}
              </div>
            </div>
          </div>
        </div>

        {/* Language */}
        <div className="cs-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#1F1738] inline-flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#7C3AED]" /> App Language (English / Telugu / Hindi)
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { code: 'en', label: 'English' },
              { code: 'te', label: 'తెలుగు (Telugu)' },
              { code: 'hi', label: 'हिन्दी (Hindi)' },
            ].map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => handleLanguage(item.code as LangCode)}
                className={`rounded-2xl py-2.5 text-xs font-bold border cursor-pointer ${
                  lang === item.code
                    ? 'bg-[#2E2A4A] text-white border-[#2E2A4A]'
                    : 'bg-white border-[#E2D9F3] text-[#1F1738]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="cs-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#1F1738] inline-flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#7C3AED]" /> Notification Channels
          </h3>
          <div className="space-y-2 text-xs">
            {[
              { key: 'inApp', label: 'In-App Real-Time Notifications', mode: 'Live' },
              { key: 'email', label: 'Email Notifications', mode: 'Demo Adapter' },
              { key: 'sms', label: 'SMS Alerts', mode: 'Demo Adapter' },
              { key: 'whatsapp', label: 'WhatsApp Updates', mode: 'Demo Adapter' },
              { key: 'webPush', label: 'Browser Web Push', mode: 'Demo Adapter' },
            ].map((ch) => (
              <label
                key={ch.key}
                className="flex items-center justify-between rounded-2xl bg-[#F7F3FC] p-3 cursor-pointer"
              >
                <div>
                  <span className="font-bold text-[#1F1738]">{ch.label}</span>
                  <span className="ml-2 text-[10px] text-[#6B6085]">({ch.mode})</span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[ch.key as keyof typeof prefs]}
                  onChange={(e) => setPrefs({ ...prefs, [ch.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#7C3AED]"
                />
              </label>
            ))}
          </div>
          <Button size="sm" onClick={savePrefs}>
            Save Notification Preferences
          </Button>
        </div>

        <div className="flex gap-3">
          {demoEnabled && (
            <Link to="/demo-login" className="flex-1">
              <Button variant="secondary" className="w-full">
                <Sparkles className="h-4 w-4" /> Return to Demo Login
              </Button>
            </Link>
          )}
          <Button
            variant="danger"
            className="flex-1"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut className="h-4 w-4" /> Logout
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
