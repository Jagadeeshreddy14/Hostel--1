import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  BedDouble,
  CreditCard,
  ReceiptIndianRupee,
  UserCog,
  CalendarCheck,
  Wrench,
  UserCheck,
  Utensils,
  FileBarChart2,
  Bell,
  Settings,
  Building2,
  Menu,
  X,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Shield,
  Laptop,
  KeyRound,
  UsersRound,
  Building,
  Layers,
  Sparkles,
  IndianRupee,
  WalletCards,
  ScrollText,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { flushOfflineOutbox } from '../../lib/apiClient';
import { getSyncMetadata } from '../../lib/offlineDb';
import { Button } from '../ui/button';

export interface SidebarRouteItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string | null;
  anyPermissions?: string[];
  roles?: string[];
  excludeRoles?: string[];
}

export const SIDEBAR_ROUTES: SidebarRouteItem[] = [
  {
    to: '/admin/dashboard',
    label: 'Admin Dashboard',
    icon: LayoutDashboard,
    permission: null,
    excludeRoles: ['RESIDENT'],
  },
  {
    to: '/resident/dashboard',
    label: 'Resident Dashboard',
    icon: LayoutDashboard,
    permission: null,
    roles: ['RESIDENT'],
  },
  { to: '/residents', label: 'Residents', icon: Users, permission: 'residents:read' },
  { to: '/admissions', label: 'Admissions', icon: UserPlus, permission: 'admissions:read' },
  { to: '/rooms-beds', label: 'Rooms & Beds', icon: BedDouble, permission: 'rooms:read' },
  { to: '/payments', label: 'Payments', icon: CreditCard, permission: 'payments:read' },
  { to: '/expenses', label: 'Expenses', icon: ReceiptIndianRupee, permission: 'expenses:read' },
  { to: '/staff', label: 'Staff', icon: UserCog, permission: 'staff:read' },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck, permission: 'attendance:read' },
  { to: '/maintenance', label: 'Maintenance', icon: Wrench, permission: 'maintenance:read' },
  { to: '/visitors', label: 'Visitors', icon: UserCheck, permission: 'visitors:read' },
  { to: '/food-management', label: 'Food Management', icon: Utensils, permission: 'food:read' },
  { to: '/reports', label: 'Reports', icon: FileBarChart2, permission: 'reports:view' },
  { to: '/notifications', label: 'Notifications', icon: Bell, permission: 'notifications:read' },
  { to: '/hostel-profile', label: 'Hostel Profile', icon: Building2, permission: 'hostel:configure' },
  {
    to: '/buildings',
    label: 'Buildings',
    icon: Building,
    permission: null,
    anyPermissions: ['hostel:configure', 'rooms:read'],
    excludeRoles: ['RESIDENT'],
  },
  {
    to: '/floors',
    label: 'Floors',
    icon: Layers,
    permission: null,
    anyPermissions: ['hostel:configure', 'rooms:read'],
    excludeRoles: ['RESIDENT'],
  },
  { to: '/facilities', label: 'Facilities', icon: Sparkles, permission: null },
  {
    to: '/rent-configuration',
    label: 'Rent Plans',
    icon: IndianRupee,
    permission: null,
    anyPermissions: ['hostel:configure', 'invoices:read', 'admissions:read', 'payments:approve'],
    excludeRoles: ['RESIDENT'],
  },
  {
    to: '/payment-settings',
    label: 'Payment Settings',
    icon: WalletCards,
    permission: null,
    anyPermissions: ['hostel:configure', 'payments:submit', 'payments:approve'],
  },
  { to: '/hostel-policies', label: 'Hostel Policies', icon: ScrollText, permission: null },
  { to: '/users', label: 'Users & Access', icon: UsersRound, permission: 'users:read' },
  { to: '/roles', label: 'Roles & Permissions', icon: Shield, permission: 'roles:manage' },
  {
    to: '/devices',
    label: 'Devices & Sessions',
    icon: Laptop,
    permission: null,
    excludeRoles: ['RESIDENT'],
  },
  { to: '/change-password', label: 'Change Password', icon: KeyRound, permission: null },
  { to: '/settings', label: 'General Settings', icon: Settings, permission: 'hostel:configure' },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authMode, hasPermission, logout } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncMeta, setSyncMeta] = useState<{
    lastSyncAt: string | null;
    pendingCount: number;
    conflictCount: number;
  }>({ lastSyncAt: null, pendingCount: 0, conflictCount: 0 });
  const [syncing, setSyncing] = useState(false);

  const refreshSyncMeta = async () => {
    const meta = await getSyncMetadata();
    setSyncMeta(meta);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const result = await flushOfflineOutbox();
      await queryClient.invalidateQueries();
      await refreshSyncMeta();
      if (result.applied > 0 || result.conflicts > 0) {
        toast.success(
          `Sync complete: ${result.applied} applied, ${result.conflicts} conflict(s) flagged.`
        );
      } else {
        toast.success('Data synchronized with cloud database.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    void refreshSyncMeta();
    const interval = window.setInterval(() => {
      void refreshSyncMeta();
    }, 5000);

    const onOnline = () => {
      setIsOnline(true);
      void handleSyncNow();
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const roleName = user?.roleName || user?.role || '';
  const isResidentRole = roleName === 'RESIDENT';

  const RESIDENT_ROUTE_LABELS: Record<string, string> = {
    '/resident/dashboard': 'Resident Dashboard',
    '/residents': 'My Profile & KYC',
    '/rooms-beds': 'My Room & Bed',
    '/payments': 'My Rent & Payments',
    '/maintenance': 'Complaints & Repairs',
    '/food-management': 'Mess Menu',
    '/notifications': 'Notices & Updates',
    '/facilities': 'Hostel Facilities',
    '/payment-settings': 'Payment UPI & QR',
    '/hostel-policies': 'Hostel Rules',
  };

  const getRouteLabel = (item: SidebarRouteItem) =>
    isResidentRole ? RESIDENT_ROUTE_LABELS[item.to] ?? item.label : item.label;

  const visibleRoutes = SIDEBAR_ROUTES.filter((item) => {
    if (item.roles && !item.roles.includes(roleName)) {
      return false;
    }
    if (item.excludeRoles && item.excludeRoles.includes(roleName)) {
      return false;
    }
    if (item.anyPermissions && item.anyPermissions.length > 0) {
      return item.anyPermissions.some((perm) => hasPermission(perm));
    }
    return !item.permission || hasPermission(item.permission);
  });

  const currentNav =
    visibleRoutes.find((r) => location.pathname.startsWith(r.to)) ??
    SIDEBAR_ROUTES.find((r) => location.pathname.startsWith(r.to)) ??
    visibleRoutes[0] ??
    SIDEBAR_ROUTES[0];
  const currentTitle = getRouteLabel(currentNav);

  return (
    <div className="flex min-h-screen bg-white text-slate-900">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] shrink-0 flex-col bg-[#0B1F3A] text-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#059669] text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight text-white">
              Sri Srinivasa HMS
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-white/10 px-5 py-3.5">
          <p className="text-xs font-semibold text-white truncate">
            {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
          </p>
          <p className="mt-0.5 text-xs text-slate-300 truncate">
            {user?.hostelLocation || 'Dilsukhnagar, Hyderabad'}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto space-y-0.5 px-3 py-3" aria-label="Primary Sidebar">
          {visibleRoutes.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#132D52] text-white border border-emerald-500/40'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0 text-emerald-400" />
                <span className="truncate">{getRouteLabel(item)}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-4 py-3 text-xs text-slate-300">
          <div className="font-medium text-white truncate">
            {user?.name || user?.fullName || 'Operator'}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-400">
            {user?.roleLabel || user?.role || 'Hostel Admin'}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-slate-50/40">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden md:inline text-slate-500 whitespace-nowrap">
                {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
              </span>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-semibold text-[#0B1F3A]">{currentTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-[#059669]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[#D97706]" />
              )}
              <span>
                {!isResidentRole && authMode === 'OFFLINE_TRUSTED'
                  ? 'Offline Trusted'
                  : isOnline
                  ? 'Online'
                  : 'Offline Mode'}
              </span>
              {!isResidentRole && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Pending Sync: {syncMeta.pendingCount}</span>
                  {syncMeta.lastSyncAt && (
                    <>
                      <span aria-hidden="true" className="hidden xl:inline">
                        ·
                      </span>
                      <span className="hidden xl:inline tabular-nums">
                        Synced {new Date(syncMeta.lastSyncAt).toLocaleTimeString('en-IN')}
                      </span>
                    </>
                  )}
                </>
              )}
            </div>

            {!isResidentRole && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSyncNow()}
                disabled={syncing || !isOnline}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync</span>
              </Button>
            )}

            {user && (
              <Button variant="ghost" size="sm" onClick={() => void logout()} title="Sign Out">
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            )}
          </div>
        </header>

        {(!isOnline || (!isResidentRole && authMode === 'OFFLINE_TRUSTED')) && (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-900">
            {!isResidentRole && authMode === 'OFFLINE_TRUSTED'
              ? 'Offline trusted session active — viewing cached data. Payment approvals, user/role administration, device revocation, and password changes remain locked until re-verified online.'
              : isResidentRole
              ? 'Offline mode active — viewing cached personal stay details. Connect to the internet to submit payments or new complaints.'
              : 'Offline mode active — viewing cached records. Permitted operations will queue locally and sync automatically when internet returns without overwriting cloud conflicts.'}
          </div>
        )}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
};
