import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRightLeft,
  BarChart3,
  BedDouble,
  Clock,
  LayoutGrid,
  Plus,
  Search,
  TableProperties,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import {
  listOutboxConflicts,
  listProvisionalAllocations,
  resolveOutboxConflict,
  type OutboxMutation,
} from '../lib/offlineDb';
import { formatDateShort, formatINR } from '../lib/utils';
import {
  AllocateBedModal,
  TransferBedModal,
  VacateAllocationModal,
} from '../components/rooms/AllocationWorkflowModals';
import { RoomVisualGrid, RoomTableView } from '../components/rooms/RoomGridAndTable';
import {
  BedManageDialog,
  RoomDetailsDialog,
  RoomFormDialog,
} from '../components/rooms/RoomModals';
import { RoomOccupancyDashboard } from '../components/rooms/RoomOccupancyDashboard';
import type {
  AllocationRecord,
  BedItem,
  BedTransferRecord,
  BuildingOption,
  FloorOption,
  RentPlanOption,
  RoomItem,
  RoomOccupancyDashboardData,
} from '../components/rooms/types';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input, SelectField } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

type ActiveTab = 'GRID' | 'TABLE' | 'OCCUPANCY' | 'ALLOCATIONS' | 'OFFLINE_QUEUE';

export const RoomsBedsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const isResident = user?.roleName === 'RESIDENT' || user?.role === 'RESIDENT';

  const canWriteRooms = hasPermission('rooms:write');
  const canAllocate =
    hasPermission('rooms:write') || hasPermission('allocations:write');
  const canManageBedStatus =
    hasPermission('rooms:write') || hasPermission('beds:maintenance');
  const canVacate =
    hasPermission('residents:vacate') || hasPermission('rooms:write');
  const canApproveReserved = ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'].includes(
    user?.roleName || user?.role || ''
  );

  const [tab, setTab] = useState<ActiveTab>('GRID');
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('');
  const [sharingFilter, setSharingFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // Modal states
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<RoomItem | null>(null);
  const [detailRoom, setDetailRoom] = useState<RoomItem | null>(null);
  const [bedModalState, setBedModalState] = useState<{
    open: boolean;
    room: RoomItem | null;
    bed: BedItem | null;
  }>({ open: false, room: null, bed: null });

  const [allocateModalState, setAllocateModalState] = useState<{
    open: boolean;
    room: RoomItem | null;
    bed: BedItem | null;
  }>({ open: false, room: null, bed: null });
  const [transferOpen, setTransferOpen] = useState(false);
  const [vacateTarget, setVacateTarget] = useState<AllocationRecord | null>(null);

  const [provisionalOutbox, setProvisionalOutbox] = useState<OutboxMutation[]>([]);
  const [outboxConflicts, setOutboxConflicts] = useState<OutboxMutation[]>([]);

  const refreshOfflineState = useCallback(async () => {
    const [prov, conflicts] = await Promise.all([
      listProvisionalAllocations(),
      listOutboxConflicts(),
    ]);
    setProvisionalOutbox(prov);
    setOutboxConflicts(conflicts);
  }, []);

  useEffect(() => {
    void refreshOfflineState();
  }, [refreshOfflineState]);

  const roomsQuery = useQuery({
    queryKey: ['rooms', page, search, buildingFilter, sharingFilter, statusFilter],
    queryFn: () =>
      apiGet<{
        items: RoomItem[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(
        `/api/rooms?page=${page}&limit=30&search=${encodeURIComponent(
          search
        )}&building=${encodeURIComponent(buildingFilter)}&sharingType=${encodeURIComponent(
          sharingFilter
        )}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const occupancyQuery = useQuery({
    queryKey: ['room-occupancy'],
    queryFn: () => apiGet<RoomOccupancyDashboardData>('/api/dashboard/room-occupancy'),
    enabled: !isResident,
  });

  const buildingsQuery = useQuery({
    queryKey: ['buildings-dropdown'],
    queryFn: () => apiGet<{ items: BuildingOption[] }>('/api/buildings'),
    enabled: !isResident,
  });

  const floorsQuery = useQuery({
    queryKey: ['floors-dropdown'],
    queryFn: () => apiGet<{ items: FloorOption[] }>('/api/floors'),
    enabled: !isResident,
  });

  const rentPlansQuery = useQuery({
    queryKey: ['rent-plans-dropdown'],
    queryFn: () => apiGet<{ items: RentPlanOption[] }>('/api/rent-plans'),
    enabled: !isResident && canWriteRooms,
  });

  const allocationsQuery = useQuery({
    queryKey: ['allocations'],
    queryFn: () => apiGet<{ items: AllocationRecord[] }>('/api/allocations?limit=100'),
  });

  const transfersQuery = useQuery({
    queryKey: ['bed-transfers'],
    queryFn: () => apiGet<{ items: BedTransferRecord[] }>('/api/bed-transfers?limit=50'),
  });

  const handleDismissConflict = async (id: string) => {
    await resolveOutboxConflict(id);
    toast.success('Conflict item dismissed.');
    await refreshOfflineState();
    void queryClient.invalidateQueries();
  };

  // Resident Self-Service View
  if (isResident) {
    const myRoom = roomsQuery.data?.items?.[0];
    const myAllocations = allocationsQuery.data?.items || [];
    const myTransfers = transfersQuery.data?.items || [];
    const activeAlloc = myAllocations.find((a) => a.isActive);

    return (
      <div className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-base text-[#082B59]">
              My Assigned Room &amp; Bed
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!myRoom ? (
              <p className="text-sm text-[#5E6C84]">
                No room or bed is currently assigned to your resident profile.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
                <div>
                  <p className="text-xs text-[#5E6C84]">Building &amp; Floor</p>
                  <p className="font-bold text-[#082B59] mt-0.5">
                    {myRoom.building} · Floor {myRoom.floor}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#5E6C84]">Room Number</p>
                  <p className="font-mono font-bold text-[#082B59] mt-0.5">
                    {myRoom.roomNumber} ({myRoom.sharingType}-Sharing)
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#5E6C84]">Assigned Bed</p>
                  <p className="font-mono font-bold text-[#16A36A] mt-0.5">
                    {activeAlloc?.bedId?.bedCode || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#5E6C84]">Monthly Rent</p>
                  <p className="font-bold tabular-nums text-[#082B59] mt-0.5">
                    {formatINR(activeAlloc?.monthlyRent ?? myRoom.monthlyRent)}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base text-[#082B59]">My Allocation History</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Room</TableHead>
                  <TableHead>Bed</TableHead>
                  <TableHead>Rent</TableHead>
                  <TableHead>From Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {myAllocations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-6 text-center text-[#5E6C84]">
                      No allocation history recorded.
                    </TableCell>
                  </TableRow>
                ) : (
                  myAllocations.map((a) => (
                    <TableRow key={a._id}>
                      <TableCell className="font-mono">{a.roomId?.roomNumber}</TableCell>
                      <TableCell className="font-mono">{a.bedId?.bedCode}</TableCell>
                      <TableCell className="tabular-nums">{formatINR(a.monthlyRent)}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatDateShort(a.allocationDate || a.allocatedAt || '')}
                      </TableCell>
                      <TableCell className="font-semibold text-[#082B59]">{a.allocationStatus}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {myTransfers.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-[#082B59]">My Bed Transfer History</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>From Bed</TableHead>
                    <TableHead>To Bed</TableHead>
                    <TableHead>Transfer Date</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {myTransfers.map((t) => (
                    <TableRow key={t._id}>
                      <TableCell className="font-mono">
                        {t.fromRoomId?.roomNumber} / {t.fromBedId?.bedCode}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-[#16A36A]">
                        {t.toRoomId?.roomNumber} / {t.toBedId?.bedCode}
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDateShort(t.transferDate)}</TableCell>
                      <TableCell>{t.reason}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  const rooms = roomsQuery.data?.items || [];
  const allAllocations = allocationsQuery.data?.items || [];
  const activeAllocations = allAllocations.filter((a) => a.isActive);
  const transfers = transfersQuery.data?.items || [];
  const provisionalPendingCount = provisionalOutbox.length + outboxConflicts.length;

  return (
    <div className="space-y-5">
      {/* Top Action & View Switcher */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F7FB] p-1">
              <button
                type="button"
                onClick={() => setTab('GRID')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'GRID'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Visual Grid
              </button>
              <button
                type="button"
                onClick={() => setTab('TABLE')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'TABLE'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <TableProperties className="h-3.5 w-3.5" />
                Room Table
              </button>
              <button
                type="button"
                onClick={() => setTab('OCCUPANCY')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'OCCUPANCY'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Occupancy Dashboard
              </button>
              <button
                type="button"
                onClick={() => setTab('ALLOCATIONS')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  tab === 'ALLOCATIONS'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <BedDouble className="h-3.5 w-3.5" />
                Allocations &amp; Transfers ({activeAllocations.length})
              </button>
              {provisionalPendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('OFFLINE_QUEUE')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    tab === 'OFFLINE_QUEUE'
                      ? 'bg-[#D97706] text-white shadow-xs'
                      : 'bg-amber-100/70 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Provisional / Conflicts ({provisionalPendingCount})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canAllocate && (
                <>
                  <Button
                    variant="emerald"
                    size="sm"
                    onClick={() => setAllocateModalState({ open: true, room: null, bed: null })}
                  >
                    <BedDouble className="h-4 w-4" />
                    Allocate Bed
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={activeAllocations.length === 0}
                    onClick={() => setTransferOpen(true)}
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    Change / Transfer Room
                  </Button>
                </>
              )}
              {canWriteRooms && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setEditingRoom(null);
                    setRoomFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Room
                </Button>
              )}
              {canWriteRooms && (
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#082B59] hover:bg-slate-50">
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const text = await file.text();
                        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                        if (lines.length < 2) {
                          toast.error('CSV must include a header row and at least one room.');
                          return;
                        }
                        const headers = lines[0].split(',').map((h) => h.trim());
                        const rooms = lines.slice(1).map((line) => {
                          const cols = line.split(',').map((c) => c.trim());
                          const obj: Record<string, string> = {};
                          headers.forEach((h, idx) => {
                            obj[h] = cols[idx] ?? '';
                          });
                          return {
                            roomNumber: obj.roomNumber,
                            sharingCapacity: Number(obj.sharingCapacity || obj.capacity || 1),
                            monthlyRent: Number(obj.monthlyRent || 0),
                            roomType: obj.roomType || 'SINGLE',
                            attachedBathroom: obj.attachedBathroom === 'true',
                            ac: obj.ac === 'true',
                            balcony: obj.balcony === 'true',
                          };
                        });
                        const data = await apiSend<{ createdCount: number }>(
                          '/api/rooms/bulk',
                          'POST',
                          { rooms }
                        );
                        toast.success(`Uploaded ${data.createdCount} room(s) from CSV.`);
                        queryClient.invalidateQueries();
                      } catch (err: unknown) {
                        toast.error(err instanceof Error ? err.message : 'CSV upload failed.');
                      }
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Search & Filters for Grid and Table */}
          {(tab === 'GRID' || tab === 'TABLE') && (
            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[#E5EAF2]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search room no, name, block..."
                  className="pl-9"
                />
              </div>

              <SelectField
                value={buildingFilter}
                onChange={(e) => {
                  setBuildingFilter(e.target.value);
                  setPage(1);
                }}
                className="w-44"
                aria-label="Filter building"
              >
                <option value="">All Buildings</option>
                {(buildingsQuery.data?.items || []).map((b) => (
                  <option key={b._id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </SelectField>

              <SelectField
                value={sharingFilter}
                onChange={(e) => {
                  setSharingFilter(e.target.value);
                  setPage(1);
                }}
                className="w-40"
                aria-label="Filter sharing capacity"
              >
                <option value="">All Sharing</option>
                <option value="1">1-Sharing</option>
                <option value="2">2-Sharing</option>
                <option value="3">3-Sharing</option>
                <option value="4">4-Sharing</option>
              </SelectField>

              <SelectField
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-40"
                aria-label="Filter room status"
              >
                <option value="">All Statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="OCCUPIED">Occupied</option>
                <option value="FULL">Full</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="INACTIVE">Inactive</option>
              </SelectField>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sync conflict callout if any */}
      {outboxConflicts.length > 0 && tab !== 'OFFLINE_QUEUE' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              {outboxConflicts.length} offline operation(s) detected a cloud conflict and were NOT
              overwritten. Review them in the Provisional / Conflicts tab.
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={() => setTab('OFFLINE_QUEUE')}>
            Review Conflicts
          </Button>
        </div>
      )}

      {/* Main View Content */}
      {tab === 'GRID' && (
        <RoomVisualGrid
          rooms={rooms}
          isLoading={roomsQuery.isLoading}
          provisionalOutbox={provisionalOutbox}
          canWriteRooms={canWriteRooms}
          canAllocate={canAllocate}
          canManageBedStatus={canManageBedStatus}
          onViewRoom={(r) => setDetailRoom(r)}
          onEditRoom={(r) => {
            setEditingRoom(r);
            setRoomFormOpen(true);
          }}
          onManageBed={(r, b) => setBedModalState({ open: true, room: r, bed: b || null })}
          onAllocateBed={(r, b) => setAllocateModalState({ open: true, room: r, bed: b })}
        />
      )}

      {tab === 'TABLE' && (
        <RoomTableView
          rooms={rooms}
          isLoading={roomsQuery.isLoading}
          canWriteRooms={canWriteRooms}
          canAllocate={canAllocate}
          canManageBedStatus={canManageBedStatus}
          onViewRoom={(r) => setDetailRoom(r)}
          onEditRoom={(r) => {
            setEditingRoom(r);
            setRoomFormOpen(true);
          }}
          onManageBed={(r, b) => setBedModalState({ open: true, room: r, bed: b || null })}
          onAllocateBed={(r, b) => setAllocateModalState({ open: true, room: r, bed: b })}
        />
      )}

      {(tab === 'GRID' || tab === 'TABLE') &&
        roomsQuery.data &&
        roomsQuery.data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Page {roomsQuery.data.pagination.page} of {roomsQuery.data.pagination.totalPages} ·{' '}
              {roomsQuery.data.pagination.total} rooms
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= roomsQuery.data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}

      {tab === 'OCCUPANCY' && (
        <RoomOccupancyDashboard data={occupancyQuery.data} isLoading={occupancyQuery.isLoading} />
      )}

      {tab === 'ALLOCATIONS' && (
        <div className="space-y-6">
          <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-[#082B59]">
                Bed Allocations ({allAllocations.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Resident</TableHead>
                    <TableHead>Room &amp; Bed</TableHead>
                    <TableHead>Monthly Rent</TableHead>
                    <TableHead>Allocated Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allAllocations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-[#5E6C84]">
                        No bed allocations recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    allAllocations.map((a) => (
                      <TableRow key={a._id}>
                        <TableCell>
                          <p className="font-medium text-[#172B4D]">{a.residentId?.fullName}</p>
                          <p className="font-mono text-[11px] text-[#5E6C84]">
                            {a.residentId?.residentCode}
                          </p>
                        </TableCell>
                        <TableCell className="font-mono">
                          {a.roomId?.building} · Room {a.roomId?.roomNumber} ·{' '}
                          <strong className="text-[#082B59]">{a.bedId?.bedCode}</strong>
                        </TableCell>
                        <TableCell className="tabular-nums">{formatINR(a.monthlyRent)}</TableCell>
                        <TableCell className="tabular-nums">
                          {formatDateShort(a.allocationDate || a.allocatedAt || '')}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`text-xs font-semibold ${
                              a.allocationStatus === 'ACTIVE'
                                ? 'text-[#16A36A]'
                                : a.allocationStatus === 'TRANSFERRED'
                                ? 'text-[#1769D2]'
                                : 'text-[#5E6C84]'
                            }`}
                          >
                            {a.allocationStatus}
                          </span>
                        </TableCell>
                        <TableCell className="text-right space-x-2 whitespace-nowrap">
                          {a.isActive && canVacate && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => setVacateTarget(a)}
                            >
                              Vacate &amp; Release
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

          <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-base text-[#082B59]">
                Bed Transfer History ({transfers.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Resident</TableHead>
                    <TableHead>From Bed</TableHead>
                    <TableHead>To Bed</TableHead>
                    <TableHead>Transfer Date</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transfers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-[#5E6C84]">
                        No bed transfers recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transfers.map((t) => (
                      <TableRow key={t._id}>
                        <TableCell className="font-medium text-[#172B4D]">
                          {t.residentId?.fullName} ({t.residentId?.residentCode})
                        </TableCell>
                        <TableCell className="font-mono">
                          Room {t.fromRoomId?.roomNumber} / {t.fromBedId?.bedCode}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-[#16A36A]">
                          Room {t.toRoomId?.roomNumber} / {t.toBedId?.bedCode}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatDateShort(t.transferDate)}
                        </TableCell>
                        <TableCell>{t.reason}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'OFFLINE_QUEUE' && (
        <div className="space-y-4">
          <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
            <CardHeader>
              <CardTitle className="text-base text-[#082B59]">
                Offline Provisional Bed Allocations &amp; Sync Conflicts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {provisionalOutbox.length === 0 && outboxConflicts.length === 0 ? (
                <p className="text-sm text-[#5E6C84]">
                  No provisional allocations or sync conflicts pending.
                </p>
              ) : (
                [...outboxConflicts, ...provisionalOutbox.filter((p) => p.status === 'PENDING')].map(
                  (item) => (
                    <div
                      key={item.id}
                      className={`flex flex-col gap-2 rounded-xl border p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
                        item.status === 'PENDING'
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-rose-200 bg-rose-50/40'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-[#082B59]">
                          {item.entityType} ·{' '}
                          {item.status === 'PENDING'
                            ? 'Provisional (Pending Cloud Validation)'
                            : `Conflict (${item.status})`}
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          {item.entityType === 'BED_ALLOCATION'
                            ? `Resident: ${String(
                                item.payload?.residentName || item.payload?.residentId
                              )} · Room ${String(item.payload?.roomNumber || '—')} / Bed ${String(
                                item.payload?.bedCode || item.payload?.bedId
                              )}`
                            : JSON.stringify(item.payload)}
                        </p>
                        {item.errorMessage && (
                          <p className="mt-1 font-medium text-red-700">{item.errorMessage}</p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleDismissConflict(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Dismiss
                      </Button>
                    </div>
                  )
                )
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modals */}
      <RoomFormDialog
        open={roomFormOpen}
        onOpenChange={setRoomFormOpen}
        editingRoom={editingRoom}
        buildings={buildingsQuery.data?.items || []}
        floors={floorsQuery.data?.items || []}
        rentPlans={rentPlansQuery.data?.items || []}
      />

      <RoomDetailsDialog
        room={detailRoom}
        onClose={() => setDetailRoom(null)}
        canWriteRooms={canWriteRooms}
        canManageBedStatus={canManageBedStatus}
        canAllocate={canAllocate}
        onEditRoom={(r) => {
          setDetailRoom(null);
          setEditingRoom(r);
          setRoomFormOpen(true);
        }}
        onManageBed={(r, b) => setBedModalState({ open: true, room: r, bed: b || null })}
        onAllocateBed={(r, b) => {
          setDetailRoom(null);
          setAllocateModalState({ open: true, room: r, bed: b });
        }}
      />

      <BedManageDialog
        open={bedModalState.open}
        onOpenChange={(open) => setBedModalState((prev) => ({ ...prev, open }))}
        room={bedModalState.room}
        bed={bedModalState.bed}
        canWriteRooms={canWriteRooms}
      />

      <AllocateBedModal
        open={allocateModalState.open}
        onOpenChange={(open) => setAllocateModalState((prev) => ({ ...prev, open }))}
        rooms={rooms}
        initialRoom={allocateModalState.room}
        initialBed={allocateModalState.bed}
        canApproveReserved={canApproveReserved}
        onOfflineQueued={() => void refreshOfflineState()}
      />

      <TransferBedModal
        open={transferOpen}
        onOpenChange={setTransferOpen}
        rooms={rooms}
        activeAllocations={activeAllocations}
      />

      <VacateAllocationModal
        allocation={vacateTarget}
        onClose={() => setVacateTarget(null)}
      />
    </div>
  );
};
