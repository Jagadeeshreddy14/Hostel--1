import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface PaymentsResponse {
  items: Array<{
    _id: string;
    amount: number;
    paymentType: string;
    mode: string;
    utrRef: string;
    paymentDate: string;
    verificationStatus: 'PENDING_APPROVAL' | 'VERIFIED_APPROVED' | 'REJECTED';
    residentId?: { fullName: string; residentCode: string };
  }>;
  pagination: { page: number; total: number; totalPages: number };
}

interface ResidentsLookupResponse {
  items: Array<{ _id: string; fullName: string; residentCode: string; monthlyRent: number }>;
}

export const PaymentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canSubmit = hasPermission('payments:submit');
  const canApprove = hasPermission('payments:approve') && !isResidentRole;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    residentId: '',
    amount: '6500',
    paymentType: 'MONTHLY_RENT',
    mode: 'UPI',
    utrRef: '',
    notes: '',
  });

  const paymentsQuery = useQuery({
    queryKey: ['payments', page, search, statusFilter],
    queryFn: () =>
      apiGet<PaymentsResponse>(
        `/api/payments?page=${page}&limit=10&search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const residentsLookup = useQuery({
    queryKey: ['residents-lookup', isResidentRole ? 'self' : 'all'],
    queryFn: () =>
      apiGet<ResidentsLookupResponse>(
        isResidentRole ? '/api/residents?limit=1' : '/api/residents?status=ACTIVE&limit=100'
      ),
    enabled: open || isResidentRole,
  });

  const ownResident = isResidentRole ? residentsLookup.data?.items?.[0] : undefined;

  useEffect(() => {
    if (isResidentRole && ownResident) {
      setForm((prev) => ({
        ...prev,
        residentId: ownResident._id,
        amount: prev.residentId === ownResident._id ? prev.amount : String(ownResident.monthlyRent || 6500),
      }));
    }
  }, [isResidentRole, ownResident]);

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/payments', 'POST', {
        residentId: form.residentId,
        amount: Number(form.amount),
        paymentType: form.paymentType,
        mode: form.mode,
        utrRef: form.utrRef,
        notes: form.notes,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: () => {
      toast.success('Payment recorded as Pending Approval until admin/accountant verification.');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Payment submission failed.'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/payments/${id}/approve`, 'POST'),
    onSuccess: () => {
      toast.success('Payment verified and credited to income.');
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-income'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Approval failed.'),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/payments/${id}/reject`, 'POST'),
    onSuccess: () => {
      toast.success('Payment marked rejected.');
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Rejection failed.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident or UTR..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
            aria-label="Filter verification status"
          >
            <option value="">All Verification States</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="VERIFIED_APPROVED">Verified Approved</option>
            <option value="REJECTED">Rejected</option>
          </SelectField>
        </div>
        {canSubmit && (
          <Button variant="emerald" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Record Payment
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Mode / UTR</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Verification Status</TableHead>
                <TableHead className="text-right">Approval</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paymentsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (paymentsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                    No payment entries recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                paymentsQuery.data?.items.map((p) => (
                  <TableRow key={p._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">
                      {p.residentId?.fullName || 'Resident'}
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.residentId?.residentCode}
                      </div>
                    </TableCell>
                    <TableCell>{p.paymentType.replaceAll('_', ' ')}</TableCell>
                    <TableCell>
                      <div>{p.mode}</div>
                      {p.utrRef && <div className="font-mono text-[11px] text-slate-500">{p.utrRef}</div>}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold">{formatINR(p.amount)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(p.paymentDate)}</TableCell>
                    <TableCell
                      className={
                        p.verificationStatus === 'VERIFIED_APPROVED'
                          ? 'font-medium text-[#059669]'
                          : p.verificationStatus === 'REJECTED'
                          ? 'font-medium text-red-600'
                          : 'font-medium text-amber-700'
                      }
                    >
                      {p.verificationStatus.replaceAll('_', ' ')}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      {p.verificationStatus === 'PENDING_APPROVAL' && canApprove && (
                        <>
                          <Button
                            variant="emerald"
                            size="sm"
                            onClick={() => approveMutation.mutate(p._id)}
                          >
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => rejectMutation.mutate(p._id)}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Rent / Deposit Payment</DialogTitle>
            <DialogDescription>
              Entries &amp; uploaded screenshots enter Pending Approval until explicitly verified by Admin or Accountant.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Resident</Label>
              {isResidentRole ? (
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-[#0B1F3A]">
                  {ownResident
                    ? `${ownResident.fullName} (${ownResident.residentCode})`
                    : 'Loading your resident profile...'}
                </div>
              ) : (
                <SelectField
                  required
                  value={form.residentId}
                  onChange={(e) => {
                    const res = residentsLookup.data?.items.find((r) => r._id === e.target.value);
                    setForm({
                      ...form,
                      residentId: e.target.value,
                      amount: res ? String(res.monthlyRent) : form.amount,
                    });
                  }}
                >
                  <option value="">Select active resident...</option>
                  {(residentsLookup.data?.items ?? []).map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.fullName} ({r.residentCode})
                    </option>
                  ))}
                </SelectField>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount (INR)</Label>
                <Input
                  type="number"
                  required
                  min={1}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Mode</Label>
                <SelectField
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value })}
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </SelectField>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>UTR / Reference Number</Label>
              <Input
                value={form.utrRef}
                onChange={(e) => setForm({ ...form, utrRef: e.target.value })}
                placeholder="Optional UPI / bank reference"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Submit Entry
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
