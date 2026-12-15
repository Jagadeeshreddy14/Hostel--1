import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { useAuth } from '../context/AuthContext';

export const StaffPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', roleTitle: '', mobile: '', monthlySalary: '' });

  const staffQuery = useQuery({
    queryKey: ['staff'],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          fullName: string;
          roleTitle: string;
          mobile: string;
          monthlySalary: number;
          status: string;
        }>;
      }>('/api/staff?limit=50'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/staff', 'POST', {
        fullName: form.fullName,
        roleTitle: form.roleTitle,
        mobile: form.mobile,
        monthlySalary: Number(form.monthlySalary),
      }),
    onSuccess: () => {
      toast.success('Staff member added.');
      setOpen(false);
      setForm({ fullName: '', roleTitle: '', mobile: '', monthlySalary: '' });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add staff.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="emerald" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Staff
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Monthly Salary</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={5}><Skeleton className="h-6 w-full" /></TableCell>
                </TableRow>
              ) : (staffQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-slate-500">
                    No staff members registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                staffQuery.data?.items.map((s) => (
                  <TableRow key={s._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">{s.fullName}</TableCell>
                    <TableCell>{s.roleTitle}</TableCell>
                    <TableCell className="font-mono tabular-nums">{s.mobile}</TableCell>
                    <TableCell className="tabular-nums">{formatINR(s.monthlySalary)}</TableCell>
                    <TableCell className="text-[#059669] font-medium">{s.status}</TableCell>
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
            <DialogTitle>Register Staff Member</DialogTitle>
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
              <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role / Designation</Label>
                <Input required value={form.roleTitle} onChange={(e) => setForm({ ...form, roleTitle: e.target.value })} placeholder="Warden / Cook" />
              </div>
              <div className="space-y-1.5">
                <Label>Mobile</Label>
                <Input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Monthly Salary (INR)</Label>
              <Input type="number" required min={0} value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const AttendancePage: React.FC = () => {
  const queryClient = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [dateFilter, setDateFilter] = useState(today);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ staffId: '', date: today, status: 'PRESENT' });

  const attendanceQuery = useQuery({
    queryKey: ['attendance', dateFilter],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          date: string;
          status: string;
          staffId?: { fullName: string; roleTitle: string };
        }>;
      }>(`/api/attendance?date=${encodeURIComponent(dateFilter)}`),
  });

  const staffLookup = useQuery({
    queryKey: ['staff-lookup'],
    queryFn: () => apiGet<{ items: Array<{ _id: string; fullName: string; roleTitle: string }> }>('/api/staff?limit=100'),
    enabled: open,
  });

  const markMutation = useMutation({
    mutationFn: () => apiSend('/api/attendance', 'POST', form),
    onSuccess: () => {
      toast.success('Attendance saved.');
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save attendance.'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-44" />
        <Button variant="emerald" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Mark Attendance
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Staff Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(attendanceQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-slate-500">
                    No attendance marked for {dateFilter}.
                  </TableCell>
                </TableRow>
              ) : (
                attendanceQuery.data?.items.map((a) => (
                  <TableRow key={a._id}>
                    <TableCell className="font-mono tabular-nums">{a.date}</TableCell>
                    <TableCell className="font-medium text-[#0B1F3A]">{a.staffId?.fullName || 'Staff'}</TableCell>
                    <TableCell>{a.staffId?.roleTitle || '—'}</TableCell>
                    <TableCell className="font-medium text-[#059669]">{a.status}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark Staff Attendance</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); markMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Staff Member</Label>
              <SelectField required value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })}>
                <option value="">Select staff...</option>
                {(staffLookup.data?.items ?? []).map((s) => (
                  <option key={s._id} value={s._id}>{s.fullName} ({s.roleTitle})</option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <SelectField value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="LEAVE">Leave</option>
                </SelectField>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="emerald">Save</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const MaintenancePage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canManageStatus = !isResidentRole && hasPermission('maintenance:write');
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'PLUMBING', priority: 'MEDIUM' });

  const maintQuery = useQuery({
    queryKey: ['maintenance', statusFilter],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          title: string;
          category: string;
          priority: string;
          status: string;
          reportedAt: string;
        }>;
      }>(`/api/maintenance?limit=50&status=${encodeURIComponent(statusFilter)}`),
  });

  const createMutation = useMutation({
    mutationFn: () => apiSend('/api/maintenance', 'POST', form, { entityType: 'MAINTENANCE' }),
    onSuccess: (res: unknown) => {
      const queued = (res as { queuedOffline?: boolean })?.queuedOffline;
      toast.success(queued ? 'Queued offline in IndexedDB outbox.' : 'Maintenance ticket logged.');
      setOpen(false);
      setForm({ title: '', category: 'PLUMBING', priority: 'MEDIUM' });
      void queryClient.invalidateQueries({ queryKey: ['maintenance'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Ticket failed.'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiSend(`/api/maintenance/${id}`, 'PATCH', { status }),
    onSuccess: () => {
      toast.success('Ticket status updated.');
      void queryClient.invalidateQueries({ queryKey: ['maintenance'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SelectField value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="">All Tickets</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
        </SelectField>
        <Button variant="emerald" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          {isResidentRole ? 'Raise Complaint' : 'Log Maintenance'}
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Issue</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Reported</TableHead>
                <TableHead>Status</TableHead>
                {canManageStatus && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(maintQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={canManageStatus ? 6 : 5} className="py-10 text-center text-slate-500">
                    No maintenance tickets logged.
                  </TableCell>
                </TableRow>
              ) : (
                maintQuery.data?.items.map((t) => (
                  <TableRow key={t._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">{t.title}</TableCell>
                    <TableCell>{t.category}</TableCell>
                    <TableCell>{t.priority}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(t.reportedAt)}</TableCell>
                    <TableCell className="font-medium">{t.status}</TableCell>
                    {canManageStatus && (
                      <TableCell className="text-right">
                        {t.status !== 'RESOLVED' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              updateStatus.mutate({
                                id: t._id,
                                status: t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED',
                              })
                            }
                          >
                            {t.status === 'OPEN' ? 'Start Work' : 'Mark Resolved'}
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log Maintenance Request</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Issue Title</Label>
              <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Room 104 geyser repair" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <SelectField value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="PLUMBING">Plumbing</option>
                  <option value="ELECTRICAL">Electrical</option>
                  <option value="CLEANING">Cleaning</option>
                  <option value="CARPENTRY">Carpentry</option>
                  <option value="INTERNET">Internet</option>
                  <option value="OTHER">Other</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <SelectField value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                </SelectField>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="emerald">Submit Ticket</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const VisitorsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ residentId: '', visitorName: '', visitorMobile: '', purpose: '' });

  const visitorsQuery = useQuery({
    queryKey: ['visitors'],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          visitorName: string;
          visitorMobile: string;
          purpose: string;
          checkInAt: string;
          checkOutAt: string | null;
          residentId?: { fullName: string; residentCode: string };
        }>;
      }>('/api/visitors?limit=50'),
  });

  const residentsLookup = useQuery({
    queryKey: ['residents-visitors'],
    queryFn: () => apiGet<{ items: Array<{ _id: string; fullName: string; residentCode: string }> }>('/api/residents?status=ACTIVE&limit=100'),
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: () => apiSend('/api/visitors', 'POST', form, { entityType: 'VISITOR' }),
    onSuccess: (res: unknown) => {
      const queued = (res as { queuedOffline?: boolean })?.queuedOffline;
      toast.success(queued ? 'Visitor queued offline in IndexedDB outbox.' : 'Visitor checked in.');
      setOpen(false);
      setForm({ residentId: '', visitorName: '', visitorMobile: '', purpose: '' });
      void queryClient.invalidateQueries({ queryKey: ['visitors'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Visitor entry failed.'),
  });

  const checkoutMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/visitors/${id}/checkout`, 'PATCH'),
    onSuccess: () => {
      toast.success('Visitor checked out.');
      void queryClient.invalidateQueries({ queryKey: ['visitors'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="emerald" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Log Visitor
        </Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Visitor Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Visiting Resident</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Check-In</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(visitorsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    No visitor logs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                visitorsQuery.data?.items.map((v) => (
                  <TableRow key={v._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">{v.visitorName}</TableCell>
                    <TableCell className="font-mono tabular-nums">{v.visitorMobile}</TableCell>
                    <TableCell>{v.residentId?.fullName || 'Resident'}</TableCell>
                    <TableCell>{v.purpose}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(v.checkInAt)}</TableCell>
                    <TableCell className="text-right">
                      {v.checkOutAt ? (
                        <span className="text-slate-500">Checked Out</span>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => checkoutMutation.mutate(v._id)}>
                          Check Out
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Log Hostel Visitor</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Visiting Resident</Label>
              <SelectField required value={form.residentId} onChange={(e) => setForm({ ...form, residentId: e.target.value })}>
                <option value="">Select resident...</option>
                {(residentsLookup.data?.items ?? []).map((r) => (
                  <option key={r._id} value={r._id}>{r.fullName} ({r.residentCode})</option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Visitor Name</Label>
                <Input required value={form.visitorName} onChange={(e) => setForm({ ...form, visitorName: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Visitor Mobile</Label>
                <Input required value={form.visitorMobile} onChange={(e) => setForm({ ...form, visitorMobile: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Purpose</Label>
              <Input required value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="emerald">Check In</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
