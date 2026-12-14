import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Layers } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Phase1BlueprintModal } from '../components/Phase1BlueprintModal';

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

export const FoodManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editDay, setEditDay] = useState<string | null>(null);
  const [menuForm, setMenuForm] = useState({ breakfast: '', lunch: '', snacks: '', dinner: '' });

  const foodQuery = useQuery({
    queryKey: ['food-menu'],
    queryFn: () =>
      apiGet<{
        items: Array<{
          dayOfWeek: string;
          breakfast: string;
          lunch: string;
          snacks: string;
          dinner: string;
        }>;
      }>('/api/food'),
  });

  const saveMutation = useMutation({
    mutationFn: () => apiSend(`/api/food/${editDay}`, 'PUT', menuForm),
    onSuccess: () => {
      toast.success(`Menu updated for ${editDay}.`);
      setEditDay(null);
      void queryClient.invalidateQueries({ queryKey: ['food-menu'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed.'),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Weekly Hostel Mess Schedule</CardTitle>
          <CardDescription>Configure daily breakfast, lunch, snacks, and dinner menus</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead>Breakfast</TableHead>
                <TableHead>Lunch</TableHead>
                <TableHead>Snacks</TableHead>
                <TableHead>Dinner</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {WEEKDAYS.map((day) => {
                const entry = foodQuery.data?.items.find((i) => i.dayOfWeek === day);
                return (
                  <TableRow key={day}>
                    <TableCell className="font-semibold text-[#0B1F3A]">{day}</TableCell>
                    <TableCell>{entry?.breakfast || '—'}</TableCell>
                    <TableCell>{entry?.lunch || '—'}</TableCell>
                    <TableCell>{entry?.snacks || '—'}</TableCell>
                    <TableCell>{entry?.dinner || '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMenuForm({
                            breakfast: entry?.breakfast || '',
                            lunch: entry?.lunch || '',
                            snacks: entry?.snacks || '',
                            dinner: entry?.dinner || '',
                          });
                          setEditDay(day);
                        }}
                      >
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!editDay} onOpenChange={(o) => !o && setEditDay(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Mess Menu · {editDay}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(); }} className="space-y-3">
            <div className="space-y-1"><Label>Breakfast</Label><Input value={menuForm.breakfast} onChange={(e) => setMenuForm({ ...menuForm, breakfast: e.target.value })} /></div>
            <div className="space-y-1"><Label>Lunch</Label><Input value={menuForm.lunch} onChange={(e) => setMenuForm({ ...menuForm, lunch: e.target.value })} /></div>
            <div className="space-y-1"><Label>Snacks</Label><Input value={menuForm.snacks} onChange={(e) => setMenuForm({ ...menuForm, snacks: e.target.value })} /></div>
            <div className="space-y-1"><Label>Dinner</Label><Input value={menuForm.dinner} onChange={(e) => setMenuForm({ ...menuForm, dinner: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditDay(null)}>Cancel</Button>
              <Button type="submit" variant="emerald">Save Menu</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const ReportsPage: React.FC = () => {
  const reportsQuery = useQuery({
    queryKey: ['reports'],
    queryFn: () =>
      apiGet<{
        financialSummary: {
          totalVerifiedIncome: number;
          pendingApprovalAmount: number;
          totalExpenses: number;
          netSurplus: number;
        };
        expenseByCategory: Array<{ category: string; total: number }>;
        occupancySummary: {
          roomsCount: number;
          activeResidents: number;
          bedsByStatus: Array<{ status: string; count: number }>;
        };
      }>('/api/reports'),
  });

  const handleDownloadCsv = () => {
    if (!reportsQuery.data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Verified Income', String(reportsQuery.data.financialSummary.totalVerifiedIncome)],
      ['Pending Approval Amount', String(reportsQuery.data.financialSummary.pendingApprovalAmount)],
      ['Total Expenses', String(reportsQuery.data.financialSummary.totalExpenses)],
      ['Net Surplus', String(reportsQuery.data.financialSummary.netSurplus)],
      ['Active Residents', String(reportsQuery.data.occupancySummary.activeResidents)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sri-srinivasa-hms-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fs = reportsQuery.data?.financialSummary;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" onClick={handleDownloadCsv} disabled={!reportsQuery.data}>
          <Download className="h-4 w-4" />
          Export CSV Report
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Verified Income</div><div className="mt-1 text-xl font-bold tabular-nums text-[#059669]">{formatINR(fs?.totalVerifiedIncome ?? 0)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Pending Approval</div><div className="mt-1 text-xl font-bold tabular-nums text-amber-700">{formatINR(fs?.pendingApprovalAmount ?? 0)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Total Expenses</div><div className="mt-1 text-xl font-bold tabular-nums text-[#0B1F3A]">{formatINR(fs?.totalExpenses ?? 0)}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-slate-500">Net Surplus</div><div className="mt-1 text-xl font-bold tabular-nums text-[#0B1F3A]">{formatINR(fs?.netSurplus ?? 0)}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Expense Breakdown by Category</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Category</TableHead><TableHead>Total Spent</TableHead></TableRow></TableHeader>
            <TableBody>
              {(reportsQuery.data?.expenseByCategory.length ?? 0) === 0 ? (
                <TableRow><TableCell colSpan={2} className="py-8 text-center text-slate-500">No expense data available.</TableCell></TableRow>
              ) : (
                reportsQuery.data?.expenseByCategory.map((e) => (
                  <TableRow key={e.category}><TableCell className="font-medium">{e.category}</TableCell><TableCell className="tabular-nums">{formatINR(e.total)}</TableCell></TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiGet<{
        items: Array<{ _id: string; title: string; message: string; category: string; isRead: boolean; createdAt: string }>;
      }>('/api/notifications'),
  });

  const markRead = useMutation({
    mutationFn: () => apiSend('/api/notifications/mark-read', 'POST'),
    onSuccess: () => {
      toast.success('All notifications marked as read.');
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => markRead.mutate()}>
          Mark All Read
        </Button>
      </div>
      <Card>
        <CardContent className="divide-y divide-slate-200 p-0">
          {(notifQuery.data?.items.length ?? 0) === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">No notifications yet.</div>
          ) : (
            notifQuery.data?.items.map((n) => (
              <div key={n._id} className="flex items-start justify-between gap-4 p-4">
                <div>
                  <div className="text-sm font-semibold text-[#0B1F3A]">{n.title}</div>
                  <div className="mt-1 text-xs text-slate-600">{n.message}</div>
                </div>
                <div className="text-xs text-slate-400 tabular-nums whitespace-nowrap">
                  {formatDateShort(n.createdAt)} · {n.isRead ? 'Read' : 'Unread'}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [showBlueprint, setShowBlueprint] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () =>
      apiGet<{
        hostel: { name: string; location: string; capacity: number; upiId: string; upiDisplayName: string } | null;
        recentAudits: Array<{ _id: string; action: string; actorRole: string; entityType: string; createdAt: string }>;
      }>('/api/settings'),
  });

  const [form, setForm] = useState({ name: '', location: '', capacity: '150', upiId: '', upiDisplayName: '' });
  const [initialized, setInitialized] = useState(false);

  if (settingsQuery.data?.hostel && !initialized) {
    setForm({
      name: settingsQuery.data.hostel.name,
      location: settingsQuery.data.hostel.location,
      capacity: String(settingsQuery.data.hostel.capacity),
      upiId: settingsQuery.data.hostel.upiId || '',
      upiDisplayName: settingsQuery.data.hostel.upiDisplayName || '',
    });
    setInitialized(true);
  }

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/settings/hostel', 'PUT', {
        name: form.name,
        location: form.location,
        capacity: Number(form.capacity),
        upiId: form.upiId,
        upiDisplayName: form.upiDisplayName,
      }),
    onSuccess: () => {
      toast.success('Hostel settings saved and audited.');
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed.'),
  });

  if (showBlueprint) {
    return <Phase1BlueprintModal onBack={() => setShowBlueprint(false)} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" onClick={() => setShowBlueprint(true)}>
          <Layers className="h-4 w-4" />
          Open Phase 1 Architecture Blueprint
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Hostel &amp; UPI Payment Configuration</CardTitle>
          <CardDescription>Changes are logged to the MongoDB AuditLog collection</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => { e.preventDefault(); updateMutation.mutate(); }} className="space-y-4 max-w-xl">
            <div className="space-y-1.5"><Label>Hostel Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Bed Capacity</Label><Input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>UPI ID</Label><Input placeholder="hostel@upi" value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>UPI Display Name</Label><Input value={form.upiDisplayName} onChange={(e) => setForm({ ...form, upiDisplayName: e.target.value })} /></div>
            </div>
            <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>Save Configuration</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent Financial &amp; Administrative Audit Logs</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Action</TableHead><TableHead>Role</TableHead><TableHead>Entity</TableHead><TableHead>Timestamp</TableHead></TableRow></TableHeader>
            <TableBody>
              {(settingsQuery.data?.recentAudits.length ?? 0) === 0 ? (
                <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-500">No audit entries yet.</TableCell></TableRow>
              ) : (
                settingsQuery.data?.recentAudits.map((a) => (
                  <TableRow key={a._id}>
                    <TableCell className="font-mono text-xs text-[#0B1F3A]">{a.action}</TableCell>
                    <TableCell>{a.actorRole}</TableCell>
                    <TableCell>{a.entityType}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(a.createdAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
