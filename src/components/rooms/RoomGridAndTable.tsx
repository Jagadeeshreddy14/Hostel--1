import React, { useMemo } from 'react';
import { BedDouble, Building2, Eye, Layers, Pencil, Plus, Wrench } from 'lucide-react';
import type { OutboxMutation } from '../../lib/offlineDb';
import { formatINR } from '../../lib/utils';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { BedItem, RoomItem } from './types';
import { isAvailableBedStatus, normalizeBedStatusLabel } from './types';

interface RoomGridProps {
  rooms: RoomItem[];
  isLoading: boolean;
  provisionalOutbox: OutboxMutation[];
  canWriteRooms: boolean;
  canAllocate: boolean;
  canManageBedStatus: boolean;
  onViewRoom: (room: RoomItem) => void;
  onEditRoom: (room: RoomItem) => void;
  onManageBed: (room: RoomItem, bed?: BedItem) => void;
  onAllocateBed: (room: RoomItem, bed: BedItem) => void;
}

export const RoomVisualGrid: React.FC<RoomGridProps> = ({
  rooms,
  isLoading,
  provisionalOutbox,
  canWriteRooms,
  canAllocate,
  canManageBedStatus,
  onViewRoom,
  onEditRoom,
  onManageBed,
  onAllocateBed,
}) => {
  const provisionalByBedId = useMemo(() => {
    const map = new Map<string, OutboxMutation>();
    for (const item of provisionalOutbox) {
      if (item.entityType === 'BED_ALLOCATION' && typeof item.payload?.bedId === 'string') {
        map.set(item.payload.bedId, item);
      }
    }
    return map;
  }, [provisionalOutbox]);

  const hierarchy = useMemo(() => {
    const byBuilding = new Map<string, Map<number, RoomItem[]>>();
    for (const room of rooms) {
      const bName = room.building || 'Main Block';
      if (!byBuilding.has(bName)) byBuilding.set(bName, new Map());
      const floorMap = byBuilding.get(bName)!;
      const floorNum = room.floor ?? 0;
      if (!floorMap.has(floorNum)) floorMap.set(floorNum, []);
      floorMap.get(floorNum)!.push(room);
    }
    return Array.from(byBuilding.entries()).map(([building, floorMap]) => ({
      building,
      floors: Array.from(floorMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([floor, list]) => ({
          floor,
          rooms: list,
        })),
    }));
  }, [rooms]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Card key={idx}>
            <CardContent className="p-5">
              <Skeleton className="h-36 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-[#5E6C84]">
          No rooms match the current filters. Add a room to inspect its floor grid and beds.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Legend */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-5 px-5 py-3 text-xs">
          <span className="font-bold text-[#082B59]">Bed Status Legend:</span>
          <span className="flex items-center gap-2 text-[#172B4D]">
            <span className="h-3 w-3 rounded-sm bg-[#16A36A]" /> Available
          </span>
          <span className="flex items-center gap-2 text-[#172B4D]">
            <span className="h-3 w-3 rounded-sm bg-[#082B59]" /> Occupied
          </span>
          <span className="flex items-center gap-2 text-[#172B4D]">
            <span className="h-3 w-3 rounded-sm bg-[#D97706]" /> Reserved
          </span>
          <span className="flex items-center gap-2 text-[#172B4D]">
            <span className="h-3 w-3 rounded-sm bg-[#EA580C]" /> Maintenance
          </span>
          <span className="flex items-center gap-2 text-[#172B4D]">
            <span className="h-3 w-3 rounded-sm bg-slate-400" /> Inactive
          </span>
        </CardContent>
      </Card>

      {hierarchy.map((bGroup) => (
        <div key={bGroup.building} className="space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#E5EAF2] pb-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#082B59]/8 text-[#082B59]">
              <Building2 className="h-4 w-4 text-[#1769D2]" />
            </div>
            <h2 className="text-base font-bold text-[#082B59]">{bGroup.building}</h2>
          </div>

          {bGroup.floors.map((fGroup) => (
            <div key={`${bGroup.building}-${fGroup.floor}`} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5E6C84]">
                <Layers className="h-3.5 w-3.5 text-[#1769D2]" />
                <span>
                  {fGroup.floor === 0
                    ? 'Ground Floor'
                    : fGroup.floor < 0
                    ? `Basement ${Math.abs(fGroup.floor)}`
                    : `Floor ${fGroup.floor}`}
                </span>
                <span className="font-medium text-[#8993A4]">· {fGroup.rooms.length} rooms</span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {fGroup.rooms.map((room) => {
                  const totalCount = room.beds.length || room.capacity || 1;
                  const fillPct = Math.min(100, Math.round((room.occupiedBeds / totalCount) * 100));

                  return (
                    <Card
                      key={room._id}
                      className="transition-all duration-150 hover:border-[#1769D2]/45 hover:shadow-md"
                    >
                      <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
                        <div>
                          <CardTitle className="text-sm font-bold text-[#082B59] flex items-center gap-2">
                            <span className="font-mono">Room {room.roomNumber}</span>
                            {room.roomName && (
                              <span className="text-xs font-medium text-[#5E6C84]">
                                · {room.roomName}
                              </span>
                            )}
                          </CardTitle>
                          <p className="mt-0.5 text-xs text-[#5E6C84] tabular-nums">
                            {room.sharingType}-Sharing · {formatINR(room.monthlyRent)}/bed ·{' '}
                            <span
                              className={`font-semibold ${
                                room.status === 'MAINTENANCE'
                                  ? 'text-orange-700'
                                  : room.availableBeds > 0
                                  ? 'text-[#16A36A]'
                                  : 'text-[#082B59]'
                              }`}
                            >
                              {room.status}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-lg"
                            title="Inspect Room & Maintenance"
                            onClick={() => onViewRoom(room)}
                          >
                            <Eye className="h-4 w-4 text-[#1769D2]" />
                          </Button>
                          {canWriteRooms && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 rounded-lg"
                              title="Edit Room"
                              onClick={() => onEditRoom(room)}
                            >
                              <Pencil className="h-4 w-4 text-[#5E6C84]" />
                            </Button>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-[#5E6C84] tabular-nums">
                            <span>
                              {room.occupiedBeds} / {room.beds.length} occupied
                            </span>
                            <span className="font-semibold text-[#16A36A]">
                              {room.availableBeds} available
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF2]">
                            <div
                              className={`h-full rounded-full transition-all ${
                                fillPct >= 100 ? 'bg-[#082B59]' : 'bg-[#16A36A]'
                              }`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {room.beds.map((bed) => {
                            const avail = isAvailableBedStatus(bed.status);
                            const prov = provisionalByBedId.get(bed._id);
                            const tileStyle = prov
                              ? 'border-amber-300 bg-amber-50'
                              : avail
                              ? 'border-[#16A36A]/40 bg-[#16A36A]/[0.06] hover:border-[#16A36A]'
                              : bed.status === 'OCCUPIED'
                              ? 'border-[#082B59]/25 bg-[#082B59]/[0.04] hover:border-[#1769D2]'
                              : bed.status === 'RESERVED'
                              ? 'border-amber-300 bg-amber-50/60'
                              : bed.status === 'MAINTENANCE'
                              ? 'border-orange-300 bg-orange-50/70'
                              : 'border-[#E5EAF2] bg-[#F5F7FB]';

                            return (
                              <button
                                key={bed._id}
                                type="button"
                                onClick={() => {
                                  if (avail && canAllocate) {
                                    onAllocateBed(room, bed);
                                  } else if (canWriteRooms || canManageBedStatus) {
                                    onManageBed(room, bed);
                                  } else {
                                    onViewRoom(room);
                                  }
                                }}
                                className={`flex flex-col items-start rounded-xl border p-2.5 text-left text-xs transition-all cursor-pointer ${tileStyle}`}
                              >
                                <div className="flex w-full items-center justify-between gap-1">
                                  <span className="font-mono font-bold text-[#082B59] flex items-center gap-1">
                                    <BedDouble className="h-3.5 w-3.5" />
                                    {bed.bedCode}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold uppercase ${
                                      avail
                                        ? 'text-[#16A36A]'
                                        : bed.status === 'OCCUPIED'
                                        ? 'text-[#082B59]'
                                        : bed.status === 'RESERVED'
                                        ? 'text-amber-700'
                                        : bed.status === 'MAINTENANCE'
                                        ? 'text-orange-700'
                                        : 'text-[#5E6C84]'
                                    }`}
                                  >
                                    {normalizeBedStatusLabel(bed.status)}
                                  </span>
                                </div>
                                <p className="mt-1 w-full truncate text-[11px] font-medium text-[#5E6C84]">
                                  {prov
                                    ? `Provisional: ${String(prov.payload?.residentName || 'Pending')}`
                                    : bed.currentResidentId
                                    ? bed.currentResidentId.fullName
                                    : avail
                                    ? canAllocate
                                      ? 'Click to allocate'
                                      : 'Available'
                                    : bed.notes || 'Unavailable'}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        {canWriteRooms && room.beds.length < room.capacity && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full"
                            onClick={() => onManageBed(room)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Bed ({room.beds.length}/{room.capacity})
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

interface RoomTableProps {
  rooms: RoomItem[];
  isLoading: boolean;
  canWriteRooms: boolean;
  canAllocate: boolean;
  canManageBedStatus: boolean;
  onViewRoom: (room: RoomItem) => void;
  onEditRoom: (room: RoomItem) => void;
  onManageBed: (room: RoomItem, bed?: BedItem) => void;
  onAllocateBed: (room: RoomItem, bed: BedItem) => void;
}

export const RoomTableView: React.FC<RoomTableProps> = ({
  rooms,
  isLoading,
  canWriteRooms,
  canAllocate,
  canManageBedStatus,
  onViewRoom,
  onEditRoom,
  onManageBed,
  onAllocateBed,
}) => {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Building &amp; Floor</TableHead>
              <TableHead>Room</TableHead>
              <TableHead>Sharing / Amenities</TableHead>
              <TableHead>Rent / Bed</TableHead>
              <TableHead>Occupancy</TableHead>
              <TableHead>Individual Beds</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7}>
                  <Skeleton className="h-6 w-full" />
                </TableCell>
              </TableRow>
            ) : rooms.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-[#5E6C84]">
                  No rooms configured matching these filters.
                </TableCell>
              </TableRow>
            ) : (
              rooms.map((room) => (
                <TableRow key={room._id} className="align-top">
                  <TableCell>
                    <p className="font-semibold text-[#082B59]">{room.building}</p>
                    <p className="text-xs text-[#5E6C84] tabular-nums">Floor {room.floor}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-mono font-bold text-[#082B59]">{room.roomNumber}</p>
                    {room.roomName && <p className="text-xs text-[#5E6C84]">{room.roomName}</p>}
                  </TableCell>
                  <TableCell>
                    <p className="tabular-nums font-medium">{room.sharingType}-Sharing</p>
                    <p className="text-[11px] text-[#5E6C84]">
                      {[room.attachedBathroom ? 'Bath' : null, room.ac ? 'AC' : 'Non-AC']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </TableCell>
                  <TableCell className="tabular-nums font-semibold text-[#082B59]">
                    {formatINR(room.monthlyRent)}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <p className="font-bold text-[#082B59]">
                      {room.occupiedBeds} / {room.beds.length}
                    </p>
                    <p className="text-[11px] text-[#5E6C84]">{room.status}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {room.beds.map((b) => {
                        const avail = isAvailableBedStatus(b.status);
                        return (
                          <button
                            key={b._id}
                            type="button"
                            onClick={() => {
                              if (avail && canAllocate) onAllocateBed(room, b);
                              else if (canWriteRooms || canManageBedStatus) onManageBed(room, b);
                              else onViewRoom(room);
                            }}
                            className="flex items-center gap-1.5 rounded-lg border border-[#E5EAF2] bg-[#F5F7FB] px-2.5 py-1 text-[11px] hover:border-[#1769D2] cursor-pointer"
                          >
                            <span className="font-mono font-bold text-[#082B59]">
                              {b.bedCode}
                            </span>
                            <span
                              className={
                                avail
                                  ? 'text-[#16A36A] font-semibold'
                                  : b.status === 'OCCUPIED'
                                  ? 'text-[#082B59] font-semibold'
                                  : 'text-amber-700 font-semibold'
                              }
                            >
                              {normalizeBedStatusLabel(b.status)}
                            </span>
                            {b.status === 'MAINTENANCE' && <Wrench className="h-3 w-3 text-orange-600" />}
                          </button>
                        );
                      })}
                    </div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap space-x-1.5">
                    <Button size="sm" variant="outline" onClick={() => onViewRoom(room)}>
                      Details
                    </Button>
                    {canWriteRooms && (
                      <Button size="sm" variant="outline" onClick={() => onEditRoom(room)}>
                        Edit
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
  );
};
