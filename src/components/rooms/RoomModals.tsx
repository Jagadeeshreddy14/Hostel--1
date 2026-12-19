import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, CheckCircle2, Plus, Trash2, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../../lib/apiClient';
import { formatDateShort, formatINR } from '../../lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input, Label, SelectField } from '../ui/input';
import type {
  AllocationRecord,
  BedItem,
  BuildingOption,
  FloorOption,
  RentPlanOption,
  RoomItem,
} from './types';
import { isAvailableBedStatus, normalizeBedStatusLabel } from './types';

interface RoomFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingRoom: RoomItem | null;
  buildings: BuildingOption[];
  floors: FloorOption[];
  rentPlans: RentPlanOption[];
}

export const RoomFormDialog: React.FC<RoomFormDialogProps> = ({
  open,
  onOpenChange,
  editingRoom,
  buildings,
  floors,
  rentPlans,
}) => {
  const queryClient = useQueryClient();

  const [buildingId, setBuildingId] = useState('');
  const [floorId, setFloorId] = useState('');
  const [buildingName, setBuildingName] = useState('Main Block');
  const [floorNum, setFloorNum] = useState('1');
  const [roomNumber, setRoomNumber] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState<
    'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING' | 'CUSTOM'
  >('THREE_SHARING');
  const [sharingType, setSharingType] = useState('3');
  const [rentPlanId, setRentPlanId] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('6500');
  const [securityDeposit, setSecurityDeposit] = useState('5000');
  const [attachedBathroom, setAttachedBathroom] = useState(true);
  const [ac, setAc] = useState(false);
  const [balcony, setBalcony] = useState(false);
  const [facilitiesText, setFacilitiesText] = useState('Wi-Fi, Wardrobe, Study Table');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [status, setStatus] = useState('AVAILABLE');

  useEffect(() => {
    if (!open) return;
    if (editingRoom) {
      const bId =
        typeof editingRoom.buildingId === 'object' && editingRoom.buildingId
          ? editingRoom.buildingId._id
          : (editingRoom.buildingId as string) || '';
      const fId =
        typeof editingRoom.floorId === 'object' && editingRoom.floorId
          ? editingRoom.floorId._id
          : (editingRoom.floorId as string) || '';
      const rPlanId =
        typeof editingRoom.rentPlanId === 'object' && editingRoom.rentPlanId
          ? editingRoom.rentPlanId._id
          : (editingRoom.rentPlanId as string) || '';
      setBuildingId(bId);
      setFloorId(fId);
      setBuildingName(editingRoom.building || 'Main Block');
      setFloorNum(String(editingRoom.floor ?? 1));
      setRoomNumber(editingRoom.roomNumber || '');
      setRoomName(editingRoom.roomName || '');
      setRoomType(
        (editingRoom.roomType as typeof roomType) ||
          (editingRoom.sharingType === 1
            ? 'SINGLE'
            : editingRoom.sharingType === 2
            ? 'TWO_SHARING'
            : editingRoom.sharingType === 3
            ? 'THREE_SHARING'
            : editingRoom.sharingType === 4
            ? 'FOUR_SHARING'
            : 'CUSTOM')
      );
      setSharingType(String(editingRoom.sharingType || 3));
      setRentPlanId(rPlanId);
      setMonthlyRent(String(editingRoom.monthlyRent ?? 6500));
      setSecurityDeposit(String(editingRoom.securityDeposit ?? 0));
      setAttachedBathroom(Boolean(editingRoom.attachedBathroom));
      setAc(Boolean(editingRoom.ac));
      setBalcony(Boolean(editingRoom.balcony));
      setFacilitiesText((editingRoom.facilities || []).join(', '));
      setDescription(editingRoom.description || '');
      setPhotoUrl(editingRoom.photographs?.[0] || '');
      setStatus(editingRoom.status || 'AVAILABLE');
    } else {
      const defaultBuilding = buildings[0];
      setBuildingId(defaultBuilding?._id || '');
      setBuildingName(defaultBuilding?.name || 'Main Block');
      const matchingFloors = floors.filter(
        (f) =>
          (typeof f.buildingId === 'object' ? f.buildingId._id : f.buildingId) ===
          defaultBuilding?._id
      );
      const firstFloor = matchingFloors[0] || floors[0];
      setFloorId(firstFloor?._id || '');
      setFloorNum(String(firstFloor?.floorNumber ?? 1));
      setRoomNumber('');
      setRoomName('');
      setRoomType('THREE_SHARING');
      setSharingType('3');
      setRentPlanId('');
      setMonthlyRent('6500');
      setSecurityDeposit('5000');
      setAttachedBathroom(true);
      setAc(false);
      setBalcony(false);
      setFacilitiesText('Wi-Fi, Wardrobe, Study Table');
      setDescription('');
      setPhotoUrl('');
      setStatus('AVAILABLE');
    }
  }, [open, editingRoom, buildings, floors]);

  const filteredFloors = buildingId
    ? floors.filter(
        (f) => (typeof f.buildingId === 'object' ? f.buildingId._id : f.buildingId) === buildingId
      )
    : floors;

  const saveRoomMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        buildingId: buildingId || undefined,
        floorId: floorId || undefined,
        building: buildingName.trim() || 'Main Block',
        floor: Number(floorNum) || 0,
        roomNumber: roomNumber.trim(),
        roomName: roomName.trim() || undefined,
        roomType,
        sharingType: Number(sharingType),
        capacity: Number(sharingType),
        rentPlanId: rentPlanId || undefined,
        monthlyRent: Number(monthlyRent),
        securityDeposit: Number(securityDeposit) || 0,
        attachedBathroom,
        ac,
        balcony,
        facilities: facilitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: description.trim() || undefined,
        photographs: photoUrl.trim() ? [photoUrl.trim()] : [],
        status,
      };
      if (editingRoom) {
        return apiSend(`/api/rooms/${editingRoom._id}`, 'PUT', payload);
      }
      return apiSend(
        '/api/rooms',
        'POST',
        { ...payload, autoCreateBeds: true },
        { entityType: 'ROOM' }
      );
    },
    onSuccess: (res: unknown) => {
      const queued = (res as { queuedOffline?: boolean })?.queuedOffline;
      toast.success(
        queued
          ? 'Offline mode: Room saved to sync queue for cloud creation when online.'
          : editingRoom
          ? 'Room configuration updated.'
          : 'Room and individual beds created successfully.'
      );
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Room save failed.'),
  });

  const handleRoomTypeChange = (nextType: typeof roomType) => {
    setRoomType(nextType);
    if (nextType === 'SINGLE') setSharingType('1');
    else if (nextType === 'TWO_SHARING') setSharingType('2');
    else if (nextType === 'THREE_SHARING') setSharingType('3');
    else if (nextType === 'FOUR_SHARING') setSharingType('4');
  };

  const handleRentPlanChange = (id: string) => {
    setRentPlanId(id);
    const plan = rentPlans.find((p) => p._id === id);
    if (plan) {
      setMonthlyRent(String(plan.monthlyRent));
      setSecurityDeposit(String(plan.securityDeposit));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingRoom ? `Edit Room ${editingRoom.roomNumber}` : 'Add Hostel Room & Beds'}</DialogTitle>
          <DialogDescription>
            {editingRoom
              ? 'Update room specs, linked building/floor, rent plan, and facilities.'
              : 'Automatically generates individual beds matching sharing capacity and links to building/floor.'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveRoomMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Building</Label>
              {buildings.length > 0 ? (
                <SelectField
                  value={buildingId}
                  onChange={(e) => {
                    const bId = e.target.value;
                    setBuildingId(bId);
                    const b = buildings.find((item) => item._id === bId);
                    if (b) setBuildingName(b.name);
                    const firstFloor = floors.find(
                      (f) => (typeof f.buildingId === 'object' ? f.buildingId._id : f.buildingId) === bId
                    );
                    if (firstFloor) {
                      setFloorId(firstFloor._id);
                      setFloorNum(String(firstFloor.floorNumber));
                    }
                  }}
                >
                  <option value="">Manual Building Name</option>
                  {buildings.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </SelectField>
              ) : (
                <Input
                  required
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                />
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Floor</Label>
              {filteredFloors.length > 0 ? (
                <SelectField
                  value={floorId}
                  onChange={(e) => {
                    const fId = e.target.value;
                    setFloorId(fId);
                    const f = floors.find((item) => item._id === fId);
                    if (f) setFloorNum(String(f.floorNumber));
                  }}
                >
                  <option value="">Manual Floor Number</option>
                  {filteredFloors.map((f) => (
                    <option key={f._id} value={f._id}>
                      {f.floorName} (Floor {f.floorNumber})
                    </option>
                  ))}
                </SelectField>
              ) : (
                <Input
                  type="number"
                  min={-5}
                  max={50}
                  required
                  value={floorNum}
                  onChange={(e) => setFloorNum(e.target.value)}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Room Number</Label>
              <Input
                required
                placeholder="101"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Room Name (Optional)</Label>
              <Input
                placeholder="Deluxe Corner"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Room Status</Label>
              <SelectField value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="AVAILABLE">Available</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </SelectField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Room Type</Label>
              <SelectField
                value={roomType}
                onChange={(e) => handleRoomTypeChange(e.target.value as typeof roomType)}
              >
                <option value="SINGLE">Single Sharing</option>
                <option value="TWO_SHARING">Two Sharing</option>
                <option value="THREE_SHARING">Three Sharing</option>
                <option value="FOUR_SHARING">Four Sharing</option>
                <option value="CUSTOM">Custom Sharing</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label>Sharing Capacity (Beds)</Label>
              <Input
                type="number"
                required
                min={1}
                max={20}
                value={sharingType}
                onChange={(e) => setSharingType(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Linked Rent Plan</Label>
              <SelectField value={rentPlanId} onChange={(e) => handleRentPlanChange(e.target.value)}>
                <option value="">Custom Monthly Rent</option>
                {rentPlans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.roomTypeLabel} ({formatINR(p.monthlyRent)})
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Monthly Rent / Bed (INR)</Label>
              <Input
                type="number"
                required
                min={0}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Security Deposit (INR)</Label>
              <Input
                type="number"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={attachedBathroom}
                onChange={(e) => setAttachedBathroom(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>Attached Bathroom</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={ac}
                onChange={(e) => setAc(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>Air Conditioning (AC)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={balcony}
                onChange={(e) => setBalcony(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>Balcony</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Room Facilities (comma-separated)</Label>
              <Input
                value={facilitiesText}
                onChange={(e) => setFacilitiesText(e.target.value)}
                placeholder="Wi-Fi, Wardrobe, Study Table"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Photograph URL (Optional)</Label>
              <div className="flex items-center gap-2">
                <Input
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1"
                />
                <label className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 shrink-0">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result !== 'string') return;
                        const img = new Image();
                        img.onload = () => {
                          const maxW = 1000;
                          const scale = img.width > maxW ? maxW / img.width : 1;
                          const canvas = document.createElement('canvas');
                          canvas.width = Math.round(img.width * scale);
                          canvas.height = Math.round(img.height * scale);
                          const ctx = canvas.getContext('2d');
                          if (ctx) {
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            setPhotoUrl(canvas.toDataURL('image/jpeg', 0.78));
                          } else {
                            setPhotoUrl(reader.result as string);
                          }
                        };
                        img.src = reader.result;
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ventilation, window facing, room notes..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald" disabled={saveRoomMutation.isPending}>
              {saveRoomMutation.isPending
                ? 'Saving...'
                : editingRoom
                ? 'Save Changes'
                : 'Create Room & Beds'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface RoomDetailsDialogProps {
  room: RoomItem | null;
  onClose: () => void;
  canWriteRooms: boolean;
  canManageBedStatus: boolean;
  canAllocate: boolean;
  onEditRoom: (room: RoomItem) => void;
  onManageBed: (room: RoomItem, bed?: BedItem) => void;
  onAllocateBed: (room: RoomItem, bed: BedItem) => void;
}

export const RoomDetailsDialog: React.FC<RoomDetailsDialogProps> = ({
  room,
  onClose,
  canWriteRooms,
  canManageBedStatus,
  canAllocate,
  onEditRoom,
  onManageBed,
  onAllocateBed,
}) => {
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['room-detail', room?._id],
    queryFn: () =>
      apiGet<{ room: RoomItem; beds: BedItem[]; recentAllocations: AllocationRecord[] }>(
        `/api/rooms/${room?._id}`
      ),
    enabled: !!room,
  });

  const deleteRoomMutation = useMutation({
    mutationFn: () => apiSend(`/api/rooms/${room?._id}`, 'DELETE'),
    onSuccess: () => {
      toast.success('Room deleted.');
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Cannot delete room.'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (status: string) => apiSend(`/api/rooms/${room?._id}/status`, 'PATCH', { status }),
    onSuccess: () => {
      toast.success('Room status updated.');
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-detail', room?._id] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Status update failed.'),
  });

  if (!room) return null;

  const liveRoom = detailQuery.data?.room || room;
  const beds = detailQuery.data?.beds || room.beds || [];
  const allocations = detailQuery.data?.recentAllocations || [];

  return (
    <Dialog open={!!room} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Room {liveRoom.roomNumber}
            {liveRoom.roomName ? ` · ${liveRoom.roomName}` : ''}
          </DialogTitle>
          <DialogDescription>
            {liveRoom.building} · Floor {liveRoom.floor} · {liveRoom.sharingType}-Sharing ·{' '}
            {formatINR(liveRoom.monthlyRent)}/bed · Status: {liveRoom.status}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
            <div>
              <p className="text-slate-500">Occupancy</p>
              <p className="font-semibold text-[#0B1F3A] tabular-nums">
                {liveRoom.occupiedBeds} / {beds.length} beds
              </p>
            </div>
            <div>
              <p className="text-slate-500">Security Deposit</p>
              <p className="font-semibold text-[#0B1F3A] tabular-nums">
                {formatINR(liveRoom.securityDeposit || 0)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Amenities</p>
              <p className="font-medium text-slate-800">
                {[
                  liveRoom.attachedBathroom ? 'Attached Bath' : null,
                  liveRoom.ac ? 'AC' : 'Non-AC',
                  liveRoom.balcony ? 'Balcony' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Facilities</p>
              <p className="font-medium text-slate-800 truncate">
                {liveRoom.facilities && liveRoom.facilities.length > 0
                  ? liveRoom.facilities.join(', ')
                  : 'Standard'}
              </p>
            </div>
          </div>

          {liveRoom.description && (
            <p className="text-xs text-slate-600">{liveRoom.description}</p>
          )}

          {liveRoom.photographs && liveRoom.photographs.length > 0 && (
            <div className="flex gap-2 overflow-x-auto">
              {liveRoom.photographs.map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt={`Room ${liveRoom.roomNumber}`}
                  className="h-24 w-36 rounded border border-slate-200 object-cover"
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0B1F3A]">
              Individual Beds ({beds.length} / {liveRoom.capacity} capacity)
            </h3>
            {canWriteRooms && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => onManageBed(liveRoom)}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Bed
                </Button>
                <Button size="sm" variant="outline" onClick={() => onEditRoom(liveRoom)}>
                  Edit Room
                </Button>
                {liveRoom.status !== 'INACTIVE' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleStatusMutation.mutate('INACTIVE')}
                  >
                    Deactivate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="emerald"
                    onClick={() => toggleStatusMutation.mutate('AVAILABLE')}
                  >
                    Activate
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteRoomMutation.isPending}
                  onClick={() => deleteRoomMutation.mutate()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Room
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {beds.map((b) => {
              const avail = isAvailableBedStatus(b.status);
              return (
                <div
                  key={b._id}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-[#0B1F3A]" />
                      <span className="font-mono font-semibold text-[#0B1F3A]">{b.bedCode}</span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={
                          avail
                            ? 'font-medium text-[#059669]'
                            : b.status === 'OCCUPIED'
                            ? 'font-medium text-[#0B1F3A]'
                            : 'font-medium text-amber-700'
                        }
                      >
                        {normalizeBedStatusLabel(b.status)}
                      </span>
                    </div>
                    {b.currentResidentId ? (
                      <p className="mt-1 text-slate-600">
                        Resident: {b.currentResidentId.fullName} ({b.currentResidentId.residentCode})
                      </p>
                    ) : (
                      <p className="mt-1 text-slate-400">{b.bedType || 'SINGLE'} bed</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {avail && canAllocate && (
                      <Button
                        size="sm"
                        variant="emerald"
                        onClick={() => onAllocateBed(liveRoom, b)}
                      >
                        Allocate
                      </Button>
                    )}
                    {(canWriteRooms || canManageBedStatus) && (
                      <Button size="sm" variant="outline" onClick={() => onManageBed(liveRoom, b)}>
                        Manage
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Recent Room Allocation History
            </h4>
            {allocations.length === 0 ? (
              <p className="text-xs text-slate-500">No allocation records for this room yet.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {allocations.map((a) => (
                  <div
                    key={a._id}
                    className="flex items-center justify-between rounded border border-slate-200 px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong className="text-[#0B1F3A]">{a.residentId?.fullName}</strong> · Bed{' '}
                      <span className="font-mono">{a.bedId?.bedCode}</span>
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {a.allocationStatus} · {formatDateShort(a.allocationDate || a.allocatedAt || '')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface BedManageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: RoomItem | null;
  bed: BedItem | null;
  canWriteRooms: boolean;
}

export const BedManageDialog: React.FC<BedManageDialogProps> = ({
  open,
  onOpenChange,
  room,
  bed,
  canWriteRooms,
}) => {
  const queryClient = useQueryClient();
  const [bedNumber, setBedNumber] = useState('');
  const [bedType, setBedType] = useState('SINGLE');
  const [status, setStatus] = useState('AVAILABLE');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (bed) {
      setBedNumber(bed.bedNumber || bed.bedCode || '');
      setBedType(bed.bedType || 'SINGLE');
      setStatus(bed.status === 'VACANT' ? 'AVAILABLE' : bed.status || 'AVAILABLE');
      setNotes(bed.notes || '');
    } else {
      setBedNumber(room ? `${room.roomNumber}-${String.fromCharCode(65 + (room.beds?.length || 0))}` : '');
      setBedType('SINGLE');
      setStatus('AVAILABLE');
      setNotes('');
    }
  }, [open, bed, room]);

  const historyQuery = useQuery({
    queryKey: ['bed-history', bed?._id],
    queryFn: () => apiGet<{ items: AllocationRecord[] }>(`/api/allocations?bedId=${bed?._id}&limit=20`),
    enabled: open && !!bed,
  });

  const saveBedMutation = useMutation({
    mutationFn: () => {
      if (!room) throw new Error('Room required.');
      if (bed) {
        if (canWriteRooms) {
          return apiSend(`/api/beds/${bed._id}`, 'PUT', {
            bedNumber: bedNumber.trim(),
            bedType,
            status: bed.status === 'OCCUPIED' ? undefined : status,
            notes,
          });
        }
        return apiSend(`/api/beds/${bed._id}/status`, 'PATCH', { status, notes });
      }
      return apiSend(
        '/api/beds',
        'POST',
        { roomId: room._id, bedNumber: bedNumber.trim(), bedType, status, notes },
        { entityType: 'BED' }
      );
    },
    onSuccess: (res: unknown) => {
      const queued = (res as { queuedOffline?: boolean })?.queuedOffline;
      toast.success(
        queued
          ? 'Offline mode: Bed queued for cloud sync.'
          : bed
          ? 'Bed details updated.'
          : 'Individual bed created.'
      );
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-detail', room?._id] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save bed.'),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {bed ? `Manage Bed ${bed.bedCode}` : `Add Bed to Room ${room?.roomNumber}`}
          </DialogTitle>
          <DialogDescription>
            {bed
              ? 'Update bed metadata, place under maintenance, restore availability, or inspect bed history.'
              : `Room capacity is ${room?.capacity}. Duplicate bed numbers are prevented automatically.`}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveBedMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Bed Number / Code</Label>
              <Input
                required
                disabled={!canWriteRooms && !!bed}
                value={bedNumber}
                onChange={(e) => setBedNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Bed Type</Label>
              <SelectField
                disabled={!canWriteRooms && !!bed}
                value={bedType}
                onChange={(e) => setBedType(e.target.value)}
              >
                <option value="SINGLE">Single</option>
                <option value="COT">Standard Cot</option>
                <option value="BUNK_LOWER">Bunk Lower</option>
                <option value="BUNK_UPPER">Bunk Upper</option>
                <option value="DELUXE">Deluxe</option>
              </SelectField>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Bed Status</Label>
            {bed?.status === 'OCCUPIED' ? (
              <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Currently <strong>Occupied</strong> by {bed.currentResidentId?.fullName || 'Resident'}. Vacate or transfer resident first to free this bed.
              </div>
            ) : (
              <SelectField value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="AVAILABLE">Available</option>
                <option value="RESERVED">Reserved</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </SelectField>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Notes / Maintenance Remarks</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mattress replaced, fan repair, etc."
            />
          </div>

          {bed && bed.status !== 'OCCUPIED' && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setStatus('MAINTENANCE')}
              >
                <Wrench className="h-3.5 w-3.5" />
                Set Maintenance
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setStatus('AVAILABLE')}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                Restore Available
              </Button>
            </div>
          )}

          {bed && (
            <div className="border-t border-slate-200 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Bed Allocation History
              </p>
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {(historyQuery.data?.items || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No historical allocations on this bed.</p>
                ) : (
                  (historyQuery.data?.items || []).map((a) => (
                    <div
                      key={a._id}
                      className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        <strong>{a.residentId?.fullName}</strong> ({a.allocationStatus})
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {formatDateShort(a.allocationDate || a.allocatedAt || '')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="emerald" disabled={saveBedMutation.isPending}>
              {saveBedMutation.isPending ? 'Saving...' : bed ? 'Update Bed' : 'Create Bed'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
