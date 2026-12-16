import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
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
  DatabaseBackup,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ChevronDown,
  ExternalLink,
  Home,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { flushOfflineOutbox } from '../../lib/apiClient';
import { getSyncMetadata } from '../../lib/offlineDb';
import { HostelBrandCrest } from '../auth/AuthBrandLogo';
import { Button } from '../ui/button';
import { PWAInstallButton } from '../PWAInstallButton';

export interface SidebarRouteItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: string | null;
  anyPermissions?: string[];
  roles?: string[];
  excludeRoles?: string[];
  group?: 'Overview' | 'Residents & Rooms' | 'Finance' | 'Operations' | 'Administration';
}

export const SIDEBAR_ROUTES: SidebarRouteItem[] = [
  {
    to: '/admin/dashboard',
    label: 'Admin Dashboard',
    icon: LayoutDashboard,
    permission: null,
    excludeRoles: ['RESIDENT'],
    group: 'Overview',
  },
  {
    to: '/resident/dashboard',
    label: 'Resident Dashboard',
    icon: LayoutDashboard,
    permission: null,
    roles: ['RESIDENT'],
    group: 'Overview',
  },
  {
    to: '/residents',
    label: 'Residents',
    icon: Users,
    permission: 'residents:read',
    group: 'Residents & Rooms',
  },
  {
    to: '/admissions',
    label: 'Admissions',
    icon: UserPlus,
    permission: 'admissions:read',
    group: 'Residents & Rooms',
  },
  {
    to: '/rooms-beds',
    label: 'Rooms & Beds',
    icon: BedDouble,
    permission: 'rooms:read',
    group: 'Residents & Rooms',
  },
  {
    to: '/buildings',
    label: 'Buildings',
    icon: Building,
    permission: null,
    anyPermissions: ['hostel:configure', 'rooms:read'],
    excludeRoles: ['RESIDENT'],
    group: 'Residents & Rooms',
  },
  {
    to: '/floors',
    label: 'Floors',
    icon: Layers,
    permission: null,
    anyPermissions: ['hostel:configure', 'rooms:read'],
    excludeRoles: ['RESIDENT'],
    group: 'Residents & Rooms',
  },
  {
    to: '/payments',
    label: 'Payments',
    icon: CreditCard,
    permission: 'payments:read',
    group: 'Finance',
  },
  {
    to: '/expenses',
    label: 'Expenses',
    icon: ReceiptIndianRupee,
    permission: 'expenses:read',
    group: 'Finance',
  },
  {
    to: '/rent-configuration',
    label: 'Rent Plans',
    icon: IndianRupee,
    permission: null,
    anyPermissions: ['hostel:configure', 'invoices:read', 'admissions:read', 'payments:approve'],
    excludeRoles: ['RESIDENT'],
    group: 'Finance',
  },
  {
    to: '/payment-settings',
    label: 'Payment Settings',
    icon: WalletCards,
    permission: null,
    anyPermissions: ['hostel:configure', 'payments:submit', 'payments:approve'],
    group: 'Finance',
  },
  {
    to: '/reports',
    label: 'Reports & Analytics',
    icon: FileBarChart2,
    permission: 'reports:view',
    group: 'Finance',
  },
  {
    to: '/staff',
    label: 'Staff',
    icon: UserCog,
    permission: 'staff:read',
    group: 'Operations',
  },
  {
    to: '/attendance',
    label: 'Attendance',
    icon: CalendarCheck,
    permission: 'attendance:read',
    group: 'Operations',
  },
  {
    to: '/maintenance',
    label: 'Maintenance',
    icon: Wrench,
    permission: 'maintenance:read',
    group: 'Operations',
  },
  {
    to: '/visitors',
    label: 'Visitors',
    icon: UserCheck,
    permission: 'visitors:read',
    group: 'Operations',
  },
  {
    to: '/food-management',
    label: 'Food Management',
    icon: Utensils,
    permission: 'food:read',
    group: 'Operations',
  },
  {
    to: '/notifications',
    label: 'Notifications',
    icon: Bell,
    permission: 'notifications:read',
    group: 'Operations',
  },
  {
    to: '/facilities',
    label: 'Facilities',
    icon: Sparkles,
    permission: null,
    group: 'Operations',
  },
  {
    to: '/hostel-policies',
    label: 'Hostel Policies',
    icon: ScrollText,
    permission: null,
    group: 'Operations',
  },
  {
    to: '/hostel-profile',
    label: 'Hostel Profile',
    icon: Building2,
    permission: 'hostel:configure',
    group: 'Administration',
  },
  {
    to: '/website-editor',
    label: 'Website Editor',
    icon: Palette,
    permission: 'hostel:configure',
    excludeRoles: ['RESIDENT'],
    group: 'Administration',
  },
  {
    to: '/users',
    label: 'Users & Access',
    icon: UsersRound,
    permission: 'users:read',
    group: 'Administration',
  },
  {
    to: '/roles',
    label: 'Roles & Permissions',
    icon: Shield,
    permission: 'roles:manage',
    group: 'Administration',
  },
  {
    to: '/devices',
    label: 'Devices & Sessions',
    icon: Laptop,
    permission: null,
    excludeRoles: ['RESIDENT'],
    group: 'Administration',
  },
  {
    to: '/sync-center',
    label: 'Sync Center',
    icon: RefreshCw,
    permission: null,
    excludeRoles: ['RESIDENT'],
    group: 'Administration',
  },
  {
    to: '/backups',
    label: 'Encrypted Backups',
    icon: DatabaseBackup,
    permission: 'hostel:configure',
    excludeRoles: ['RESIDENT'],
    group: 'Administration',
  },
  {
    to: '/change-password',
    label: 'Change Password',
    icon: KeyRound,
    permission: null,
    group: 'Administration',
  },
  {
    to: '/settings',
    label: 'General Settings',
    icon: Settings,
    permission: 'hostel:configure',
    group: 'Administration',
  },
];

