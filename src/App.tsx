import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthGate } from './components/AuthGate';
import { AppShell } from './components/layout/AppShell';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ResidentDashboardPage } from './pages/ResidentDashboardPage';
import { HomePage } from './pages/HomePage';
import { ResidentsPage } from './pages/ResidentsPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { RoomsBedsPage } from './pages/RoomsBedsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import {
  AttendancePage,
  MaintenancePage,
  StaffPage,
  VisitorsPage,
} from './pages/StaffAndOpsPages';
import {
  FoodManagementPage,
  NotificationsPage,
  ReportsPage,
  SettingsPage,
} from './pages/ReportsAndSettingsPages';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage';
import { DevicesSessionsPage } from './pages/DevicesSessionsPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { HostelProfilePage } from './pages/HostelProfilePage';
import { BuildingManagementPage } from './pages/BuildingManagementPage';
import { FloorManagementPage } from './pages/FloorManagementPage';
import { FacilitiesPage } from './pages/FacilitiesPage';
import { RentConfigurationPage } from './pages/RentConfigurationPage';
import { PaymentSettingsPage } from './pages/PaymentSettingsPage';
import { HostelPoliciesPage } from './pages/HostelPoliciesPage';
import { BackupsPage, SyncCenterPage } from './pages/SyncAndBackupPages';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { WebsiteEditorPage } from './pages/WebsiteEditorPage';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const RequirePermission: React.FC<{ permission: string; children: React.ReactNode }> = ({
  permission,
  children,
}) => {
  const { hasPermission, user } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Access Restricted</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Your current role ({user?.roleLabel || user?.role}) or offline mode does not permit access to this module (<span className="font-mono text-xs">{permission}</span>).
        </CardContent>
      </Card>
    );
  }
  return <>{children}</>;
};

const RequireAnyPermission: React.FC<{ permissions: string[]; children: React.ReactNode }> = ({
  permissions,
  children,
}) => {
  const { hasPermission, user } = useAuth();
  if (!permissions.some((p) => hasPermission(p))) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Access Restricted</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Your current role ({user?.roleLabel || user?.role}) or offline mode does not permit access to this module (<span className="font-mono text-xs">{permissions.join(' | ')}</span>).
        </CardContent>
      </Card>
    );
  }
  return <>{children}</>;
};

const RoleDashboardRedirect: React.FC = () => {
  const { user } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  return <Navigate to={isResidentRole ? '/resident/dashboard' : '/admin/dashboard'} replace />;
};

const RequireAdminDashboard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  if ((user?.roleName || user?.role) === 'RESIDENT') {
    return <Navigate to="/resident/dashboard" replace />;
  }
  return <>{children}</>;
};

const RequireResidentDashboard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  if ((user?.roleName || user?.role) !== 'RESIDENT') {
    return <Navigate to="/admin/dashboard" replace />;
  }
  return <>{children}</>;
};

