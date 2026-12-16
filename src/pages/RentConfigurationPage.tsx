import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Plus, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface RentPlanItem {
  _id: string;
  roomTypeLabel: string;
  sharingType: 1 | 2 | 3 | 4;
  monthlyRent: number;
  securityDeposit: number;
  admissionFee: number;
  latePaymentFee: number;
  rentDueDay: number;
  gracePeriodDays: number;
  prorationPolicy: 'DAILY_PRORATED' | 'HALF_MONTH' | 'FULL_MONTH';
  refundPolicy: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  version: number;
  status: 'ACTIVE' | 'HISTORICAL';
}

export const RentConfigurationPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('hostel:configure');

  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [sharingFilter, setSharingFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<RentPlanItem | null>(null);

  const [form, setForm] = useState({
    roomTypeLabel: 'Standard Non-AC',
    sharingType: '3',
    monthlyRent: '6500',
    securityDeposit: '5000',
    admissionFee: '1000',
    latePaymentFee: '250',
    rentDueDay: '5',
    gracePeriodDays: '5',
    prorationPolicy: 'DAILY_PRORATED' as RentPlanItem['prorationPolicy'],
    refundPolicy: 'Refundable after 30-day vacating notice and dues clearance.',
  });

  const plansQuery = useQuery({
    queryKey: ['rent-plans', statusFilter, sharingFilter],
    queryFn: () =>
      apiGet<{ items: RentPlanItem[] }>(
        `/api/rent-plans?status=${encodeURIComponent(statusFilter)}&sharingType=${encodeURIComponent(sharingFilter)}`
      ),
  });

  const openAdd = () => {
    setForm({
      roomTypeLabel: 'Standard Non-AC',
      sharingType: '3',
      monthlyRent: '6500',
      securityDeposit: '5000',
      admissionFee: '1000',
      latePaymentFee: '250',
      rentDueDay: '5',
      gracePeriodDays: '5',
      prorationPolicy: 'DAILY_PRORATED',
      refundPolicy: 'Refundable after 30-day vacating notice and dues clearance.',
    });
    setAddOpen(true);
  };

  const openEdit = (p: RentPlanItem) => {
    setForm({
      roomTypeLabel: p.roomTypeLabel,
      sharingType: String(p.sharingType),
      monthlyRent: String(p.monthlyRent),
      securityDeposit: String(p.securityDeposit),
      admissionFee: String(p.admissionFee),
      latePaymentFee: String(p.latePaymentFee),
      rentDueDay: String(p.rentDueDay),
      gracePeriodDays: String(p.gracePeriodDays),
      prorationPolicy: p.prorationPolicy,
      refundPolicy: p.refundPolicy || '',
    });
    setEditTarget(p);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/rent-plans', 'POST', {
        roomTypeLabel: form.roomTypeLabel,
        sharingType: Number(form.sharingType) as 1 | 2 | 3 | 4,
        monthlyRent: Number(form.monthlyRent),
        securityDeposit: Number(form.securityDeposit),
        admissionFee: Number(form.admissionFee),
        latePaymentFee: Number(form.latePaymentFee),
        rentDueDay: Number(form.rentDueDay),
        gracePeriodDays: Number(form.gracePeriodDays),
        prorationPolicy: form.prorationPolicy,
        refundPolicy: form.refundPolicy,
      }),
    onSuccess: () => {
      toast.success('Rent plan saved. Existing invoices remain unchanged.');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['rent-plans'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save rent plan.'),
  });

  const reviseMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/rent-plans/${editTarget?._id}`, 'PATCH', {
        roomTypeLabel: form.roomTypeLabel,
        sharingType: Number(form.sharingType) as 1 | 2 | 3 | 4,
        monthlyRent: Number(form.monthlyRent),
        securityDeposit: Number(form.securityDeposit),
        admissionFee: Number(form.admissionFee),
        latePaymentFee: Number(form.latePaymentFee),
        rentDueDay: Number(form.rentDueDay),
        gracePeriodDays: Number(form.gracePeriodDays),
        prorationPolicy: form.prorationPolicy,
        refundPolicy: form.refundPolicy,
      }),
    onSuccess: () => {
      toast.success('New rent plan revision activated; historical rate archived without modifying past invoices.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['rent-plans'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Revision failed.'),
  });

  const renderPlanFields = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Room Type / Tier Label</Label>
          <Input
            required
            placeholder="e.g. Standard Non-AC, Deluxe AC"
            value={form.roomTypeLabel}
            onChange={(e) => setForm({ ...form, roomTypeLabel: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Sharing Capacity</Label>
          <SelectField
            value={form.sharingType}
            onChange={(e) => setForm({ ...form, sharingType: e.target.value })}
          >
            <option value="1">1-Sharing (Single)</option>
            <option value="2">2-Sharing (Double)</option>
            <option value="3">3-Sharing (Triple)</option>
            <option value="4">4-Sharing (Four)</option>
          </SelectField>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1.5">
          <Label>Monthly Rent (INR)</Label>
          <Input
            type="number"
            min={0}
            required
            value={form.monthlyRent}
            onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Security Deposit</Label>
          <Input
            type="number"
            min={0}
            required
            value={form.securityDeposit}
            onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Admission Fee</Label>
          <Input
            type="number"
            min={0}
            required
            value={form.admissionFee}
            onChange={(e) => setForm({ ...form, admissionFee: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Late Fee (INR)</Label>
          <Input
            type="number"
            min={0}
            required
            value={form.latePaymentFee}
            onChange={(e) => setForm({ ...form, latePaymentFee: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Monthly Due Day (1-28)</Label>
          <Input
            type="number"
            min={1}
            max={28}
            required
            value={form.rentDueDay}
            onChange={(e) => setForm({ ...form, rentDueDay: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Grace Period (Days)</Label>
          <Input
            type="number"
            min={0}
            max={30}
            required
            value={form.gracePeriodDays}
            onChange={(e) => setForm({ ...form, gracePeriodDays: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Proration Policy</Label>
          <SelectField
            value={form.prorationPolicy}
            onChange={(e) =>
              setForm({ ...form, prorationPolicy: e.target.value as RentPlanItem['prorationPolicy'] })
            }
          >
            <option value="DAILY_PRORATED">Daily Prorated</option>
            <option value="HALF_MONTH">Half Month Cutoff</option>
            <option value="FULL_MONTH">Full Month Fixed</option>
          </SelectField>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Deposit Refund Policy</Label>
        <TextareaField
          value={form.refundPolicy}
          onChange={(e) => setForm({ ...form, refundPolicy: e.target.value })}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-[#E5EAF2] bg-white p-4 text-xs text-[#172B4D]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A36A] mt-0.5" />
        <div>
          <strong>Historical Rate Protection:</strong> Updating a rent plan automatically versions and archives the prior rate as <span className="font-mono">HISTORICAL</span>. Existing generated rent invoices are never altered retroactively.
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl bg-[#F5F7FB] p-1">
              {[
                { key: 'ACTIVE', label: 'Active Pricing' },
                { key: 'HISTORICAL', label: 'Historical Revisions' },
                { key: '', label: 'All History' },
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
              value={sharingFilter}
              onChange={(e) => setSharingFilter(e.target.value)}
              className="w-44"
              aria-label="Filter sharing type"
            >
              <option value="">All Sharing Types</option>
              <option value="1">1-Sharing</option>
              <option value="2">2-Sharing</option>
              <option value="3">3-Sharing</option>
              <option value="4">4-Sharing</option>
            </SelectField>
          </div>

          {canConfigure && (
            <Button variant="emerald" onClick={openAdd} className="whitespace-nowrap shrink-0">
              <Plus className="h-4 w-4" />
              Add Rent Plan
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tier / Sharing</TableHead>
                <TableHead>Monthly Rent</TableHead>
                <TableHead>Deposit / Admission</TableHead>
                <TableHead>Due Day / Grace / Late Fee</TableHead>
                <TableHead>Proration</TableHead>
                <TableHead>Effective Window</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plansQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={8}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (plansQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-500">
                    No rent plans configured for this filter. Add pricing tiers for 1, 2, 3, or 4 sharing rooms.
                  </TableCell>
                </TableRow>
              ) : (
                plansQuery.data?.items.map((p) => (
                  <TableRow key={p._id}>
                    <TableCell>
                      <div className="font-semibold text-[#082B59]">
                        {p.sharingType}-Sharing · {p.roomTypeLabel}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">Version v{p.version}</div>
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold text-[#16A36A]">
                      {formatINR(p.monthlyRent)}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      <div>Dep: {formatINR(p.securityDeposit)}</div>
                      <div className="text-slate-500">Adm: {formatINR(p.admissionFee)}</div>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      <div>
                        Day {p.rentDueDay} (+{p.gracePeriodDays}d grace)
                      </div>
                      <div className="text-slate-500">Late: {formatINR(p.latePaymentFee)}</div>
                    </TableCell>
                    <TableCell className="text-xs">{p.prorationPolicy.replaceAll('_', ' ')}</TableCell>
                    <TableCell className="tabular-nums text-xs">
                      <div>From {formatDateShort(p.effectiveFrom)}</div>
                      {p.effectiveUntil && (
                        <div className="text-slate-500">Until {formatDateShort(p.effectiveUntil)}</div>
                      )}
                    </TableCell>
                    <TableCell
                      className={
                        p.status === 'ACTIVE' ? 'font-medium text-[#16A36A]' : 'text-slate-500'
                      }
                    >
                      {p.status}
                    </TableCell>
                    <TableCell className="text-right">
                      {canConfigure && p.status === 'ACTIVE' && (
                        <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                          <History className="h-3.5 w-3.5" />
                          Revise Rate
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

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Rent &amp; Fee Plan</DialogTitle>
            <DialogDescription>
              Configure sharing pricing, deposit, admission fee, due schedule, and proration rules.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderPlanFields()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Save Rent Plan
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Revise Rent Plan (v{(editTarget?.version ?? 1) + 1})</DialogTitle>
            <DialogDescription>
              Saving creates an updated active version while preserving v{editTarget?.version} in historical records.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reviseMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderPlanFields()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={reviseMutation.isPending}>
                Publish New Rate Revision
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