const GROUP_ORDER: Array<NonNullable<SidebarRouteItem['group']>> = [
  'Overview',
  'Residents & Rooms',
  'Finance',
  'Operations',
  'Administration',
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authMode, hasPermission, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hms_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncMeta, setSyncMeta] = useState<{
    lastSyncAt: string | null;
    pendingCount: number;
    conflictCount: number;
  }>({ lastSyncAt: null, pendingCount: 0, conflictCount: 0 });
  const [syncing, setSyncing] = useState(false);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('hms_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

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
    const onOutsideClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('mousedown', onOutsideClick);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('mousedown', onOutsideClick);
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

  const visibleRoutes = useMemo(
    () =>
      SIDEBAR_ROUTES.filter((item) => {
        if (item.roles && !item.roles.includes(roleName)) return false;
        if (item.excludeRoles && item.excludeRoles.includes(roleName)) return false;
        if (item.anyPermissions && item.anyPermissions.length > 0) {
          return item.anyPermissions.some((perm) => hasPermission(perm));
        }
        return !item.permission || hasPermission(item.permission);
      }),
    [roleName, hasPermission]
  );

  const groupedRoutes = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: visibleRoutes.filter((r) => (r.group || 'Operations') === group),
    })).filter((g) => g.items.length > 0);
  }, [visibleRoutes]);

  const filteredQuickJump = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return visibleRoutes.slice(0, 7);
    return visibleRoutes
      .filter((r) => getRouteLabel(r).toLowerCase().includes(q) || r.to.toLowerCase().includes(q))
      .slice(0, 8);
  }, [quickQuery, visibleRoutes]);

  const currentNav =
    visibleRoutes.find((r) => location.pathname.startsWith(r.to)) ??
    SIDEBAR_ROUTES.find((r) => location.pathname.startsWith(r.to)) ??
    visibleRoutes[0] ??
    SIDEBAR_ROUTES[0];
  const currentTitle = getRouteLabel(currentNav);

  const displayName = user?.name || user?.fullName || 'Operator';
  const displayInitials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'SH';

  const mobileTabs = useMemo(() => {
    const preferred = isResidentRole
      ? ['/resident/dashboard', '/rooms-beds', '/payments', '/notifications']
      : ['/admin/dashboard', '/residents', '/rooms-beds', '/payments'];
    return preferred
      .map((path) => visibleRoutes.find((r) => r.to === path))
      .filter((item): item is SidebarRouteItem => Boolean(item))
      .slice(0, 4);
  }, [isResidentRole, visibleRoutes]);

  return (
    <div className="flex min-h-screen bg-[#F5F7FB] text-[#172B4D]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#082B59]/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex shrink-0 flex-col bg-[#082B59] text-white transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        } w-[272px] ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Sidebar Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link
            to={isResidentRole ? '/resident/dashboard' : '/admin/dashboard'}
            className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'lg:mx-auto' : ''}`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <HostelBrandCrest onDark size="sm" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 lg:block">
                <div className="truncate text-sm font-bold tracking-tight text-white">
                  Sri Srinivasa
                </div>
                <div className="truncate text-[11px] font-medium text-blue-200/80">
                  Boys Hostel HMS
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-blue-100 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg text-blue-200/80 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="hidden lg:flex justify-center border-b border-white/10 py-2">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-blue-200/80 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Hostel Campus Label */}
        {!sidebarCollapsed && (
          <div className="border-b border-white/10 px-4 py-3 bg-white/[0.03]">
            <p className="text-xs font-semibold text-white truncate">
              {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
            </p>
            <p className="mt-0.5 text-[11px] text-blue-200/75 truncate">
              {user?.hostelLocation || 'Dilsukhnagar, Hyderabad'}
            </p>
          </div>
        )}

        {/* Categorized Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4" aria-label="Primary Sidebar">
          {groupedRoutes.map((section) => (
            <div key={section.group}>
              {!sidebarCollapsed && (
                <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-200/55">
                  {section.group}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const label = getRouteLabel(item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={sidebarCollapsed ? label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center ${
                          sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''
                        } gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all whitespace-nowrap ${
                          isActive
                            ? 'bg-[#1769D2] text-white shadow-sm'
                            : 'text-blue-100/80 hover:bg-white/[0.08] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-white' : 'text-emerald-400'
                            }`}
                          />
                          {!sidebarCollapsed && <span className="truncate">{label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Operator Badge */}
        <div className="border-t border-white/10 p-3 bg-white/[0.03]">
          <div className={`flex items-center gap-2.5 ${sidebarCollapsed ? 'lg:justify-center' : ''}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16A36A] text-xs font-bold text-white">
              {displayInitials}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">{displayName}</div>
                <div className="truncate text-[11px] font-medium text-emerald-300">
                  {user?.roleLabel || user?.role || 'Hostel Admin'}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top SaaS Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E5EAF2] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5EAF2] text-[#172B4D] hover:bg-[#F5F7FB] lg:hidden shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#5E6C84]">
                <span className="truncate">{user?.hostelName || 'Sri Srinivasa Boys Hostel'}</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{currentNav.group || 'Portal'}</span>
              </div>
              <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-[#082B59]">
                {currentTitle}
              </h1>
            </div>
          </div>

          {/* Quick Jump Module Search (Desktop/Tablet) */}
          <div ref={searchRef} className="relative hidden md:block w-full max-w-xs lg:max-w-sm">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#5E6C84]" />
              <input
                type="text"
                value={quickQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder="Jump to module (rooms, rent, staff...)"
                aria-label="Quick module search"
                className="h-9 w-full rounded-xl border border-[#E5EAF2] bg-[#F5F7FB] pl-9 pr-3 text-xs text-[#172B4D] placeholder:text-[#5E6C84] transition-colors focus:border-[#1769D2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1769D2]/15"
              />
            </div>

            {searchFocused && (
              <div className="absolute left-0 right-0 top-11 z-50 rounded-2xl border border-[#E5EAF2] bg-white p-1.5 shadow-xl">
                {filteredQuickJump.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#5E6C84]">No matching modules</div>
                ) : (
                  filteredQuickJump.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          setQuickQuery('');
                          navigate(item.to);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium text-[#172B4D] hover:bg-[#F5F7FB] hover:text-[#082B59]"
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="h-3.5 w-3.5 text-[#1769D2] shrink-0" />
                          <span className="truncate">{getRouteLabel(item)}</span>
                        </span>
                        <span className="text-[10px] font-semibold text-[#5E6C84]">
                          {item.group || ''}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {!isResidentRole && (
              <div
                className="hidden xl:flex items-center gap-1.5 rounded-xl border border-[#E5EAF2] bg-[#F5F7FB] px-2.5 py-1.5 text-[11px] font-medium text-[#5E6C84]"
                title={
                  syncMeta.lastSyncAt
                    ? `Last synced ${new Date(syncMeta.lastSyncAt).toLocaleTimeString('en-IN')}`
                    : 'Connection status'
                }
              >
                {isOnline ? (
                  <Wifi className="h-3.5 w-3.5 text-[#16A36A]" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                )}
                <span className="whitespace-nowrap">
                  {authMode === 'OFFLINE_TRUSTED'
                    ? 'Offline Trusted'
                    : isOnline
                    ? 'Online'
                    : 'Offline'}
                </span>
                {syncMeta.pendingCount > 0 && (
                  <span className="tabular-nums font-semibold text-[#082B59]">
                    ({syncMeta.pendingCount} queued)
                  </span>
                )}
              </div>
            )}

            {!isResidentRole && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSyncNow()}
                disabled={syncing || !isOnline}
                title="Sync data"
                className="h-9 px-2.5 sm:px-3"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync</span>
              </Button>
            )}

            {hasPermission('notifications:read') && (
              <Button
                asChild
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-xl"
                title="Notifications"
              >
                <Link to="/notifications" aria-label="Notifications">
                  <Bell className="h-4 w-4 text-[#082B59]" />
                </Link>
              </Button>
            )}

            <PWAInstallButton variant="outline" />

            {/* Profile Menu */}
            {user && (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex h-9 items-center gap-2 rounded-xl border border-[#E5EAF2] bg-white pl-1.5 pr-2.5 text-left hover:bg-[#F5F7FB] transition-colors cursor-pointer"
                  aria-expanded={profileMenuOpen}
                  aria-label="Account menu"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#082B59] text-[10px] font-bold text-white">
                    {displayInitials}
                  </div>
                  <span className="hidden md:inline max-w-[110px] truncate text-xs font-semibold text-[#172B4D]">
                    {displayName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#5E6C84]" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 top-11 z-50 w-60 rounded-2xl border border-[#E5EAF2] bg-white p-2 shadow-xl">
                    <div className="border-b border-[#E5EAF2] px-3 py-2.5 mb-1">
                      <div className="text-xs font-bold text-[#082B59] truncate">{displayName}</div>
                      <div className="text-[11px] text-[#5E6C84] truncate">
                        {user.roleLabel || user.role}
                      </div>
                      {user.email && (
                        <div className="text-[11px] text-[#5E6C84] truncate mt-0.5">
                          {user.email}
                        </div>
                      )}
                    </div>

                    <Link
                      to="/home"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F7FB]"
                    >
                      <span className="flex items-center gap-2">
                        <Home className="h-3.5 w-3.5 text-[#1769D2]" />
                        Public Hostel Website
                      </span>
                      <ExternalLink className="h-3 w-3 text-[#5E6C84]" />
                    </Link>

                    {hasPermission('hostel:configure') && (
                      <Link
                        to="/hostel-profile"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F7FB]"
                      >
                        <Building2 className="h-3.5 w-3.5 text-[#1769D2]" />
                        Hostel Profile
                      </Link>
                    )}

                    <Link
                      to="/change-password"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F7FB]"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#1769D2]" />
                      Change Password
                    </Link>

                    <div className="my-1 border-t border-[#E5EAF2]" />

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {(!isOnline || (!isResidentRole && authMode === 'OFFLINE_TRUSTED')) && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6">
            {!isResidentRole && authMode === 'OFFLINE_TRUSTED'
              ? 'Offline trusted session active — viewing cached data. Payment approvals, user/role administration, device revocation, and password changes remain locked until re-verified online.'
              : isResidentRole
              ? 'Offline mode active — viewing cached personal stay details. Connect to the internet to submit payments or new complaints.'
              : 'Offline mode active — viewing cached records. Permitted operations will queue locally and sync automatically when internet returns.'}
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>

      {/* Mobile Compact Bottom Navigation (<=15% viewport height, touch ergonomic) */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-[#E5EAF2] bg-white px-2 lg:hidden"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-semibold transition-colors ${
                  isActive ? 'text-[#1769D2]' : 'text-[#5E6C84] hover:text-[#082B59]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`h-4 w-4 ${isActive ? 'text-[#1769D2]' : 'text-[#5E6C84]'}`} />
                  <span className="truncate max-w-[68px]">
                    {item.to.includes('dashboard')
                      ? 'Home'
                      : getRouteLabel(item).split(' ')[0]}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-semibold text-[#5E6C84] hover:text-[#082B59]"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
};