const AuthenticatedApp: React.FC = () => {
  const { user, token } = useAuth();

  if (!user || !token) {
    return (
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/login" element={<AuthGate />} />
        <Route path="/signup" element={<AuthGate />} />
        <Route path="/forgot-password" element={<AuthGate />} />
        <Route path="/reset-password" element={<AuthGate />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/home" element={<HomePage />} />
      <Route
        path="*"
        element={
          <AppShell>
            <Routes>
              <Route path="/" element={<RoleDashboardRedirect />} />
              <Route path="/login" element={<RoleDashboardRedirect />} />
              <Route path="/signup" element={<RoleDashboardRedirect />} />
              <Route path="/forgot-password" element={<RoleDashboardRedirect />} />
              <Route path="/reset-password" element={<RoleDashboardRedirect />} />
              <Route path="/dashboard" element={<RoleDashboardRedirect />} />
        <Route
          path="/admin/dashboard"
          element={
            <RequireAdminDashboard>
              <AdminDashboardPage />
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/resident/dashboard"
          element={
            <RequireResidentDashboard>
              <ResidentDashboardPage />
            </RequireResidentDashboard>
          }
        />
        <Route
          path="/residents"
          element={
            <RequirePermission permission="residents:read">
              <ResidentsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/admissions"
          element={
            <RequirePermission permission="admissions:read">
              <AdmissionsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/rooms-beds"
          element={
            <RequirePermission permission="rooms:read">
              <RoomsBedsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/payments"
          element={
            <RequirePermission permission="payments:read">
              <PaymentsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/expenses"
          element={
            <RequirePermission permission="expenses:read">
              <ExpensesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/staff"
          element={
            <RequirePermission permission="staff:read">
              <StaffPage />
            </RequirePermission>
          }
        />
        <Route
          path="/attendance"
          element={
            <RequirePermission permission="attendance:read">
              <AttendancePage />
            </RequirePermission>
          }
        />
        <Route
          path="/maintenance"
          element={
            <RequirePermission permission="maintenance:read">
              <MaintenancePage />
            </RequirePermission>
          }
        />
        <Route
          path="/visitors"
          element={
            <RequirePermission permission="visitors:read">
              <VisitorsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/food-management"
          element={
            <RequirePermission permission="food:read">
              <FoodManagementPage />
            </RequirePermission>
          }
        />
        <Route
          path="/reports"
          element={
            <RequirePermission permission="reports:view">
              <ReportsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/notifications"
          element={
            <RequirePermission permission="notifications:read">
              <NotificationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/users"
          element={
            <RequirePermission permission="users:read">
              <UsersManagementPage />
            </RequirePermission>
          }
        />
        <Route
          path="/roles"
          element={
            <RequirePermission permission="roles:manage">
              <RolesPermissionsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/hostel-profile"
          element={
            <RequirePermission permission="hostel:configure">
              <HostelProfilePage />
            </RequirePermission>
          }
        />
        <Route
          path="/enquiries"
          element={
            <RequireAdminDashboard>
              <EnquiriesPage />
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/website-editor"
          element={
            <RequireAdminDashboard>
              <RequirePermission permission="hostel:configure">
                <WebsiteEditorPage />
              </RequirePermission>
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/buildings"
          element={
            <RequireAdminDashboard>
              <RequireAnyPermission permissions={['hostel:configure', 'rooms:read']}>
                <BuildingManagementPage />
              </RequireAnyPermission>
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/floors"
          element={
            <RequireAdminDashboard>
              <RequireAnyPermission permissions={['hostel:configure', 'rooms:read']}>
                <FloorManagementPage />
              </RequireAnyPermission>
            </RequireAdminDashboard>
          }
        />
        <Route path="/facilities" element={<FacilitiesPage />} />
        <Route
          path="/rent-configuration"
          element={
            <RequireAdminDashboard>
              <RequireAnyPermission
                permissions={['hostel:configure', 'invoices:read', 'admissions:read', 'payments:approve']}
              >
                <RentConfigurationPage />
              </RequireAnyPermission>
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/payment-settings"
          element={
            <RequireAnyPermission permissions={['hostel:configure', 'payments:submit', 'payments:approve']}>
              <PaymentSettingsPage />
            </RequireAnyPermission>
          }
        />
        <Route path="/hostel-policies" element={<HostelPoliciesPage />} />
        <Route
          path="/devices"
          element={
            <RequireAdminDashboard>
              <DevicesSessionsPage />
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/sync-center"
          element={
            <RequireAdminDashboard>
              <SyncCenterPage />
            </RequireAdminDashboard>
          }
        />
        <Route
          path="/backups"
          element={
            <RequireAdminDashboard>
              <RequirePermission permission="hostel:configure">
                <BackupsPage />
              </RequirePermission>
            </RequireAdminDashboard>
          }
        />
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route
          path="/settings"
          element={
            <RequirePermission permission="hostel:configure">
              <SettingsPage />
            </RequirePermission>
          }
        />
              <Route path="*" element={<RoleDashboardRedirect />} />
            </Routes>
          </AppShell>
        }
      />
    </Routes>
  );
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AuthenticatedApp />
        </BrowserRouter>
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
}
