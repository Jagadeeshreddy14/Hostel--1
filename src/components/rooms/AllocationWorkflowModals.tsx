import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, BedDouble, Check, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../../lib/apiClient';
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
import type { AllocationRecord, BedItem, ResidentChoice, RoomItem } from './types';
import { isAvailableBedStatus } from './types';

interface AllocateBedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rooms: RoomItem[];
  initialRoom?: RoomItem | null;
  initialBed?: BedItem | null;
  canApproveReserved: boolean;
  onOfflineQueued?: () => void;
}

export const AllocateBedModal: React.FC<AllocateBedModalProps> = ({
  open,
  onOpenChange,
  rooms,
  initialRoom,
  initialBed,
  canApproveReserved,
  onOfflineQueued,
}) => {
  const queryClient = useQueryClient();
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const [residentId, setResidentId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [bedId, setBedId] = useState('');
  const [allocationDate, setAllocationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [monthlyRent, setMonthlyRent] = useState('6500');
  const [depositAmount, setDepositAmount] = useState('5000');
  const [remarks, setRemarks] = useState('');
  const [allowReserved, setAllowReserved] = useState(false);

  const residentsQuery = useQuery({
    queryKey: ['residents-allocation-choices'],
    queryFn: () => apiGet<{ items: ResidentChoice[] }>('/api/residents?status=ACTIVE&limit=200'),
    enabled: open,
  });

  const unallocatedResidents = useMemo(
    () => (residentsQuery.data?.items || []).filter((r) => !r.bedId),
    [residentsQuery.data]
  );

  useEffect(() => {
    if (!open) return;
    setResidentId('');
    setRoomId(initialRoom?._id || '');
    setBedId(initialBed?._id || '');
    setAllocationDate(new Date().toISOString().slice(0, 10));
    setMonthlyRent(String(initialRoom?.monthlyRent ?? 6500));
    setDepositAmount(String(initialRoom?.securityDeposit ?? 5000));
    setRemarks('');
    setAllowReserved(initialBed?.status === 'RESERVED');
  }, [open, initialRoom, initialBed]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r._id === roomId) || null,
    [rooms, roomId]
  );

  const candidateBeds = useMemo(() => {
    if (!selectedRoom) return [];
    return selectedRoom.beds.filter(
      (b) =>
        isAvailableBedStatus(b.status) ||
        (canApproveReserved && allowReserved && b.status === 'RESERVED')
    );
  }, [selectedRoom, canApproveReserved, allowReserved]);

  const selectedResident = useMemo(
    () => unallocatedResidents.find((r) => r._id === residentId) || null,
    [unallocatedResidents, residentId]
  );

  const selectedBed = useMemo(
    () => candidateBeds.find((b) => b._id === bedId) || null,
    [candidateBeds, bedId]
  );

  const allocateMutation = useMutation({
    mutationFn: () =>
      apiSend(
        '/api/allocations',
        'POST',
        {
          residentId,
          roomId: roomId || undefined,
          bedId,
          allocationDate: new Date(allocationDate).toISOString(),
          monthlyRent: Number(monthlyRent),
          depositAmount: Number(depositAmount) || 0,
          remarks: remarks.trim() || undefined,
          allowReserved,
          // Metadata preserved for offline provisional queue display; cloud schema ignores extras safely
          residentName: selectedResident?.fullName,
          roomNumber: selectedRoom?.roomNumber,
          bedCode: selectedBed?.bedCode,
        },
        { entityType: 'BED_ALLOCATION' }
      ),
    onSuccess: (res: unknown) => {
      const queued = (res as { queuedOffline?: boolean })?.queuedOffline;
      if (queued) {
        toast.info(
          'Offline mode: Allocation recorded as Provisional Request. Bed will NOT show as confirmed occupied until cloud sync validates availability.'
        );
        onOfflineQueued?.();
      } else {
        toast.success('Bed allocated and resident assigned.');
      }
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Allocation failed.'),
  });

  const stepComplete = {
    resident: Boolean(residentId),
    room: Boolean(roomId),
    bed: Boolean(bedId),
    terms: Number(monthlyRent) >= 0 && Boolean(allocationDate),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Guided Bed Allocation</DialogTitle>
          <DialogDescription>
            Assign an unallocated active resident to an available bed with full cloud conflict validation.
          </DialogDescription>
        </DialogHeader>

        {isOffline && (
          <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <strong>Offline Provisional Mode:</strong> Allocations created offline stay{' '}
            <em>Pending Provisional</em> and never overwrite newer cloud bookings when reconnected.
          </div>
        )}

        {/* Compact Progress Strip */}
        <div className="grid grid-cols-4 gap-2 text-[11px]">
          {[
            { label: '1. Resident', done: stepComplete.resident },
            { label: '2. Room', done: stepComplete.room },
            { label: '3. Bed', done: stepComplete.bed },
            { label: '4. Confirm', done: stepComplete.resident && stepComplete.bed && stepComplete.terms },
          ].map((s) => (
            <div
              key={s.label}
              className={`flex items-center gap-1.5 rounded border px-2 py-1.5 font-medium ${
                s.done
                  ? 'border-[#059669] bg-emerald-50/60 text-[#059669]'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              {s.done && <Check className="h-3 w-3 shrink-0" />}
              <span className="truncate">{s.label}</span>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            allocateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label>1. Select Active Unallocated Resident</Label>
            <SelectField
              required
              value={residentId}
              onChange={(e) => {
                const id = e.target.value;
                setResidentId(id);
                const r = unallocatedResidents.find((item) => item._id === id);
                if (r && !initialRoom) {
                  setDepositAmount(String(r.securityDeposit ?? 5000));
                }
              }}
            >
              <option value="">Choose unallocated resident...</option>
              {unallocatedResidents.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.fullName} ({r.residentCode} · {r.mobile})
                </option>
              ))}
            </SelectField>
            {unallocatedResidents.length === 0 && !residentsQuery.isLoading && (
              <p className="text-[11px] text-amber-700">
                All active residents already have an assigned bed. Register or vacate a resident first.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>2. Select Room</Label>
              <SelectField
                required
                value={roomId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRoomId(id);
                  setBedId('');
                  const rm = rooms.find((item) => item._id === id);
                  if (rm) {
                    setMonthlyRent(String(rm.monthlyRent));
                    setDepositAmount(String(rm.securityDeposit ?? 5000));
                  }
                }}
              >
                <option value="">Select room...</option>
                {rooms
                  .filter((r) => !['MAINTENANCE', 'INACTIVE'].includes(r.status))
                  .map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.building} · Floor {r.floor} · Room {r.roomNumber} ({r.availableBeds} avail)
                    </option>
                  ))}
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label>3. Select Bed</Label>
              <SelectField required value={bedId} onChange={(e) => setBedId(e.target.value)}>
                <option value="">Select bed...</option>
                {candidateBeds.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedCode} ({b.status === 'RESERVED' ? 'Reserved' : 'Available'} · {b.bedType || 'SINGLE'})
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          {canApproveReserved && (
            <label className="flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={allowReserved}
                onChange={(e) => setAllowReserved(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>Include Reserved beds (Manager/Admin approval override)</span>
            </label>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Allocation Date</Label>
              <Input
                type="date"
                required
                value={allocationDate}
                onChange={(e) => setAllocationDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Monthly Rent (INR)</Label>
              <Input
                type="number"
                required
                min={0}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Deposit Amount (INR)</Label>
              <Input
                type="number"
                min={0}
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Allocation Remarks (Optional)</Label>
            <Input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Window bed preference, admission reference..."
            />
          </div>

          {selectedResident && selectedBed && selectedRoom && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-slate-700">
              Allocating <strong>{selectedResident.fullName}</strong> to{' '}
              <strong className="font-mono">
                {selectedRoom.roomNumber} · {selectedBed.bedCode}
              </strong>{' '}
              at <strong>{formatINR(Number(monthlyRent))}</strong>/month.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="emerald"
              disabled={allocateMutation.isPending || !residentId || !bedId}
            >
              <BedDouble className="h-4 w-4" />
              {allocateMutation.isPending
                ? 'Confirming...'
                : isOffline
                ? 'Queue Provisional Allocation'
                : 'Confirm Bed Allocation'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface TransferBedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rooms: RoomItem[];
  activeAllocations: AllocationRecord[];
  initialResidentId?: string;
}

export const TransferBedModal: React.FC<TransferBedModalProps> = ({
  open,
  onOpenChange,
  rooms,
  activeAllocations,
  initialResidentId,
}) => {
  const queryClient = useQueryClient();
  const [residentId, setResidentId] = useState('');
  const [toRoomId, setToRoomId] = useState('');
  const [toBedId, setToBedId] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('Resident requested room upgrade');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [remarks, setRemarks] = useState('');

  useEffect(() => {
    if (!open) return;
    setResidentId(initialResidentId || activeAllocations[0]?.residentId?._id || '');
    setToRoomId('');
    setToBedId('');
    setTransferDate(new Date().toISOString().slice(0, 10));
    setReason('Resident requested room change');
    setMonthlyRent('');
    setRemarks('');
  }, [open, initialResidentId, activeAllocations]);

  const currentAllocation = useMemo(
    () => activeAllocations.find((a) => a.residentId?._id === residentId) || null,
    [activeAllocations, residentId]
  );

  const destRoom = useMemo(() => rooms.find((r) => r._id === toRoomId) || null, [rooms, toRoomId]);
  const destBeds = useMemo(
    () =>
      (destRoom?.beds || []).filter(
        (b) => isAvailableBedStatus(b.status) && b._id !== currentAllocation?.bedId?._id
      ),
    [destRoom, currentAllocation]
  );

  const transferMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/bed-transfers', 'POST', {
        residentId,
        toBedId,
        transferDate: new Date(transferDate).toISOString(),
        reason: reason.trim(),
        remarks: remarks.trim() || undefined,
        monthlyRent: monthlyRent ? Number(monthlyRent) : undefined,
      }),
    onSuccess: () => {
      toast.success('Bed transferred atomically and previous allocation history preserved.');
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['bed-transfers'] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Transfer failed.'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Bed Transfer Workflow</DialogTitle>
          <DialogDescription>
            Atomically frees the current bed, assigns the new bed, and preserves allocation history.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            transferMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label>Select Resident with Active Bed</Label>
            <SelectField required value={residentId} onChange={(e) => setResidentId(e.target.value)}>
              <option value="">Choose allocated resident...</option>
              {activeAllocations.map((a) => (
                <option key={a._id} value={a.residentId._id}>
                  {a.residentId.fullName} ({a.residentId.residentCode}) · Room {a.roomId?.roomNumber} /{' '}
                  {a.bedId?.bedCode}
                </option>
              ))}
            </SelectField>
          </div>

          {currentAllocation && (
            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="text-slate-500">Current Assignment</p>
              <p className="font-semibold text-[#0B1F3A] mt-0.5">
                {currentAllocation.roomId?.building} · Room {currentAllocation.roomId?.roomNumber} · Bed{' '}
                {currentAllocation.bedId?.bedCode} ({formatINR(currentAllocation.monthlyRent)}/mo)
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Destination Room</Label>
              <SelectField
                required
                value={toRoomId}
                onChange={(e) => {
                  const id = e.target.value;
                  setToRoomId(id);
                  setToBedId('');
                  const rm = rooms.find((item) => item._id === id);
                  if (rm) setMonthlyRent(String(rm.monthlyRent));
                }}
              >
                <option value="">Select destination room...</option>
                {rooms
                  .filter((r) => !['MAINTENANCE', 'INACTIVE'].includes(r.status) && r.availableBeds > 0)
                  .map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.building} · Room {r.roomNumber} ({r.availableBeds} avail)
                    </option>
                  ))}
              </SelectField>
            </div>

            <div className="space-y-1.5">
              <Label>Destination Bed</Label>
              <SelectField required value={toBedId} onChange={(e) => setToBedId(e.target.value)}>
                <option value="">Select destination bed...</option>
                {destBeds.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bedCode} ({b.bedType || 'SINGLE'})
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Transfer Date</Label>
              <Input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>New Monthly Rent (INR)</Label>
              <Input
                type="number"
                min={0}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                placeholder="Auto from destination room"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Transfer Reason</Label>
            <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Remarks (Optional)</Label>
            <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="emerald"
              disabled={transferMutation.isPending || !residentId || !toBedId}
            >
              <ArrowRightLeft className="h-4 w-4" />
              {transferMutation.isPending ? 'Transferring...' : 'Confirm Transfer'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface VacateAllocationModalProps {
  allocation: AllocationRecord | null;
  onClose: () => void;
}

export const VacateAllocationModal: React.FC<VacateAllocationModalProps> = ({
  allocation,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('Completed Stay');
  const [depositRefunded, setDepositRefunded] = useState('0');
  const [markResidentVacated, setMarkResidentVacated] = useState(true);

  useEffect(() => {
    if (!allocation) return;
    setReason('Completed Stay');
    setDepositRefunded(String(allocation.depositAmount ?? 0));
    setMarkResidentVacated(true);
  }, [allocation]);

  const vacateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/allocations/${allocation?._id}/vacate`, 'POST', {
        reason: reason.trim() || 'Completed Stay',
        depositRefunded: Number(depositRefunded) || 0,
        duesSettled: true,
        markResidentVacated,
      }),
    onSuccess: () => {
      toast.success('Bed vacated and released to Available status.');
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Vacating failed.'),
  });

  if (!allocation) return null;

  return (
    <Dialog open={!!allocation} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Vacate Bed &amp; Release</DialogTitle>
          <DialogDescription>
            Close active allocation for <strong>{allocation.residentId?.fullName}</strong> (Bed{' '}
            <span className="font-mono">{allocation.bedId?.bedCode}</span>) and release bed.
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
            <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Deposit Refunded (INR)</Label>
            <Input
              type="number"
              min={0}
              value={depositRefunded}
              onChange={(e) => setDepositRefunded(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={markResidentVacated}
              onChange={(e) => setMarkResidentVacated(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            <span>Archive resident status to Vacated (preserves full history)</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={vacateMutation.isPending}>
              <LogOut className="h-4 w-4" />
              {vacateMutation.isPending ? 'Releasing...' : 'Vacate & Release Bed'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
