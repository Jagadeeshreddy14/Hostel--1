import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { apiSend } from '../../lib/apiClient';
import { formatINR } from '../../lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input, Label, SelectField } from '../ui/input';
import type { ResidentProfile } from './types';

interface Props {
  resident: ResidentProfile | null;
  onClose: () => void;
}

export const SoftVacateModal: React.FC<Props> = ({ resident, onClose }) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('Completed Stay');
  const [pendingDuesAmount, setPendingDuesAmount] = useState('0');
  const [damageDeduction, setDamageDeduction] = useState('0');
  const [refundMode, setRefundMode] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [refundReference, setRefundReference] = useState('');
  const [roomInspectionPassed, setRoomInspectionPassed] = useState(true);
  const [duesSettled, setDuesSettled] = useState(true);
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (!resident) return;
    setReason('Completed Stay');
    setPendingDuesAmount('0');
    setDamageDeduction('0');
    setRefundMode('UPI');
    setRefundReference('');
    setRoomInspectionPassed(true);
    setDuesSettled(true);
    setRemarks('');
  }, [resident]);

  const baseDeposit = resident?.securityDeposit ?? 0;
  const computedRefund = Math.max(
    0,
    baseDeposit - (Number(pendingDuesAmount) || 0) - (Number(damageDeduction) || 0)
  );

  const vacateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/residents/${resident?._id}/vacate`, 'POST', {
        reason: reason.trim() || 'Completed Stay',
        pendingDuesAmount: Number(pendingDuesAmount) || 0,
        damageDeduction: Number(damageDeduction) || 0,
        depositRefunded: computedRefund,
        refundMode,
        refundReference: refundReference.trim() || undefined,
        roomInspectionPassed,
        duesSettled,
        remarks: remarks.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Resident vacated, bed released, and profile permanently archived.');
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Soft-vacate failed.'),
  });

  if (!resident) return null;

  return (
    <Dialog open={!!resident} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Soft-Vacate &amp; Archive · {resident.fullName}</DialogTitle>
          <DialogDescription>
            Releases {resident.roomId ? `Room ${resident.roomId.roomNumber} / ${resident.bedId?.bedCode}` : 'assigned bed'} and archives this resident. Financial, KYC, and stay history are never deleted.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            vacateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-3 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
            <div>
              <p className="text-slate-500">Security Deposit</p>
              <p className="mt-0.5 font-semibold text-[#0B1F3A] tabular-nums">
                {formatINR(baseDeposit)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Deductions</p>
              <p className="mt-0.5 font-semibold text-amber-700 tabular-nums">
                {formatINR((Number(pendingDuesAmount) || 0) + (Number(damageDeduction) || 0))}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Net Refund</p>
              <p className="mt-0.5 font-semibold text-[#059669] tabular-nums">
                {formatINR(computedRefund)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Vacating Reason</Label>
            <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Pending Dues Deducted (INR)</Label>
              <Input
                type="number"
                min={0}
                value={pendingDuesAmount}
                onChange={(e) => setPendingDuesAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Damage / Key Deduction (INR)</Label>
              <Input
                type="number"
                min={0}
                value={damageDeduction}
                onChange={(e) => setDamageDeduction(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Deposit Refund Mode</Label>
              <SelectField
                value={refundMode}
                onChange={(e) => setRefundMode(e.target.value as typeof refundMode)}
              >
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label>Refund Reference / UTR</Label>
              <Input
                value={refundReference}
                onChange={(e) => setRefundReference(e.target.value)}
                placeholder="UPI ref or receipt no."
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={roomInspectionPassed}
                onChange={(e) => setRoomInspectionPassed(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>Room inspection &amp; key handover passed</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={duesSettled}
                onChange={(e) => setDuesSettled(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>All outstanding rent dues settled</span>
            </label>
          </div>

          <div className="space-y-1.5">
            <Label>Settlement Remarks (Optional)</Label>
            <Input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Any handover or deposit refund notes..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={vacateMutation.isPending}>
              <LogOut className="h-4 w-4" />
              {vacateMutation.isPending ? 'Archiving...' : 'Confirm Vacate & Archive'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
