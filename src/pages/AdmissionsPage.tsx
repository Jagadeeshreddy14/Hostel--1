import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, FileLock2, Plus, Search, UserPlus } from 'lucide-react';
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
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap flex-1 items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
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
              className="w-40"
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
              className="w-40"
              aria-label="From date"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-40"
              aria-label="To date"
            />
          </div>

          {canAdmit && (
            <Button variant="emerald" onClick={() => setAdmitOpen(true)}>
              <Plus className="h-4 w-4" />
              New Admission
            </Button>
          )}
        </CardContent>
      </Card>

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
                <TableHead>Joining Date</TableHead>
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
                  <TableCell colSpan={8} className="py-12 text-center text-[#5E6C84]">
                    <UserPlus className="mx-auto mb-2 h-6 w-6 text-[#1769D2]/60" />
                    No admissions recorded for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                admissionsQuery.data?.items.map((adm) => (
                  <TableRow key={adm._id}>
                    <TableCell>
                      <div className="font-mono text-xs font-bold text-[#082B59]">
                        {adm.admissionNumber || '—'}
                      </div>
                      <div className="text-[11px] text-[#5E6C84]">
                        {adm.admissionSource || 'WALK_IN'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-[#082B59]">
                        {adm.residentId?.fullName || 'Resident'}
                      </div>
                      <div className="font-mono text-[11px] text-[#5E6C84]">
                        {adm.residentId?.residentCode}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono tabular-nums text-xs">
                        {adm.residentId?.mobile || '—'}
                      </div>
                      <div className="text-[11px] text-[#5E6C84]">
                        KYC: {adm.residentId?.kycStatus || 'PENDING'}{' '}
                        {adm.residentId?.idNumberMasked ? `· ${adm.residentId.idNumberMasked}` : ''}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-[#082B59]">
                      Room {adm.roomId?.roomNumber || '—'} · {adm.bedId?.bedCode || '—'}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <div className="font-semibold text-[#082B59]">
                        {formatINR(adm.monthlyRent)}/mo
                      </div>
                      <div className="text-[11px] text-[#5E6C84]">
                        Deposit: {formatINR(adm.securityDeposit)}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                      {formatDateShort(adm.admissionDate)}
                    </TableCell>
                    <TableCell
                      className={`text-xs font-semibold ${
                        adm.status === 'CONFIRMED'
                          ? 'text-[#16A36A]'
                          : adm.status === 'CANCELLED'
                          ? 'text-red-600'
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
                          <FileLock2 className="h-3.5 w-3.5 text-[#1769D2]" />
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
        <div className="flex items-center justify-between text-xs text-[#5E6C84]">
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
