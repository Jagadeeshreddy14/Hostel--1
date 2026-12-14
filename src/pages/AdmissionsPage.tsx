import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface AdmissionsResponse {
  items: Array<{
    _id: string;
    admissionDate: string;
    monthlyRent: number;
    securityDeposit: number;
    status: string;
    residentId?: { fullName: string; residentCode: string; mobile: string };
    roomId?: { roomNumber: string; building: string; sharingType: number };
    bedId?: { bedCode: string };
  }>;
  pagination: { page: number; total: number; totalPages: number };
}

interface BedsResponse {
  items: Array<{
    _id: string;
    bedCode: string;
    roomId?: { roomNumber: string; monthlyRent: number; sharingType: number };
  }>;
}

export const AdmissionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
    emergencyContact: '',
    bedId: '',
    monthlyRent: '6500',
    securityDeposit: '5000',
    notes: '',
  });

  const admissionsQuery = useQuery({
    queryKey: ['admissions', page, search, fromDate, toDate],
    queryFn: () =>
      apiGet<AdmissionsResponse>(
        `/api/admissions?page=${page}&limit=10&search=${encodeURIComponent(search)}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`
      ),
  });

  const vacantBedsQuery = useQuery({
    queryKey: ['vacant-beds-admissions'],
    queryFn: () => apiGet<BedsResponse>('/api/beds?status=VACANT&limit=100'),
    enabled: open,
  });

  const admitMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/admissions', 'POST', {
        fullName: form.fullName,
        mobile: form.mobile,
        emergencyContact: form.emergencyContact,
        bedId: form.bedId,
        monthlyRent: Number(form.monthlyRent),
        securityDeposit: Number(form.securityDeposit),
        notes: form.notes,
      }),
    onSuccess: () => {
      toast.success('Admission confirmed and bed locked.');
      setOpen(false);
      setForm({
        fullName: '',
        mobile: '',
        emergencyContact: '',
        bedId: '',
        monthlyRent: '6500',
        securityDeposit: '5000',
        notes: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['admissions'] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Admission failed.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search resident..."
              className="pl-9"
            />
          </div>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-40"
            aria-label="From date"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-40"
            aria-label="To date"
          />
        </div>
        <Button variant="emerald" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          New Admission
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Room / Bed</TableHead>
                <TableHead>Monthly Rent</TableHead>
                <TableHead>Deposit</TableHead>
                <TableHead>Admission Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admissionsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (admissionsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                    No admissions recorded for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                admissionsQuery.data?.items.map((adm) => (
                  <TableRow key={adm._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">
                      {adm.residentId?.fullName || 'Resident'}
                      <div className="font-mono text-[11px] text-slate-500">
                        {adm.residentId?.residentCode}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {adm.residentId?.mobile || '—'}
                    </TableCell>
                    <TableCell className="font-mono">
                      {adm.roomId?.roomNumber || '—'} · {adm.bedId?.bedCode || '—'}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatINR(adm.monthlyRent)}</TableCell>
                    <TableCell className="tabular-nums">{formatINR(adm.securityDeposit)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(adm.admissionDate)}</TableCell>
                    <TableCell className="font-medium text-[#059669]">{adm.status}</TableCell>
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
            <DialogTitle>Confirm New Admission</DialogTitle>
            <DialogDescription>
              Allocates a vacant bed inside a MongoDB transaction to prevent duplicate bed booking.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              admitMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Resident Full Name</Label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Mobile</Label>
                <Input
                  required
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Emergency Contact</Label>
                <Input
                  required
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Select Vacant Bed</Label>
              <SelectField
                required
                value={form.bedId}
                onChange={(e) => {
                  const chosen = vacantBedsQuery.data?.items.find((b) => b._id === e.target.value);
                  setForm({
                    ...form,
                    bedId: e.target.value,
                    monthlyRent: chosen?.roomId?.monthlyRent
                      ? String(chosen.roomId.monthlyRent)
                      : form.monthlyRent,
                  });
                }}
              >
                <option value="">Choose a vacant bed...</option>
                {(vacantBedsQuery.data?.items ?? []).map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedCode} — Room {b.roomId?.roomNumber} ({b.roomId?.sharingType}-Sharing ·{' '}
                    {formatINR(b.roomId?.monthlyRent ?? 0)})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Monthly Rent (INR)</Label>
                <Input
                  type="number"
                  required
                  value={form.monthlyRent}
                  onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Security Deposit (INR)</Label>
                <Input
                  type="number"
                  required
                  value={form.securityDeposit}
                  onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={admitMutation.isPending}>
                {admitMutation.isPending ? 'Confirming...' : 'Confirm Admission'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
