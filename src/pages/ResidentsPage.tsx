import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FileLock2,
  LogOut,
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

export const ResidentsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const roleName = user?.roleName || user?.role || '';
  const isResidentRole = roleName === 'RESIDENT';
  const canWrite = hasPermission('residents:write') && !isResidentRole;
  const canVacate = hasPermission('residents:vacate') && !isResidentRole;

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

  const statsQuery = useQuery({
    queryKey: ['resident-stats'],
    queryFn: () => apiGet<ResidentStatsSummary>('/api/residents/stats/summary'),
    enabled: !isResidentRole,
  });

  const residentsQuery = useQuery({
    queryKey: ['residents', page, search, statusFilter, kycFilter],
    queryFn: () =>
      apiGet<ResidentsResponse>(
        `/api/residents?page=${page}&limit=10&search=${encodeURIComponent(
          search
        )}&status=${encodeURIComponent(statusFilter)}&kycStatus=${encodeURIComponent(kycFilter)}`
      ),
  });

  // Resident Self-Service View (Isolated to own record only)
  if (isResidentRole) {
    const self = residentsQuery.data?.items?.[0] ?? null;
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="p-5">
            {residentsQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : !self ? (
              <p className="text-sm text-slate-600">
                Your resident profile is not linked to an active hostel allocation yet. Contact the hostel office.
              </p>
            ) : (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-mono text-slate-500">{self.residentCode}</p>
                  <h2 className="text-lg font-semibold text-[#0B1F3A]">{self.fullName}</h2>
                  <p className="text-xs text-slate-600">
                    Room &amp; Bed:{' '}
                    <span className="font-mono font-medium text-[#0B1F3A]">
                      {self.roomId ? `${self.roomId.roomNumber} · ${self.bedId?.bedCode || '—'}` : 'Unassigned'}
                    </span>{' '}
                    · Monthly Rent:{' '}
                    <span className="font-semibold tabular-nums">{formatINR(self.monthlyRent)}</span> · KYC:{' '}
                    <span className="font-semibold text-[#059669]">{self.kycStatus}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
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

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Records</span>
              <Users className="h-4 w-4 text-[#0B1F3A]" />
            </div>
            <p className="mt-1 text-xl font-semibold text-[#0B1F3A] tabular-nums">
              {stats?.totalResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Active Residents</span>
              <UserCheck className="h-4 w-4 text-[#059669]" />
            </div>
            <p className="mt-1 text-xl font-semibold text-[#059669] tabular-nums">
              {stats?.activeResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Notice Period</span>
              <LogOut className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1 text-xl font-semibold text-amber-700 tabular-nums">
              {stats?.noticePeriodResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Vacated Archive</span>
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-1 text-xl font-semibold text-slate-700 tabular-nums">
              {stats?.vacatedResidents ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pending KYC</span>
              <ShieldCheck className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1 text-xl font-semibold text-[#0B1F3A] tabular-nums">
              {stats?.pendingKyc ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {provisionalItems.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {provisionalItems.length} provisional offline resident/admission entry pending cloud sync. Sync from the top connectivity bar once internet is available.
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
          <SelectField
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
            aria-label="Filter resident status"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="NOTICE_PERIOD">Notice Period</option>
            <option value="VACATED">Vacated Archive</option>
          </SelectField>
          <SelectField
            value={kycFilter}
            onChange={(e) => {
              setKycFilter(e.target.value);
              setPage(1);
            }}
            className="w-40"
            aria-label="Filter KYC status"
          >
            <option value="">All KYC Status</option>
            <option value="PENDING">Pending KYC</option>
            <option value="VERIFIED">Verified KYC</option>
            <option value="REJECTED">Rejected KYC</option>
          </SelectField>
        </div>

        {canWrite && (
          <Button variant="emerald" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Resident
          </Button>
        )}
      </div>

      {/* Directory Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Full Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Room / Bed</TableHead>
                <TableHead>Monthly Rent</TableHead>
                <TableHead>KYC</TableHead>
                <TableHead>Joining Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {residentsQuery.isLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={9}>
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : (residentsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-slate-500">
                    No resident records match your filters.
                  </TableCell>
                </TableRow>
              ) : (
                residentsQuery.data?.items.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell className="font-mono font-medium text-[#0B1F3A]">
                      {r.residentCode}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">
                      <div>{r.fullName}</div>
                      {r.organizationOrInstitution && (
                        <div className="text-[11px] text-slate-500">{r.organizationOrInstitution}</div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{r.mobile}</TableCell>
                    <TableCell className="font-mono">
                      {r.roomId ? `${r.roomId.roomNumber} · ${r.bedId?.bedCode || '—'}` : 'Unassigned'}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatINR(r.monthlyRent)}</TableCell>
                    <TableCell>
                      <span
                        className={`text-xs font-semibold ${
                          r.kycStatus === 'VERIFIED'
                            ? 'text-[#059669]'
                            : r.kycStatus === 'REJECTED'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {r.kycStatus}
                      </span>
                      {r.idNumberMasked && (
                        <div className="font-mono text-[11px] text-slate-500">{r.idNumberMasked}</div>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(r.joiningDate)}</TableCell>
                    <TableCell
                      className={`font-medium ${
                        r.status === 'ACTIVE'
                          ? 'text-[#059669]'
                          : r.status === 'NOTICE_PERIOD'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {r.status}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setProfileTarget({ id: r._id, tab: 'OVERVIEW' })}
                      >
                        <FileLock2 className="h-3.5 w-3.5" />
                        Profile &amp; KYC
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
        <div className="flex items-center justify-between text-xs text-slate-600">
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
