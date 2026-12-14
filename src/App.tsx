import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getRoleHomePath, useAuth, type UserRole } from './context/AuthContext';
import { I18nProvider } from './lib/i18n';
import { ToastProvider } from './components/ui/Primitives';
import { DemoLoginPage } from './pages/DemoLoginPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { PatientHomePage } from './pages/patient/PatientHomePage';
import { DoctorSearchPage } from './pages/patient/DoctorSearchPage';
import { DoctorProfilePage } from './pages/patient/DoctorProfilePage';
import { BookAppointmentPage } from './pages/patient/BookAppointmentPage';
import { PatientAppointmentsPage } from './pages/patient/PatientAppointmentsPage';
import { HealthRecordsPage } from './pages/patient/HealthRecordsPage';
import { PatientServicesPage } from './pages/patient/PatientServicesPage';
import { PatientProfilePage } from './pages/patient/PatientProfilePage';
import { DoctorDashboardPage } from './pages/doctor/DoctorDashboardPage';
import { HospitalDashboardPage } from './pages/hospital/HospitalDashboardPage';
import { SuperAdminDashboardPage } from './pages/admin/SuperAdminDashboardPage';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading, demoEnabled } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F0FA] text-sm font-semibold text-[#6B6085]">
        Loading RamReddy Caresync...
      </div>
    );
  }
  if (!user) {
    return <Navigate to={demoEnabled ? '/demo-login' : '/login'} replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }
  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading, demoEnabled } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={getRoleHomePath(user.role)} replace />;
  return <Navigate to={demoEnabled ? '/demo-login' : '/login'} replace />;
}

export function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/demo-login" element={<DemoLoginPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Patient Routes */}
              <Route
                path="/patient/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <PatientHomePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/doctors"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <DoctorSearchPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/doctors/:id"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <DoctorProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/book/:doctorId"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <BookAppointmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/appointments"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <PatientAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/records"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <HealthRecordsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/services"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <PatientServicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/profile"
                element={
                  <ProtectedRoute allowedRoles={['patient']}>
                    <PatientProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Doctor Routes */}
              <Route
                path="/doctor/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['doctor']}>
                    <DoctorDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Unified Hospital Routes */}
              <Route
                path="/hospital/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['hospital']}>
                    <HospitalDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Redirect legacy Receptionist & Hospital Admin URLs to unified Hospital Dashboard */}
              <Route path="/reception/*" element={<Navigate to="/hospital/dashboard" replace />} />
              <Route path="/hospital-admin/*" element={<Navigate to="/hospital/dashboard" replace />} />

              {/* Super Admin Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['super_admin']}>
                    <SuperAdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

export default App;
