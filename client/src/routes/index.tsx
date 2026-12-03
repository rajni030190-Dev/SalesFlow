import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/layout/AppShell';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';

const LoginPage = lazy(() => import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const AcceptInvitePage = lazy(() =>
  import('../pages/auth/AcceptInvitePage').then((m) => ({ default: m.AcceptInvitePage }))
);
const DashboardPage = lazy(() =>
  import('../pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const LeadsPage = lazy(() => import('../pages/leads/LeadsPage').then((m) => ({ default: m.LeadsPage })));
const CustomersPage = lazy(() =>
  import('../pages/customers/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const PipelinePage = lazy(() =>
  import('../pages/pipeline/PipelinePage').then((m) => ({ default: m.PipelinePage }))
);
const ActivitiesPage = lazy(() =>
  import('../pages/activities/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage }))
);
const QuotationsPage = lazy(() =>
  import('../pages/quotations/QuotationsPage').then((m) => ({ default: m.QuotationsPage }))
);
const SalesTargetsPage = lazy(() =>
  import('../pages/targets/SalesTargetsPage').then((m) => ({ default: m.SalesTargetsPage }))
);
const TeamsPage = lazy(() => import('../pages/teams/TeamsPage').then((m) => ({ default: m.TeamsPage })));
const ReportsPage = lazy(() =>
  import('../pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const AuditLogsPage = lazy(() =>
  import('../pages/audit/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage }))
);
const OrganizationSettingsPage = lazy(() =>
  import('../pages/settings/OrganizationSettingsPage').then((m) => ({
    default: m.OrganizationSettingsPage,
  }))
);
const SalesMindPage = lazy(() =>
  import('../pages/ai/SalesMindPage').then((m) => ({ default: m.SalesMindPage }))
);

const PageLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[400px] w-full" role="status" aria-live="polite">
    <div className="flex flex-col items-center gap-3">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" aria-hidden="true" />
      <span className="text-xs font-semibold text-slate-500 tracking-wider uppercase">
        Loading view...
      </span>
    </div>
  </div>
);

export const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles?: string[] }> = ({
  children,
  allowedRoles,
}) => {
  const { user, isLoading, hasRole } = useAuth();

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Verifying session"
        className="min-h-screen flex items-center justify-center bg-slate-900 text-white"
      >
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500" aria-hidden="true" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !hasRole(allowedRoles)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="leads" element={<LeadsPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="pipeline" element={<PipelinePage />} />
            <Route path="activities" element={<ActivitiesPage />} />
            <Route path="quotations" element={<QuotationsPage />} />
            <Route path="targets" element={<SalesTargetsPage />} />
            <Route
              path="teams"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']}>
                  <TeamsPage />
                </ProtectedRoute>
              }
            />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="salesmind" element={<SalesMindPage />} />
            <Route
              path="audit-logs"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'COMPANY_ADMIN']}>
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="settings"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'COMPANY_ADMIN']}>
                  <OrganizationSettingsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};
