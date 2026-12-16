import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck2, Plus, Search, UserCheck, Users, Wrench } from 'lucide-react';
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
  const { hasPermission } = useAuth();
  const canWriteStaff = hasPermission('staff:write');
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    roleTitle: '',
    mobile: '',
    monthlySalary: '',
    status: 'ACTIVE',
  });

  const staffQuery = useQuery({
    queryKey: ['staff', search],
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
      }>(`/api/staff?limit=50&search=${encodeURIComponent(search)}`),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editingId) {
        return apiSend(`/api/staff/${editingId}`, 'PATCH', {
          fullName: form.fullName,
          roleTitle: form.roleTitle,
          mobile: form.mobile,
          monthlySalary: Number(form.monthlySalary),
          status: form.status,
        });
      }
      return apiSend('/api/staff', 'POST', {
        fullName: form.fullName,
        roleTitle: form.roleTitle,
        mobile: form.mobile,
        monthlySalary: Number(form.monthlySalary),
      });
    },
    onSuccess: () => {
      toast.success(editingId ? 'Staff profile updated.' : 'Staff member added.');
      setOpen(false);
      setEditingId(null);
      setForm({ fullName: '', roleTitle: '', mobile: '', monthlySalary: '', status: 'ACTIVE' });
      void queryClient.invalidateQueries({ queryKey: ['staff'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save staff.'),
  });

  const allItems = staffQuery.data?.items ?? [];
  const filteredItems = statusFilter
    ? allItems.filter((s) => (s.status || 'ACTIVE') === statusFilter)
    : allItems;
  const activeCount = allItems.filter((s) => s.status === 'ACTIVE').length;
  const monthlyPayroll = allItems
    .filter((s) => s.status === 'ACTIVE')
    .reduce((sum, s) => sum + Number(s.monthlySalary || 0), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#5E6C84]">Registered Staff</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#082B59]">{allItems.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FB] text-[#082B59]">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#5E6C84]">Active On-Duty Staff</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#16A36A]">{activeCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#16A36A]">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#5E6C84]">Monthly Active Payroll</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#082B59]">
              {formatINR(monthlyPayroll)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                placeholder="Search staff name or role..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="inline-flex rounded-xl bg-[#F5F7FB] p-1">
              {[
                { key: '', label: 'All Staff' },
                { key: 'ACTIVE', label: 'Active' },
                { key: 'INACTIVE', label: 'Inactive' },
              ].map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#082B59] text-white shadow-xs'
                      : 'text-[#5E6C84] hover:text-[#082B59]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {canWriteStaff && (
            <Button
              variant="emerald"
              onClick={() => {
                setEditingId(null);
                setForm({ fullName: '', roleTitle: '', mobile: '', monthlySalary: '', status: 'ACTIVE' });
                setOpen(true);
              }}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Staff
            </Button>
          )}
        </CardContent>
      </Card>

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
                {canWriteStaff && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={canWriteStaff ? 6 : 5}><Skeleton className="h-6 w-full" /></TableCell>
                </TableRow>
              ) : filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canWriteStaff ? 6 : 5} className="py-10 text-center text-[#5E6C84]">
                    No staff members found for this filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((s) => (
                  <TableRow key={s._id}>
                    <TableCell className="font-semibold text-[#082B59]">{s.fullName}</TableCell>
                    <TableCell className="text-[#172B4D]">{s.roleTitle}</TableCell>
                    <TableCell className="font-mono tabular-nums text-[#172B4D]">{s.mobile}</TableCell>
                    <TableCell className="tabular-nums font-semibold text-[#082B59]">{formatINR(s.monthlySalary)}</TableCell>
                    <TableCell className={s.status === 'ACTIVE' ? 'text-[#16A36A] font-semibold' : 'text-[#5E6C84] font-medium'}>
                      {s.status}
                    </TableCell>
                    {canWriteStaff && (
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingId(s._id);
                            setForm({
                              fullName: s.fullName,
                              roleTitle: s.roleTitle,
                              mobile: s.mobile,
                              monthlySalary: String(s.monthlySalary),
                              status: s.status || 'ACTIVE',
                            });
                            setOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditingId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Staff Member' : 'Register Staff Member'}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Monthly Salary (INR)</Label>
                <Input type="number" required min={0} value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} />
              </div>
              {editingId && (
                <div className="space-y-1.5">
                  <Label>Employment Status</Label>
                  <SelectField value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </SelectField>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" variant="emerald" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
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

  const items = attendanceQuery.data?.items ?? [];
  const presentCount = items.filter((a) => a.status === 'PRESENT').length;
  const absentOrLeaveCount = items.filter((a) => a.status !== 'PRESENT').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#5E6C84]">Records for {dateFilter}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#082B59]">{items.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FB] text-[#082B59]">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#5E6C84]">Present</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#16A36A]">{presentCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#5E6C84]">Absent / Half Day / Leave</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{absentOrLeaveCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Label className="text-xs text-[#5E6C84]">Attendance Date:</Label>
            <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-44" />
          </div>
          <Button variant="emerald" onClick={() => setOpen(true)} className="whitespace-nowrap shrink-0">
            <Plus className="h-4 w-4" />
            Mark Attendance
          </Button>
        </CardContent>
      </Card>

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
              {attendanceQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={4}><Skeleton className="h-6 w-full" /></TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-[#5E6C84]">
                    No attendance marked for {dateFilter}.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((a) => (
                  <TableRow key={a._id}>
                    <TableCell className="font-mono tabular-nums text-[#172B4D]">{a.date}</TableCell>
                    <TableCell className="font-semibold text-[#082B59]">{a.staffId?.fullName || 'Staff'}</TableCell>
                    <TableCell className="text-[#5E6C84]">{a.staffId?.roleTitle || '—'}</TableCell>
                    <TableCell
                      className={`font-semibold ${
                        a.status === 'PRESENT'
                          ? 'text-[#16A36A]'
                          : a.status === 'ABSENT'
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }`}
                    >
                      {a.status.replaceAll('_', ' ')}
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
  const [categoryFilter, setCategoryFilter] = useState('');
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
          roomId?: { roomNumber?: string; building?: string } | null;
        }>;
      }>(`/api/maintenance?limit=100&status=${encodeURIComponent(statusFilter)}`),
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

  const rawItems = maintQuery.data?.items ?? [];
  const filteredItems = useMemo(() => {
    if (!categoryFilter) return rawItems;
    return rawItems.filter((t) => t.category === categoryFilter);
  }, [rawItems, categoryFilter]);

  const openCount = rawItems.filter((t) => t.status === 'OPEN').length;
  const inProgressCount = rawItems.filter((t) => t.status === 'IN_PROGRESS').length;
  const resolvedCount = rawItems.filter((t) => t.status === 'RESOLVED').length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#5E6C84]">Pending Requests</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{openCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Wrench className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#5E6C84]">In-Progress Work</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#1769D2]">{inProgressCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-[#5E6C84]">Completed / Resolved</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#16A36A]">{resolvedCount}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-[#F5F7FB] p-1">
              {[
                { key: '', label: 'All Requests' },
                { key: 'OPEN', label: 'Pending' },
                { key: 'IN_PROGRESS', label: 'In Progress' },
                { key: 'RESOLVED', label: 'Completed' },
              ].map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#082B59] text-white shadow-xs'
                      : 'text-[#5E6C84] hover:text-[#082B59]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <SelectField
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-44"
              aria-label="Filter maintenance category"
            >
              <option value="">All Categories</option>
              <option value="PLUMBING">Plumbing</option>
              <option value="ELECTRICAL">Electrical</option>
              <option value="CLEANING">Cleaning</option>
              <option value="CARPENTRY">Carpentry</option>
              <option value="INTERNET">Internet</option>
              <option value="OTHER">Other</option>
            </SelectField>
          </div>

          <Button variant="emerald" onClick={() => setOpen(true)} className="whitespace-nowrap shrink-0">
            <Plus className="h-4 w-4" />
            {isResidentRole ? 'Raise Complaint' : 'Log Maintenance'}
          </Button>
        </CardContent>
      </Card>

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
              {maintQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={canManageStatus ? 6 : 5}><Skeleton className="h-6 w-full" /></TableCell>
                </TableRow>
              ) : filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canManageStatus ? 6 : 5} className="py-10 text-center text-[#5E6C84]">
                    No maintenance tickets found for this filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((t) => (
                  <TableRow key={t._id}>
                    <TableCell>
                      <div className="font-semibold text-[#082B59]">{t.title}</div>
                      {t.roomId?.roomNumber && (
                        <div className="text-[11px] text-[#5E6C84]">
                          Room {t.roomId.roomNumber} · {t.roomId.building || 'Main Block'}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-[#172B4D]">{t.category}</TableCell>
                    <TableCell
                      className={`font-semibold text-xs ${
                        t.priority === 'HIGH'
                          ? 'text-rose-600'
                          : t.priority === 'MEDIUM'
                          ? 'text-amber-700'
                          : 'text-[#5E6C84]'
                      }`}
                    >
                      {t.priority}
                    </TableCell>
                    <TableCell className="tabular-nums text-[#5E6C84]">{formatDateShort(t.reportedAt)}</TableCell>
                    <TableCell
                      className={`font-semibold ${
                        t.status === 'RESOLVED'
                          ? 'text-[#16A36A]'
                          : t.status === 'IN_PROGRESS'
                          ? 'text-[#1769D2]'
                          : 'text-amber-700'
                      }`}
                    >
                      {t.status.replaceAll('_', ' ')}
                    </TableCell>
                    {canManageStatus && (
                      <TableCell className="text-right">
                        {t.status !== 'RESOLVED' && (
                          <Button
                            variant={t.status === 'OPEN' ? 'royal' : 'emerald'}
                            size="sm"
                            onClick={() =>
                              updateStatus.mutate({
                                id: t._id,
                                status: t.status === 'OPEN' ? 'IN_PROGRESS' : 'RESOLVED',
                              })
                            }
                            className="whitespace-nowrap"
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
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ residentId: '', visitorName: '', visitorMobile: '', purpose: '' });

  const visitorsQuery = useQuery({
    queryKey: ['visitors', search],
    queryFn: () =>
      apiGet<{
        items: Array<{
          _id: string;
          visitorName: string;
          visitorMobile: string;
          purpose: string;
          checkInAt: string;
          checkOutAt: string | null;
          residentId?: {
            fullName: string;
            residentCode: string;
            roomId?: { roomNumber?: string };
          };
        }>;
      }>(`/api/visitors?limit=50&search=${encodeURIComponent(search)}`),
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

  const visitors = visitorsQuery.data?.items ?? [];
  const insideCount = visitors.filter((v) => !v.checkOutAt).length;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                placeholder="Search visitor name or mobile..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="text-xs font-medium text-[#5E6C84] tabular-nums">
              Currently Checked-In:{' '}
              <span className="font-semibold text-[#16A36A]">{insideCount}</span>
            </div>
          </div>

          <Button variant="emerald" onClick={() => setOpen(true)} className="whitespace-nowrap shrink-0">
            <Plus className="h-4 w-4" />
            Log Visitor
          </Button>
        </CardContent>
      </Card>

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
              {visitorsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}><Skeleton className="h-6 w-full" /></TableCell>
                </TableRow>
              ) : visitors.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-[#5E6C84]">
                    No visitor logs recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                visitors.map((v) => (
                  <TableRow key={v._id}>
                    <TableCell className="font-semibold text-[#082B59]">{v.visitorName}</TableCell>
                    <TableCell className="font-mono tabular-nums text-[#172B4D]">{v.visitorMobile}</TableCell>
                    <TableCell>
                      <div className="font-medium text-[#172B4D]">{v.residentId?.fullName || 'Resident'}</div>
                      {v.residentId?.roomId?.roomNumber && (
                        <div className="text-[11px] text-[#5E6C84]">
                          Room {v.residentId.roomId.roomNumber}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-[#5E6C84]">{v.purpose}</TableCell>
                    <TableCell className="tabular-nums text-[#5E6C84]">{formatDateShort(v.checkInAt)}</TableCell>
                    <TableCell className="text-right">
                      {v.checkOutAt ? (
                        <span className="text-xs font-medium text-[#5E6C84]">Checked Out</span>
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
