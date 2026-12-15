import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface ExpensesResponse {
  items: Array<{
    _id: string;
    category: string;
    description: string;
    amount: number;
    expenseDate: string;
    paymentMode: string;
    vendorName: string;
  }>;
  pagination: { page: number; total: number; totalPages: number };
}

export const ExpensesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('expenses:write');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    category: 'GROCERIES',
    description: '',
    amount: '',
    paymentMode: 'UPI',
    vendorName: '',
  });

  const expensesQuery = useQuery({
    queryKey: ['expenses', search, category],
    queryFn: () =>
      apiGet<ExpensesResponse>(
        `/api/expenses?limit=25&search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}`
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/expenses', 'POST', {
        category: form.category,
        description: form.description,
        amount: Number(form.amount),
        paymentMode: form.paymentMode,
        vendorName: form.vendorName,
      }),
    onSuccess: () => {
      toast.success('Expense recorded.');
      setOpen(false);
      setForm({ category: 'GROCERIES', description: '', amount: '', paymentMode: 'UPI', vendorName: '' });
      void queryClient.invalidateQueries({ queryKey: ['expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-income'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Expense save failed.'),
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
              placeholder="Search description or vendor..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-44"
          >
            <option value="">All Categories</option>
            <option value="GROCERIES">Groceries</option>
            <option value="ELECTRICITY">Electricity</option>
            <option value="WATER">Water</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="SALARY">Salary</option>
            <option value="INTERNET">Internet</option>
            <option value="OTHER">Other</option>
          </SelectField>
        </div>

        {canWrite && (
          <Button variant="emerald" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        )}
      </div>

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
              </TableRow>
            </TableHeader>
            <TableBody>
              {expensesQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (expensesQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    No hostel expenses recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                expensesQuery.data?.items.map((exp) => (
                  <TableRow key={exp._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">{exp.category}</TableCell>
                    <TableCell>{exp.description}</TableCell>
                    <TableCell>{exp.vendorName || '—'}</TableCell>
                    <TableCell>{exp.paymentMode}</TableCell>
                    <TableCell className="tabular-nums font-semibold">{formatINR(exp.amount)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(exp.expenseDate)}</TableCell>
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
    </div>
  );
};
