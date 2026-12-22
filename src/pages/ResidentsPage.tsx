import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileLock2,
  LogOut,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiGet } from '../lib/apiClient';
import { listProvisionalAdmissions, type OutboxMutation } from '../lib/offlineDb';
import { formatDateShort, formatINR } from '../lib/utils';
import { ResidentAdmissionModal } from '../components/residents/ResidentAdmissionModal';
import { ResidentProfileModal } from '../components/residents/ResidentProfileModal';
import { SoftVacateModal } from '../components/residents/SoftVacateModal';
import type { ResidentProfile, ResidentStatsSummary } from '../components/residents/types';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, SelectField } from '../components/ui/input';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface ResidentsResponse {
  items: ResidentProfile[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

type ResidentViewTab = 'ALL' | 'NEW_JOINING' | 'ACTIVE' | 'VACATED';

export const ResidentsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const roleName = user?.roleName || user?.role || '';
  const isResidentRole = roleName === 'RESIDENT';
  const canWrite = hasPermission('residents:write') && !isResidentRole;
  const canVacate = hasPermission('residents:vacate') && !isResidentRole;

  const [viewTab, setViewTab] = useState<ResidentViewTab>('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [kycFilter, setKycFilter] = useState('');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [profileTarget, setProfileTarget] = useState<{
    id: string;
    tab: 'OVERVIEW' | 'KYC' | 'HISTORY';
  } | null>(null);
  const [vacateTarget, setVacateTarget] = useState<ResidentProfile | null>(null);
  const [provisionalItems, setProvisionalItems] = useState<OutboxMutation[]>([]);

  useEffect(() => {
    void listProvisionalAdmissions().then(setProvisionalItems);
  }, [addOpen]);

  const effectiveStatus =
    viewTab === 'ACTIVE'
      ? 'ACTIVE'
      : viewTab === 'VACATED'
      ? 'VACATED'
      : statusFilter;

  const statsQuery = useQuery({
    queryKey: ['resident-stats'],
    queryFn: () => apiGet<ResidentStatsSummary>('/api/residents/stats/summary'),
    enabled: !isResidentRole,
  });

  const residentsQuery = useQuery({
    queryKey: ['residents', page, search, effectiveStatus, kycFilter],
    queryFn: () =>
      apiGet<ResidentsResponse>(
        `/api/residents?page=${page}&limit=10&search=${encodeURIComponent(
          search
        )}&status=${encodeURIComponent(effectiveStatus)}&kycStatus=${encodeURIComponent(kycFilter)}`
      ),
  });

  // Resident Self-Service View (Isolated to own record only)
  if (isResidentRole) {
    const self = residentsQuery.data?.items?.[0] ?? null;
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-6">
            {residentsQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : !self ? (
              <p className="text-sm text-[#5E6C84]">
                Your resident profile is not linked to an active hostel allocation yet. Contact the hostel office.
              </p>
            ) : (
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#082B59] text-lg font-bold text-white">
                    {self.photoUrl ? (
                      <img
                        src={self.photoUrl}
                        alt={self.fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      self.fullName.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-[#5E6C84]">{self.residentCode}</p>
                    <h2 className="text-lg font-bold text-[#082B59]">{self.fullName}</h2>
                    <p className="text-xs text-[#5E6C84]">
                      Room &amp; Bed:{' '}
                      <span className="font-mono font-semibold text-[#082B59]">
                        {self.roomId ? `${self.roomId.roomNumber} · ${self.bedId?.bedCode || '—'}` : 'Unassigned'}
                      </span>{' '}
                      · Monthly Rent:{' '}
                      <span className="font-semibold tabular-nums text-[#082B59]">
                        {formatINR(self.monthlyRent)}
                      </span>{' '}
                      · KYC:{' '}
                      <span className="font-semibold text-[#16A36A]">{self.kycStatus}</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProfileTarget({ id: self._id, tab: 'OVERVIEW' })}
                  >
                    View My Profile
                  </Button>
                  <Button
                    variant="emerald"
                    size="sm"
                    onClick={() => setProfileTarget({ id: self._id, tab: 'KYC' })}
                  >
                    <FileLock2 className="h-4 w-4" />
                    My KYC Documents
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <ResidentProfileModal
          residentId={profileTarget?.id ?? null}
          initialTab={profileTarget?.tab ?? 'OVERVIEW'}
          onClose={() => setProfileTarget(null)}
        />
      </div>
    );
  }

  const stats = statsQuery.data;
  const rawItems = residentsQuery.data?.items ?? [];
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const visibleItems =
    viewTab === 'NEW_JOINING'
      ? rawItems.filter((r) => new Date(r.joiningDate).getTime() >= thirtyDaysAgo)
      : rawItems;

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5E6C84]">
              <span>Total Residents</span>
              <Users className="h-4 w-4 text-[#082B59]" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#082B59] tabular-nums">
              {stats?.totalResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5E6C84]">
              <span>Active Residents</span>
              <UserCheck className="h-4 w-4 text-[#16A36A]" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#16A36A] tabular-nums">
              {stats?.activeResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5E6C84]">
              <span>Notice Period</span>
              <LogOut className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
              {stats?.noticePeriodResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5E6C84]">
              <span>Vacated Archive</span>
              <Users className="h-4 w-4 text-[#5E6C84]" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#172B4D] tabular-nums">
              {stats?.vacatedResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5E6C84]">
              <span>Pending KYC</span>
              <ShieldCheck className="h-4 w-4 text-[#1769D2]" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-[#082B59] tabular-nums">
              {stats?.pendingKyc ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {provisionalItems.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {provisionalItems.length} provisional offline resident/admission entry pending cloud sync. Sync from the top connectivity bar once internet is available.
        </div>
      )}

      {/* Segmented Directory Views + Search & Filters */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F7FB] p-1">
              {(
                [
                  { id: 'ALL', label: 'All Residents' },
                  { id: 'NEW_JOINING', label: 'New Joinings (30d)' },
                  { id: 'ACTIVE', label: 'Active Residents' },
                  { id: 'VACATED', label: 'Vacated Residents' },
                ] as Array<{ id: ResidentViewTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setViewTab(tab.id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    viewTab === tab.id
                      ? 'bg-[#082B59] text-white shadow-xs'
                      : 'text-[#5E6C84] hover:text-[#082B59]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {canWrite && (
              <Button variant="emerald" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Add Resident
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, code, mobile..."
                className="pl-9"
              />
            </div>

            {viewTab === 'ALL' && (
              <SelectField
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-44"
                aria-label="Filter resident status"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="NOTICE_PERIOD">Notice Period</option>
                <option value="VACATED">Vacated Archive</option>
              </SelectField>
            )}

            <SelectField
              value={kycFilter}
              onChange={(e) => {
                setKycFilter(e.target.value);
                setPage(1);
              }}
              className="w-44"
              aria-label="Filter KYC status"
            >
              <option value="">All KYC Status</option>
              <option value="PENDING">Pending KYC</option>
              <option value="VERIFIED">Verified KYC</option>
              <option value="REJECTED">Rejected KYC</option>
            </SelectField>
          </div>
        </CardContent>
      </Card>

      {/* Directory Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Room / Bed</TableHead>
                <TableHead>Monthly Rent</TableHead>
                <TableHead>KYC &amp; Aadhaar</TableHead>
                <TableHead>Joining Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {residentsQuery.isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : visibleItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-[#5E6C84]">
                    No resident records match your filters.
                  </TableCell>
                </TableRow>
              ) : (
                visibleItems.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#082B59]/10 text-xs font-bold text-[#082B59]">
                          {r.photoUrl ? (
                            <img
                              src={r.photoUrl}
                              alt={r.fullName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            r.fullName.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#082B59] truncate">{r.fullName}</div>
                          <div className="text-[11px] font-mono text-[#5E6C84]">
                            {r.residentCode}
                            {r.organizationOrInstitution ? ` · ${r.organizationOrInstitution}` : ''}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono tabular-nums text-xs">
                      <a
                        href={`tel:${r.mobile}`}
                        className="inline-flex items-center gap-1.5 font-medium text-[#082B59] hover:underline"
                        title={`Call ${r.fullName}`}
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600" />
                        {r.mobile}
                      </a>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {r.roomId ? (
                        <span className="font-semibold text-[#082B59]">
                          Room {r.roomId.roomNumber} · {r.bedId?.bedCode || '—'}
                        </span>
                      ) : (
                        <span className="text-[#5E6C84]">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold text-[#082B59]">
                      {formatINR(r.monthlyRent)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-semibold ${
                          r.kycStatus === 'VERIFIED'
                            ? 'text-[#16A36A]'
                            : r.kycStatus === 'REJECTED'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {r.kycStatus}
                      </span>
                      {r.idNumberMasked && (
                        <div className="font-mono text-[11px] text-[#5E6C84]">{r.idNumberMasked}</div>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                      {formatDateShort(r.joiningDate)}
                    </TableCell>
                    <TableCell
                      className={`text-xs font-semibold ${
                        r.status === 'ACTIVE'
                          ? 'text-[#16A36A]'
                          : r.status === 'NOTICE_PERIOD'
                          ? 'text-amber-700'
                          : 'text-[#5E6C84]'
                      }`}
                    >
                      {r.status.replaceAll('_', ' ')}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setProfileTarget({ id: r._id, tab: 'OVERVIEW' })}
                      >
                        <FileLock2 className="h-3.5 w-3.5 text-[#1769D2]" />
                        Details &amp; KYC
                      </Button>
                      {r.status !== 'VACATED' && canVacate && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setVacateTarget(r)}
                        >
                          Vacate
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {residentsQuery.data && residentsQuery.data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-[#5E6C84]">
          <span className="tabular-nums">
            Page {residentsQuery.data.pagination.page} of {residentsQuery.data.pagination.totalPages} ·{' '}
            {residentsQuery.data.pagination.total} residents
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= residentsQuery.data.pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <ResidentAdmissionModal
        open={addOpen}
        mode="RESIDENT"
        onClose={() => setAddOpen(false)}
      />

      <ResidentProfileModal
        residentId={profileTarget?.id ?? null}
        initialTab={profileTarget?.tab ?? 'OVERVIEW'}
        onClose={() => setProfileTarget(null)}
        onRequestVacate={(r) => setVacateTarget(r)}
      />

      <SoftVacateModal
        resident={vacateTarget}
        onClose={() => setVacateTarget(null)}
      />
    </div>
  );
};
