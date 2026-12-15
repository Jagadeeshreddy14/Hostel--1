import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, FileLock2, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { ResidentAdmissionModal } from '../components/residents/ResidentAdmissionModal';
import { ResidentProfileModal } from '../components/residents/ResidentProfileModal';
import type { AdmissionRecordInfo } from '../components/residents/types';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input, Label, SelectField } from '../components/ui/input';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface AdmissionsResponse {
  items: AdmissionRecordInfo[];
  pagination: { page: number; total: number; totalPages: number };
}

export const AdmissionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const roleName = user?.roleName || user?.role || '';
  const isResidentRole = roleName === 'RESIDENT';
  const canAdmit = hasPermission('admissions:write') && !isResidentRole;
  const canCancel =
    !isResidentRole &&
    ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'].includes(roleName) &&
    hasPermission('admissions:write');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [admitOpen, setAdmitOpen] = useState(false);
  const [profileResidentId, setProfileResidentId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AdmissionRecordInfo | null>(null);
  const [cancelReason, setCancelReason] = useState('Resident did not join');

  const admissionsQuery = useQuery({
    queryKey: ['admissions', page, search, statusFilter, fromDate, toDate],
    queryFn: () =>
      apiGet<AdmissionsResponse>(
        `/api/admissions?page=${page}&limit=10&search=${encodeURIComponent(
          search
        )}&status=${encodeURIComponent(statusFilter)}&from=${encodeURIComponent(
          fromDate
        )}&to=${encodeURIComponent(toDate)}`
      ),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/admissions/${cancelTarget?._id}/cancel`, 'POST', {
        reason: cancelReason.trim() || 'Cancelled by admin',
      }),
    onSuccess: () => {
      toast.success('Admission cancelled and bed released to Available.');
      setCancelTarget(null);
      setCancelReason('Resident did not join');
      void queryClient.invalidateQueries({ queryKey: ['admissions'] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Cancel admission failed.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search admission no., resident..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-36"
            aria-label="Filter admission status"
          >
            <option value="">All Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PENDING">Pending</option>
            <option value="CANCELLED">Cancelled</option>
          </SelectField>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="w-36"
            aria-label="From date"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="w-36"
            aria-label="To date"
          />
        </div>

        {canAdmit && (
          <Button variant="emerald" onClick={() => setAdmitOpen(true)}>
            <Plus className="h-4 w-4" />
            New Admission
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Admission No.</TableHead>
                <TableHead>Resident</TableHead>
                <TableHead>Mobile / KYC</TableHead>
                <TableHead>Room / Bed</TableHead>
                <TableHead>Rent / Deposit</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admissionsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={8}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (admissionsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-500">
                    No admissions recorded for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                admissionsQuery.data?.items.map((adm) => (
                  <TableRow key={adm._id}>
                    <TableCell className="font-mono text-xs font-semibold text-[#0B1F3A]">
                      {adm.admissionNumber || '—'}
                      <div className="text-[11px] font-normal text-slate-500">
                        {adm.admissionSource || 'WALK_IN'}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-[#0B1F3A]">
                      {adm.residentId?.fullName || 'Resident'}
                      <div className="font-mono text-[11px] text-slate-500">
                        {adm.residentId?.residentCode}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono tabular-nums">{adm.residentId?.mobile || '—'}</div>
                      <div className="text-[11px] text-slate-500">
                        KYC: {adm.residentId?.kycStatus || 'PENDING'}{' '}
                        {adm.residentId?.idNumberMasked ? `· ${adm.residentId.idNumberMasked}` : ''}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">
                      {adm.roomId?.roomNumber || '—'} · {adm.bedId?.bedCode || '—'}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <div>{formatINR(adm.monthlyRent)}/mo</div>
                      <div className="text-[11px] text-slate-500">
                        Dep: {formatINR(adm.securityDeposit)}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(adm.admissionDate)}</TableCell>
                    <TableCell
                      className={`font-semibold ${
                        adm.status === 'CONFIRMED'
                          ? 'text-[#059669]'
                          : adm.status === 'CANCELLED'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }`}
                    >
                      {adm.status}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      {adm.residentId?._id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setProfileResidentId(adm.residentId?._id || null)}
                        >
                          <FileLock2 className="h-3.5 w-3.5" />
                          Profile &amp; KYC
                        </Button>
                      )}
                      {adm.status !== 'CANCELLED' && canCancel && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setCancelTarget(adm)}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel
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

      {admissionsQuery.data && admissionsQuery.data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Page {admissionsQuery.data.pagination.page} of {admissionsQuery.data.pagination.totalPages} ·{' '}
            {admissionsQuery.data.pagination.total} admissions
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
              disabled={page >= admissionsQuery.data.pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <ResidentAdmissionModal
        open={admitOpen}
        mode="ADMISSION"
        onClose={() => setAdmitOpen(false)}
      />

      <ResidentProfileModal
        residentId={profileResidentId}
        initialTab="KYC"
        onClose={() => setProfileResidentId(null)}
      />

      <Dialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Admission · {cancelTarget?.admissionNumber}</DialogTitle>
            <DialogDescription>
              Cancelling this admission releases Bed {cancelTarget?.bedId?.bedCode || '—'} back to Available and archives the resident entry.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              cancelMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Cancellation Reason</Label>
              <Input
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
                Keep Admission
              </Button>
              <Button type="submit" variant="destructive" disabled={cancelMutation.isPending}>
                {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
