import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Download, Layers, Printer, Send } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Phase1BlueprintModal } from '../components/Phase1BlueprintModal';
import { useAuth } from '../context/AuthContext';

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

export const FoodManagementPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canEditMenu = hasPermission('food:write');
  const queryClient = useQueryClient();
  const [editDay, setEditDay] = useState<string | null>(null);
  const [menuForm, setMenuForm] = useState({ breakfast: '', lunch: '', snacks: '', dinner: '' });

  const todayName = WEEKDAYS[(new Date().getDay() + 6) % 7];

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
    <div className="space-y-5">
      <Card>
        <CardHeader className="border-b border-[#E5EAF2]">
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
                {canEditMenu && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {WEEKDAYS.map((day) => {
                const entry = foodQuery.data?.items.find((i) => i.dayOfWeek === day);
                const isToday = day === todayName;
                return (
                  <TableRow key={day} className={isToday ? 'bg-[#F5F7FB]' : ''}>
                    <TableCell className="font-semibold text-[#082B59]">
                      <div>{day}</div>
                      {isToday && <div className="text-[11px] font-medium text-[#16A36A]">Today</div>}
                    </TableCell>
                    <TableCell className="text-[#172B4D]">{entry?.breakfast || '—'}</TableCell>
                    <TableCell className="text-[#172B4D]">{entry?.lunch || '—'}</TableCell>
                    <TableCell className="text-[#172B4D]">{entry?.snacks || '—'}</TableCell>
                    <TableCell className="text-[#172B4D]">{entry?.dinner || '—'}</TableCell>
                    {canEditMenu && (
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
                    )}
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
  const [chartPeriod, setChartPeriod] = useState<'MONTHLY' | 'QUARTERLY'>('MONTHLY');

  const reportsQuery = useQuery({
    queryKey: ['reports'],
    queryFn: () =>
      apiGet<{
        financialSummary: {
          totalVerifiedIncome: number;
          pendingApprovalAmount: number;
          totalExpenses: number;
          netSurplus: number;
          openInvoiceReceivables?: number;
        };
        expenseByCategory: Array<{ category: string; total: number }>;
        occupancySummary: {
          roomsCount: number;
          activeResidents: number;
          bedsByStatus: Array<{ status: string; count: number }>;
        };
        monthlyTrend?: Array<{
          month: string;
          label: string;
          income: number;
          expenses: number;
          net: number;
        }>;
        collectionEfficiency?: {
          totalBilled: number;
          totalCollected: number;
          collectionRatePct: number;
        };
        overdueInvoices?: Array<{
          _id: string;
          invoiceNumber: string;
          billingMonth: string;
          totalAmount: number;
          paidAmount: number;
          balanceDue: number;
          dueDate: string;
          status: string;
          residentName: string;
          residentCode: string;
          residentMobile: string;
        }>;
      }>('/api/reports'),
  });

  const quarterlyTrend = useMemo(() => {
    const monthly = reportsQuery.data?.monthlyTrend ?? [];
    const grouped = new Map<string, { label: string; income: number; expenses: number; net: number }>();
    for (const item of monthly) {
      const [yStr, mStr] = item.month.split('-');
      const quarter = Math.floor((Number(mStr) - 1) / 3) + 1;
      const key = `${yStr}-Q${quarter}`;
      const existing = grouped.get(key) ?? { label: `Q${quarter} ${yStr.slice(2)}`, income: 0, expenses: 0, net: 0 };
      existing.income += item.income;
      existing.expenses += item.expenses;
      existing.net += item.net;
      grouped.set(key, existing);
    }
    return Array.from(grouped.values());
  }, [reportsQuery.data?.monthlyTrend]);

  const handleDownloadCsv = () => {
    if (!reportsQuery.data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Total Verified Income', String(reportsQuery.data.financialSummary.totalVerifiedIncome)],
      ['Pending Approval Amount', String(reportsQuery.data.financialSummary.pendingApprovalAmount)],
      ['Total Expenses', String(reportsQuery.data.financialSummary.totalExpenses)],
      ['Net Surplus', String(reportsQuery.data.financialSummary.netSurplus)],
      [
        'Open Invoice Receivables',
        String(reportsQuery.data.financialSummary.openInvoiceReceivables ?? 0),
      ],
      ['Active Residents', String(reportsQuery.data.occupancySummary.activeResidents)],
      ['Total Rooms', String(reportsQuery.data.occupancySummary.roomsCount)],
      [
        'Collection Efficiency (%)',
        String(reportsQuery.data.collectionEfficiency?.collectionRatePct ?? 100),
      ],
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
  const occ = reportsQuery.data?.occupancySummary;
  const eff = reportsQuery.data?.collectionEfficiency;
  const chartData = chartPeriod === 'MONTHLY' ? (reportsQuery.data?.monthlyTrend ?? []) : quarterlyTrend;

  return (
    <div className="space-y-6">
      <Card className="print:hidden">
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-[#F5F7FB] p-1">
            <button
              type="button"
              onClick={() => setChartPeriod('MONTHLY')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                chartPeriod === 'MONTHLY'
                  ? 'bg-[#082B59] text-white shadow-xs'
                  : 'text-[#5E6C84] hover:text-[#082B59]'
              }`}
            >
              Monthly Revenue View
            </button>
            <button
              type="button"
              onClick={() => setChartPeriod('QUARTERLY')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                chartPeriod === 'QUARTERLY'
                  ? 'bg-[#082B59] text-white shadow-xs'
                  : 'text-[#5E6C84] hover:text-[#082B59]'
              }`}
            >
              Quarterly Revenue View
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="whitespace-nowrap">
              <Printer className="h-4 w-4" />
              Print Report
            </Button>
            <Button
              variant="emerald"
              size="sm"
              onClick={handleDownloadCsv}
              disabled={!reportsQuery.data}
              className="whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Export CSV Report
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-semibold text-[#5E6C84]">Verified Income</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#16A36A]">
              {formatINR(fs?.totalVerifiedIncome ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-semibold text-[#5E6C84]">Pending Approval</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-amber-700">
              {formatINR(fs?.pendingApprovalAmount ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-semibold text-[#5E6C84]">Total Expenses</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#082B59]">
              {formatINR(fs?.totalExpenses ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-semibold text-[#5E6C84]">Net Surplus</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#1769D2]">
              {formatINR(fs?.netSurplus ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-semibold text-[#5E6C84]">Rent Collection Rate</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#16A36A]">
              {eff?.collectionRatePct ?? 100}%
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="border-b border-[#E5EAF2]">
            <CardTitle>
              {chartPeriod === 'MONTHLY' ? '6-Month Revenue vs Expenses' : 'Quarterly Revenue vs Expenses'}
            </CardTitle>
            <CardDescription>Verified hostel rent collections against logged operating expenses</CardDescription>
          </CardHeader>
          <CardContent className="h-72 pt-5">
            {reportsQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5E6C84' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#5E6C84' }} />
                  <Tooltip formatter={(value) => formatINR(Number(value ?? 0))} />
                  <Legend />
                  <Bar dataKey="income" name="Verified Income" fill="#16A36A" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#082B59" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-[#E5EAF2]">
            <CardTitle>Occupancy &amp; Availability</CardTitle>
            <CardDescription>
              {occ?.roomsCount ?? 0} rooms · {occ?.activeResidents ?? 0} active residents
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            <div className="rounded-xl border border-[#E5EAF2] bg-[#F5F7FB] p-3.5">
              <div className="text-xs font-semibold text-[#5E6C84]">Open Invoice Receivables</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-amber-700">
                {formatINR(fs?.openInvoiceReceivables ?? 0)}
              </div>
            </div>
            <div className="divide-y divide-[#E5EAF2] rounded-xl border border-[#E5EAF2]">
              {(occ?.bedsByStatus ?? []).length === 0 ? (
                <div className="p-4 text-center text-xs text-[#5E6C84]">No bed inventory recorded.</div>
              ) : (
                occ?.bedsByStatus.map((b) => (
                  <div key={b.status} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#172B4D]">{b.status}</span>
                    <span className="font-semibold tabular-nums text-[#082B59]">{b.count} beds</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b border-[#E5EAF2]">
            <CardTitle>Expense Breakdown by Category</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Category</TableHead><TableHead className="text-right">Total Spent</TableHead></TableRow></TableHeader>
              <TableBody>
                {(reportsQuery.data?.expenseByCategory.length ?? 0) === 0 ? (
                  <TableRow><TableCell colSpan={2} className="py-8 text-center text-[#5E6C84]">No expense data available.</TableCell></TableRow>
                ) : (
                  reportsQuery.data?.expenseByCategory.map((e) => (
                    <TableRow key={e.category}>
                      <TableCell className="font-semibold text-[#082B59]">{e.category}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold text-[#172B4D]">{formatINR(e.total)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-[#E5EAF2]">
            <CardTitle>Pending &amp; Overdue Rent Dues</CardTitle>
            <CardDescription>Open resident invoices requiring follow-up</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident</TableHead>
                  <TableHead>Month</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Balance Due</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(reportsQuery.data?.overdueInvoices?.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-[#5E6C84]">
                      No open rent dues pending.
                    </TableCell>
                  </TableRow>
                ) : (
                  reportsQuery.data?.overdueInvoices?.map((inv) => (
                    <TableRow key={inv._id}>
                      <TableCell>
                        <div className="font-semibold text-[#082B59]">{inv.residentName}</div>
                        <div className="text-[11px] text-[#5E6C84] font-mono">{inv.residentMobile}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[#172B4D]">{inv.billingMonth}</TableCell>
                      <TableCell className="text-xs font-semibold text-amber-700">{inv.status}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-[#082B59]">
                        {formatINR(inv.balanceDue)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canBroadcast = !isResidentRole;
  const canSendRentReminders = !isResidentRole && hasPermission('payments:approve');
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState('');
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    message: '',
    category: 'SYSTEM',
  });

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

  const broadcastMutation = useMutation({
    mutationFn: () => apiSend('/api/notifications/broadcast', 'POST', noticeForm),
    onSuccess: () => {
      toast.success('Hostel notice broadcasted.');
      setBroadcastOpen(false);
      setNoticeForm({ title: '', message: '', category: 'SYSTEM' });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to broadcast notice.'),
  });

  const remindersMutation = useMutation({
    mutationFn: () =>
      apiSend<{ sentCount: number; totalOpenInvoices: number }>(
        '/api/notifications/send-rent-reminders',
        'POST'
      ),
    onSuccess: (res) => {
      toast.success(
        `Rent reminders dispatched: ${res.sentCount} resident(s) notified (${res.totalOpenInvoices} open invoices).`
      );
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Reminder dispatch failed.'),
  });

  const allItems = notifQuery.data?.items ?? [];
  const filteredItems = categoryFilter
    ? allItems.filter((n) => n.category === categoryFilter)
    : allItems;
  const unreadCount = allItems.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-[#F5F7FB] p-1">
              {[
                { key: '', label: 'All Notices' },
                { key: 'RENT_REMINDER', label: 'Rent Reminders' },
                { key: 'PAYMENT', label: 'Payments' },
                { key: 'MAINTENANCE', label: 'Maintenance' },
                { key: 'SYSTEM', label: 'System' },
              ].map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => setCategoryFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    categoryFilter === tab.key
                      ? 'bg-[#082B59] text-white shadow-xs'
                      : 'text-[#5E6C84] hover:text-[#082B59]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-medium text-[#5E6C84] tabular-nums">
              Unread: <strong className="text-[#082B59]">{unreadCount}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canSendRentReminders && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => remindersMutation.mutate()}
                disabled={remindersMutation.isPending}
                className="whitespace-nowrap"
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>{remindersMutation.isPending ? 'Sending...' : 'Send Rent Reminders'}</span>
              </Button>
            )}
            {canBroadcast && (
              <Button variant="emerald" size="sm" onClick={() => setBroadcastOpen(true)} className="whitespace-nowrap">
                <Send className="h-3.5 w-3.5" />
                <span>Broadcast Notice</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => markRead.mutate()} className="whitespace-nowrap">
              Mark All Read
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y divide-[#E5EAF2] p-0">
          {notifQuery.isLoading ? (
            <div className="p-6"><Skeleton className="h-24 w-full" /></div>
          ) : filteredItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5E6C84]">No notifications found for this filter.</div>
          ) : (
            filteredItems.map((n) => (
              <div
                key={n._id}
                className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between ${
                  !n.isRead ? 'bg-[#F5F7FB]/70' : ''
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-[#082B59]">{n.title}</div>
                  <div className="mt-1 text-xs text-[#172B4D] leading-relaxed">{n.message}</div>
                </div>
                <div className="text-xs text-[#5E6C84] tabular-nums whitespace-nowrap">
                  <span>{n.category.replaceAll('_', ' ')}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{formatDateShort(n.createdAt)}</span>
                  <span aria-hidden="true"> · </span>
                  <span className={n.isRead ? 'text-[#5E6C84]' : 'font-semibold text-[#1769D2]'}>
                    {n.isRead ? 'Read' : 'Unread'}
                  </span>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={broadcastOpen} onOpenChange={setBroadcastOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Broadcast Hostel Notice</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              broadcastMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Category</Label>
              <SelectField
                value={noticeForm.category}
                onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })}
              >
                <option value="SYSTEM">General Hostel Notice</option>
                <option value="MAINTENANCE">Maintenance Advisory</option>
                <option value="RENT_REMINDER">Rent Billing Notice</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                required
                placeholder="e.g. Water Tank Cleaning Schedule"
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <textarea
                required
                rows={3}
                className="w-full rounded-xl border border-[#E5EAF2] bg-white px-3 py-2 text-sm text-[#172B4D] focus:border-[#1769D2] focus:outline-none"
                placeholder="Write clear instructions for residents and staff..."
                value={noticeForm.message}
                onChange={(e) => setNoticeForm({ ...noticeForm, message: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBroadcastOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={broadcastMutation.isPending}>
                {broadcastMutation.isPending ? 'Sending...' : 'Send Notice'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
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
        hostel: {
          _id: string;
          name: string;
          location: string;
          capacity: number;
          operatingSettings?: {
            receptionHours?: string;
            staffOperatingHours?: string;
            visitorTimings?: string;
            emergencyContacts?: Array<{ label: string; phone: string }>;
            notificationPreferences?: {
              rentReminders?: boolean;
              paymentAlerts?: boolean;
              maintenanceAlerts?: boolean;
              visitorAlerts?: boolean;
            };
            rentReminderSettings?: {
              enabled?: boolean;
              daysBeforeDue?: number;
              repeatIntervalDays?: number;
            };
            currency?: string;
            dateFormat?: string;
            timezone?: string;
          };
        } | null;
        recentAudits: Array<{
          _id: string;
          action: string;
          actorRole: string;
          resource?: string;
          entityType?: string;
          timestamp?: string;
          createdAt: string;
        }>;
      }>('/api/settings'),
  });

  const [form, setForm] = useState({
    receptionHours: '07:00 AM - 10:00 PM',
    staffOperatingHours: '06:00 AM - 10:30 PM',
    visitorTimings: '09:00 AM - 08:00 PM',
    emergencyContacts: [{ label: 'Hostel Warden Desk', phone: '9876543210' }],
    rentReminders: true,
    paymentAlerts: true,
    maintenanceAlerts: true,
    visitorAlerts: true,
    reminderEnabled: true,
    daysBeforeDue: '3',
    repeatIntervalDays: '2',
    currency: 'INR',
    dateFormat: 'DD-MM-YYYY',
    timezone: 'Asia/Kolkata',
  });
  const [initialized, setInitialized] = useState(false);

  if (settingsQuery.data?.hostel && !initialized) {
    const op = settingsQuery.data.hostel.operatingSettings;
    setForm({
      receptionHours: op?.receptionHours || '07:00 AM - 10:00 PM',
      staffOperatingHours: op?.staffOperatingHours || '06:00 AM - 10:30 PM',
      visitorTimings: op?.visitorTimings || '09:00 AM - 08:00 PM',
      emergencyContacts:
        op?.emergencyContacts && op.emergencyContacts.length > 0
          ? op.emergencyContacts
          : [{ label: 'Hostel Warden Desk', phone: '9876543210' }],
      rentReminders: op?.notificationPreferences?.rentReminders ?? true,
      paymentAlerts: op?.notificationPreferences?.paymentAlerts ?? true,
      maintenanceAlerts: op?.notificationPreferences?.maintenanceAlerts ?? true,
      visitorAlerts: op?.notificationPreferences?.visitorAlerts ?? true,
      reminderEnabled: op?.rentReminderSettings?.enabled ?? true,
      daysBeforeDue: String(op?.rentReminderSettings?.daysBeforeDue ?? 3),
      repeatIntervalDays: String(op?.rentReminderSettings?.repeatIntervalDays ?? 2),
      currency: op?.currency || 'INR',
      dateFormat: op?.dateFormat || 'DD-MM-YYYY',
      timezone: op?.timezone || 'Asia/Kolkata',
    });
    setInitialized(true);
  }

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/hostels/${settingsQuery.data?.hostel?._id}`, 'PATCH', {
        operatingSettings: {
          receptionHours: form.receptionHours,
          staffOperatingHours: form.staffOperatingHours,
          visitorTimings: form.visitorTimings,
          emergencyContacts: form.emergencyContacts.filter((c) => c.label.trim() && c.phone.trim()),
          notificationPreferences: {
            rentReminders: form.rentReminders,
            paymentAlerts: form.paymentAlerts,
            maintenanceAlerts: form.maintenanceAlerts,
            visitorAlerts: form.visitorAlerts,
          },
          rentReminderSettings: {
            enabled: form.reminderEnabled,
            daysBeforeDue: Number(form.daysBeforeDue) || 3,
            repeatIntervalDays: Number(form.repeatIntervalDays) || 2,
          },
          currency: form.currency,
          dateFormat: form.dateFormat,
          timezone: form.timezone,
        },
      }),
    onSuccess: () => {
      toast.success('Working hours and general settings saved.');
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
      void queryClient.invalidateQueries({ queryKey: ['hostels'] });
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
        <CardHeader className="border-b border-[#E5EAF2]">
          <CardTitle>Working Hours, Reminders &amp; Regional Settings</CardTitle>
          <CardDescription>
            Configure hostel desk hours, visitor schedules, emergency contacts, rent reminder automation, and localization.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Reception Working Hours</Label>
                <Input
                  value={form.receptionHours}
                  onChange={(e) => setForm({ ...form, receptionHours: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Staff Operating Hours</Label>
                <Input
                  value={form.staffOperatingHours}
                  onChange={(e) => setForm({ ...form, staffOperatingHours: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Visitor Timings</Label>
                <Input
                  value={form.visitorTimings}
                  onChange={(e) => setForm({ ...form, visitorTimings: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E5EAF2] pt-4">
              <div className="flex items-center justify-between">
                <Label>Emergency Contact Numbers</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      emergencyContacts: [...prev.emergencyContacts, { label: '', phone: '' }],
                    }))
                  }
                >
                  Add Contact
                </Button>
              </div>
              <div className="space-y-2">
                {form.emergencyContacts.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                    <Input
                      className="sm:col-span-3"
                      placeholder="Label (e.g. Warden / Ambulance / Security)"
                      value={c.label}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          emergencyContacts: prev.emergencyContacts.map((row, i) =>
                            i === idx ? { ...row, label: e.target.value } : row
                          ),
                        }))
                      }
                    />
                    <Input
                      className="sm:col-span-2 font-mono"
                      placeholder="Phone number"
                      value={c.phone}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          emergencyContacts: prev.emergencyContacts.map((row, i) =>
                            i === idx ? { ...row, phone: e.target.value } : row
                          ),
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 border-t border-[#E5EAF2] pt-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Notification Preferences</Label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { key: 'rentReminders', label: 'Automated Monthly Rent Due Alerts' },
                    { key: 'paymentAlerts', label: 'Payment Verification Notifications' },
                    { key: 'maintenanceAlerts', label: 'Maintenance Ticket Status Alerts' },
                    { key: 'visitorAlerts', label: 'Visitor Check-In / Check-Out Logs' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-2 rounded-xl border border-[#E5EAF2] bg-[#F5F7FB] px-3 py-2 text-xs text-[#172B4D]"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form[item.key as keyof typeof form])}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="accent-[#16A36A]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <Label>Rent Reminder Schedule</Label>
                <label className="flex items-center gap-2 text-xs text-[#172B4D]">
                  <input
                    type="checkbox"
                    checked={form.reminderEnabled}
                    onChange={(e) => setForm({ ...form, reminderEnabled: e.target.checked })}
                    className="accent-[#16A36A]"
                  />
                  <span>Enable automated pre-due rent reminders</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Days Before Due</Label>
                    <Input
                      type="number"
                      min={0}
                      max={15}
                      value={form.daysBeforeDue}
                      onChange={(e) => setForm({ ...form, daysBeforeDue: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Repeat Interval (Days)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={15}
                      value={form.repeatIntervalDays}
                      onChange={(e) => setForm({ ...form, repeatIntervalDays: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#E5EAF2] pt-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Default Currency</Label>
                <Input value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Date Format</Label>
                <Input value={form.dateFormat} onChange={(e) => setForm({ ...form, dateFormat: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Time Zone</Label>
                <Input value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save General Settings'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-[#E5EAF2]">
          <CardTitle>Recent Administrative &amp; Configuration Audit Logs</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Resource</TableHead>
                <TableHead>Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(settingsQuery.data?.recentAudits.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-[#5E6C84]">
                    No audit entries yet.
                  </TableCell>
                </TableRow>
              ) : (
                settingsQuery.data?.recentAudits.map((a) => (
                  <TableRow key={a._id}>
                    <TableCell className="font-mono text-xs font-semibold text-[#082B59]">{a.action}</TableCell>
                    <TableCell className="text-[#172B4D]">{a.actorRole}</TableCell>
                    <TableCell className="text-[#5E6C84]">{a.resource || a.entityType || 'System'}</TableCell>
                    <TableCell className="tabular-nums text-[#5E6C84]">
                      {formatDateShort(a.timestamp || a.createdAt)}
                    </TableCell>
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
