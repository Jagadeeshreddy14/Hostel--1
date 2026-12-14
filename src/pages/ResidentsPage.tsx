import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface ResidentItem {
  _id: string;
  residentCode: string;
  fullName: string;
  mobile: string;
  emergencyContact: string;
  guardianName?: string;
  joiningDate: string;
  status: 'ACTIVE' | 'VACATED';
  monthlyRent: number;
  securityDeposit: number;
  roomId?: { roomNumber: string; building: string };
  bedId?: { bedCode: string };
}

interface ResidentsResponse {
  items: ResidentItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface BedsResponse {
  items: Array<{
    _id: string;
    bedCode: string;
    status: string;
    roomId?: { roomNumber: string; monthlyRent: number };
  }>;
}

export const ResidentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ResidentItem | null>(null);
  const [vacateTarget, setVacateTarget] = useState<ResidentItem | null>(null);

  const [formState, setFormState] = useState({
    fullName: '',
    mobile: '',
    emergencyContact: '',
    guardianName: '',
    monthlyRent: '6500',
    securityDeposit: '5000',
    bedId: '',
  });
  const [vacateReason, setVacateReason] = useState('Completed Stay');
  const [depositRefunded, setDepositRefunded] = useState('0');

  const residentsQuery = useQuery({
    queryKey: ['residents', page, search, statusFilter],
    queryFn: () =>
      apiGet<ResidentsResponse>(
        `/api/residents?page=${page}&limit=10&search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const vacantBedsQuery = useQuery({
    queryKey: ['vacant-beds'],
    queryFn: () => apiGet<BedsResponse>('/api/beds?status=VACANT&limit=100'),
    enabled: addOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/residents', 'POST', {
        fullName: formState.fullName,
        mobile: formState.mobile,
        emergencyContact: formState.emergencyContact,
        guardianName: formState.guardianName,
        monthlyRent: Number(formState.monthlyRent),
        securityDeposit: Number(formState.securityDeposit),
        bedId: formState.bedId || undefined,
      }),
    onSuccess: () => {
      toast.success('Resident added successfully.');
      setAddOpen(false);
      setFormState({
        fullName: '',
        mobile: '',
        emergencyContact: '',
        guardianName: '',
        monthlyRent: '6500',
        securityDeposit: '5000',
        bedId: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add resident.'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/residents/${editTarget?._id}`, 'PATCH', {
        fullName: formState.fullName,
        mobile: formState.mobile,
        emergencyContact: formState.emergencyContact,
        monthlyRent: Number(formState.monthlyRent),
      }),
    onSuccess: () => {
      toast.success('Resident record updated.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const vacateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/residents/${vacateTarget?._id}/vacate`, 'POST', {
        reason: vacateReason,
        depositRefunded: Number(depositRefunded) || 0,
        duesSettled: true,
      }),
    onSuccess: () => {
      toast.success('Resident vacated and archived (record preserved).');
      setVacateTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Vacate failed.'),
  });

  const openEdit = (r: ResidentItem) => {
    setFormState({
      fullName: r.fullName,
      mobile: r.mobile,
      emergencyContact: r.emergencyContact,
      guardianName: r.guardianName || '',
      monthlyRent: String(r.monthlyRent),
      securityDeposit: String(r.securityDeposit),
      bedId: '',
    });
    setEditTarget(r);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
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
            <option value="VACATED">Vacated</option>
          </SelectField>
        </div>

        <Button variant="emerald" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Resident
        </Button>
      </div>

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
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : (residentsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-500">
                    No resident records found. Click &quot;Add Resident&quot; to register your first resident.
                  </TableCell>
                </TableRow>
              ) : (
                residentsQuery.data?.items.map((r) => (
                  <TableRow key={r._id}>
                    <TableCell className="font-mono font-medium text-[#0B1F3A]">
                      {r.residentCode}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">{r.fullName}</TableCell>
                    <TableCell className="font-mono tabular-nums">{r.mobile}</TableCell>
                    <TableCell className="font-mono">
                      {r.roomId ? `${r.roomId.roomNumber} · ${r.bedId?.bedCode || '—'}` : 'Unassigned'}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatINR(r.monthlyRent)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(r.joiningDate)}</TableCell>
                    <TableCell
                      className={
                        r.status === 'ACTIVE' ? 'font-medium text-[#059669]' : 'text-slate-500'
                      }
                    >
                      {r.status}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => openEdit(r)}>
                        Edit
                      </Button>
                      {r.status === 'ACTIVE' && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            setDepositRefunded(String(r.securityDeposit));
                            setVacateTarget(r);
                          }}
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

      {/* Add Resident Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register New Resident</DialogTitle>
            <DialogDescription>
              Assign an available bed optionally or register resident profile for Sri Srinivasa Boys Hostel.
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
              <Label>Full Name</Label>
              <Input
                required
                value={formState.fullName}
                onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Mobile Number (10 digits)</Label>
                <Input
                  required
                  value={formState.mobile}
                  onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Emergency Contact</Label>
                <Input
                  required
                  value={formState.emergencyContact}
                  onChange={(e) => setFormState({ ...formState, emergencyContact: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Monthly Rent (INR)</Label>
                <Input
                  type="number"
                  required
                  min={0}
                  value={formState.monthlyRent}
                  onChange={(e) => setFormState({ ...formState, monthlyRent: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Security Deposit (INR)</Label>
                <Input
                  type="number"
                  required
                  min={0}
                  value={formState.securityDeposit}
                  onChange={(e) => setFormState({ ...formState, securityDeposit: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Allocate Vacant Bed (Optional)</Label>
              <SelectField
                value={formState.bedId}
                onChange={(e) => setFormState({ ...formState, bedId: e.target.value })}
              >
                <option value="">Assign later</option>
                {(vacantBedsQuery.data?.items ?? []).map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedCode} (Room {b.roomId?.roomNumber || '—'})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving...' : 'Save Resident'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Resident Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Resident · {editTarget?.residentCode}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input
                required
                value={formState.fullName}
                onChange={(e) => setFormState({ ...formState, fullName: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Mobile</Label>
                <Input
                  required
                  value={formState.mobile}
                  onChange={(e) => setFormState({ ...formState, mobile: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Monthly Rent</Label>
                <Input
                  type="number"
                  required
                  value={formState.monthlyRent}
                  onChange={(e) => setFormState({ ...formState, monthlyRent: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                Update
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Vacate Confirmation Dialog */}
      <Dialog open={!!vacateTarget} onOpenChange={(open) => !open && setVacateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Resident Vacating</DialogTitle>
            <DialogDescription>
              This frees the assigned bed and archives {vacateTarget?.fullName}. Resident history and financial records are permanently retained.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              vacateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Vacating Reason</Label>
              <Input
                required
                value={vacateReason}
                onChange={(e) => setVacateReason(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Security Deposit Refunded (INR)</Label>
              <Input
                type="number"
                min={0}
                value={depositRefunded}
                onChange={(e) => setDepositRefunded(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setVacateTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={vacateMutation.isPending}>
                Confirm Vacate
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
