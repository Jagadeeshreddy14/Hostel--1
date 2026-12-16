import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpenCheck, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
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

interface ExpenseItem {
  _id: string;
  category: string;
  description: string;
  amount: number;
  expenseDate: string;
  paymentMode: string;
  vendorName: string;
  receiptRef?: string;
}

interface ExpensesResponse {
  items: ExpenseItem[];
  summary?: {
    filteredTotal: number;
    categoryTotals: Array<{ category: string; total: number; count: number }>;
  };
  pagination: { page: number; total: number; totalPages: number };
}

interface AccountingLedgerResponse {
  month: string;
  summary: {
    verifiedIncome: number;
    totalExpenses: number;
    netCashflow: number;
    billedRent: number;
    openReceivables: number;
    advanceCredits: number;
    pendingApprovalAmount: number;
    pendingApprovalCount: number;
  };
  ledgerEntries: Array<{
    _id: string;
    entryType: 'INCOME' | 'EXPENSE';
    date: string;
    title: string;
    subtitle: string;
    amount: number;
  }>;
}

export const ExpensesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const roleName = user?.roleName || user?.role || '';
  const canWrite = hasPermission('expenses:write');
  const canDelete =
    canWrite && ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT'].includes(roleName);
  const canViewLedger = hasPermission('reports:view');

  const [activeTab, setActiveTab] = useState<'EXPENSES' | 'LEDGER'>('EXPENSES');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [ledgerMonth, setLedgerMonth] = useState('');

  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseItem | null>(null);

  const [form, setForm] = useState({
    category: 'GROCERIES',
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMode: 'UPI',
    vendorName: '',
    receiptRef: '',
  });

  const expensesQuery = useQuery({
    queryKey: ['expenses', search, category, fromDate, toDate],
    queryFn: () =>
      apiGet<ExpensesResponse>(
        `/api/expenses?limit=50&search=${encodeURIComponent(search)}&category=${encodeURIComponent(
          category
        )}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`
      ),
  });

  const ledgerQuery = useQuery({
    queryKey: ['accounting-ledger', ledgerMonth],
    queryFn: () =>
      apiGet<AccountingLedgerResponse>(
        `/api/accounting/ledger${ledgerMonth ? `?month=${encodeURIComponent(ledgerMonth)}` : ''}`
      ),
    enabled: canViewLedger && activeTab === 'LEDGER',
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/expenses', 'POST', {
        category: form.category,
        description: form.description,
        amount: Number(form.amount),
        expenseDate: form.expenseDate || undefined,
        paymentMode: form.paymentMode,
        vendorName: form.vendorName,
        receiptRef: form.receiptRef,
      }),
    onSuccess: () => {
      toast.success('Expense recorded.');
      setOpen(false);
      setForm({
        category: 'GROCERIES',
        description: '',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        paymentMode: 'UPI',
        vendorName: '',
        receiptRef: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['accounting-ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-income'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Expense save failed.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/expenses/${id}`, 'DELETE'),
    onSuccess: () => {
      toast.success('Expense entry removed.');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['accounting-ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-income'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed.'),
  });

  const topCategory = expensesQuery.data?.summary?.categoryTotals?.[0];
  const ledgerSummary = ledgerQuery.data?.summary;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-[#F5F7FB] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('EXPENSES')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'EXPENSES'
                  ? 'bg-[#082B59] text-white shadow-xs'
                  : 'text-[#5E6C84] hover:text-[#082B59]'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              Hostel Expenses
            </button>
            {canViewLedger && (
              <button
                type="button"
                onClick={() => setActiveTab('LEDGER')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'LEDGER'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                Accounting Ledger
              </button>
            )}
          </div>

          {canWrite && activeTab === 'EXPENSES' && (
            <Button variant="emerald" onClick={() => setOpen(true)} className="whitespace-nowrap shrink-0">
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          )}
        </CardContent>
      </Card>

      {activeTab === 'EXPENSES' ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Filtered Expense Total</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {formatINR(expensesQuery.data?.summary?.filteredTotal ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Top Category</div>
                <div className="mt-1.5 text-lg font-bold text-[#082B59]">
                  {topCategory ? topCategory.category : '—'}
                </div>
                <div className="mt-0.5 text-xs text-[#5E6C84] tabular-nums">
                  {topCategory ? `${formatINR(topCategory.total)} (${topCategory.count} entries)` : 'No entries'}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Matching Vouchers</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {expensesQuery.data?.pagination.total ?? 0}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search description, vendor..."
                  className="pl-9"
                />
              </div>
              <SelectField
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-40"
              >
                <option value="">All Categories</option>
                <option value="GROCERIES">Groceries</option>
                <option value="ELECTRICITY">Electricity</option>
                <option value="WATER">Water</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="SALARY">Salary</option>
                <option value="INTERNET">Internet</option>
                <option value="RENT">Rent</option>
                <option value="OTHER">Other</option>
              </SelectField>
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
              {(search || category || fromDate || toDate) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setCategory('');
                    setFromDate('');
                    setToDate('');
                  }}
                >
                  Reset
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Vendor</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    {canDelete && <TableHead className="text-right">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expensesQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={canDelete ? 7 : 6}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : (expensesQuery.data?.items.length ?? 0) === 0 ? (
                    <TableRow>
                      <TableCell colSpan={canDelete ? 7 : 6} className="py-10 text-center text-slate-500">
                        No hostel expenses recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                  expensesQuery.data?.items.map((exp) => (
                      <TableRow key={exp._id}>
                        <TableCell className="font-semibold text-[#082B59]">{exp.category}</TableCell>
                        <TableCell>
                          <div className="font-medium text-[#172B4D]">{exp.description}</div>
                          {exp.receiptRef && (
                            <div className="font-mono text-[11px] text-[#5E6C84]">
                              Ref: {exp.receiptRef}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-[#5E6C84]">{exp.vendorName || '—'}</TableCell>
                        <TableCell>{exp.paymentMode}</TableCell>
                        <TableCell className="tabular-nums font-semibold text-[#082B59]">{formatINR(exp.amount)}</TableCell>
                        <TableCell className="tabular-nums text-[#5E6C84]">{formatDateShort(exp.expenseDate)}</TableCell>
                        {canDelete && (
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setDeleteTarget(exp)}
                              aria-label={`Delete expense ${exp.description}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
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
        </>
      ) : (
        <>
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Label className="text-xs text-[#5E6C84]">Filter Month:</Label>
                <Input
                  type="month"
                  value={ledgerMonth}
                  onChange={(e) => setLedgerMonth(e.target.value)}
                  className="w-44"
                />
                {ledgerMonth && (
                  <Button variant="outline" size="sm" onClick={() => setLedgerMonth('')}>
                    All Time
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Verified Income</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#16A36A]">
                  {formatINR(ledgerSummary?.verifiedIncome ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Total Expenses</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {formatINR(ledgerSummary?.totalExpenses ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Net Cashflow</div>
                <div
                  className={`mt-1.5 text-2xl font-bold tabular-nums ${
                    (ledgerSummary?.netCashflow ?? 0) >= 0 ? 'text-[#16A36A]' : 'text-rose-600'
                  }`}
                >
                  {formatINR(ledgerSummary?.netCashflow ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Open Rent Receivables</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
                  {formatINR(ledgerSummary?.openReceivables ?? 0)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
                  Advance credits: {formatINR(ledgerSummary?.advanceCredits ?? 0)}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Particulars</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledgerQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : (ledgerQuery.data?.ledgerEntries.length ?? 0) === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-10 text-center text-[#5E6C84]">
                        No verified cashflow transactions for the selected period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    ledgerQuery.data?.ledgerEntries.map((entry) => (
                      <TableRow key={`${entry.entryType}-${entry._id}`}>
                        <TableCell className="tabular-nums text-[#5E6C84]">{formatDateShort(entry.date)}</TableCell>
                        <TableCell
                          className={
                            entry.entryType === 'INCOME'
                              ? 'font-semibold text-[#16A36A]'
                              : 'font-semibold text-rose-600'
                          }
                        >
                          {entry.entryType}
                        </TableCell>
                        <TableCell className="font-semibold text-[#082B59]">{entry.title}</TableCell>
                        <TableCell className="text-[#5E6C84]">{entry.subtitle}</TableCell>
                        <TableCell
                          className={`text-right tabular-nums font-semibold ${
                            entry.entryType === 'INCOME' ? 'text-[#16A36A]' : 'text-[#082B59]'
                          }`}
                        >
                          {entry.entryType === 'INCOME' ? '+' : '-'}
                          {formatINR(entry.amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Hostel Expense</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <SelectField
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="GROCERIES">Groceries</option>
                  <option value="ELECTRICITY">Electricity</option>
                  <option value="WATER">Water</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="SALARY">Salary</option>
                  <option value="INTERNET">Internet</option>
                  <option value="RENT">Rent</option>
                  <option value="OTHER">Other</option>
                </SelectField>
              </div>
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
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Vendor Name</Label>
                <Input
                  value={form.vendorName}
                  onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mode</Label>
                <SelectField
                  value={form.paymentMode}
                  onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </SelectField>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Expense Date</Label>
                <Input
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bill / Voucher Ref (Optional)</Label>
                <Input
                  value={form.receiptRef}
                  onChange={(e) => setForm({ ...form, receiptRef: e.target.value })}
                  placeholder="Optional bill #"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Save Expense
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Expense Entry</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <strong>{deleteTarget?.description}</strong> (
              {deleteTarget ? formatINR(deleteTarget.amount) : ''})? This action is recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="outline"
              className="border-red-300 text-red-700 hover:bg-red-50"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
            >
              Confirm Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
