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
            <CardContent className="p-4">
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-slate-500">
          No rooms match the current filters. Add a room to inspect its floor grid and beds.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs">
        <span className="font-semibold text-[#0B1F3A]">Bed Legend:</span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-[#059669]" /> Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-[#0B1F3A]" /> Occupied
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-[#D97706]" /> Reserved
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-[#EA580C]" /> Maintenance
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-400" /> Inactive
        </span>
      </div>

      {hierarchy.map((bGroup) => (
        <div key={bGroup.building} className="space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <Building2 className="h-4 w-4 text-[#059669]" />
            <h2 className="text-base font-semibold text-[#0B1F3A]">{bGroup.building}</h2>
          </div>

          {bGroup.floors.map((fGroup) => (
            <div key={`${bGroup.building}-${fGroup.floor}`} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Layers className="h-3.5 w-3.5 text-[#0B1F3A]" />
                <span>
                  {fGroup.floor === 0
                    ? 'Ground Floor'
                    : fGroup.floor < 0
                    ? `Basement ${Math.abs(fGroup.floor)}`
                    : `Floor ${fGroup.floor}`}
                </span>
                <span className="text-slate-400">· {fGroup.rooms.length} rooms</span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {fGroup.rooms.map((room) => (
                  <Card key={room._id} className="border-slate-200">
                    <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
                      <div>
                        <CardTitle className="text-sm font-semibold text-[#0B1F3A] flex items-center gap-2">
                          <span className="font-mono">Room {room.roomNumber}</span>
                          {room.roomName && (
                            <span className="text-xs font-normal text-slate-500">
                              · {room.roomName}
                            </span>
                          )}
                        </CardTitle>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {room.sharingType}-Sharing · {formatINR(room.monthlyRent)}/bed ·{' '}
                          <span className="font-medium text-slate-700">{room.status}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Inspect Room"
                          onClick={() => onViewRoom(room)}
                        >
                          <Eye className="h-4 w-4 text-[#0B1F3A]" />
                        </Button>
                        {canWriteRooms && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Edit Room"
                            onClick={() => onEditRoom(room)}
                          >
                            <Pencil className="h-4 w-4 text-slate-600" />
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                        <span>
                          {room.occupiedBeds} / {room.beds.length} occupied
                        </span>
                        <span className="text-[#059669] font-medium">
                          {room.availableBeds} available
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {room.beds.map((bed) => {
                          const avail = isAvailableBedStatus(bed.status);
                          const prov = provisionalByBedId.get(bed._id);
                          const tileBorder = prov
                            ? 'border-amber-400 bg-amber-50'
                            : avail
                            ? 'border-emerald-300 bg-emerald-50/50 hover:border-[#059669]'
                            : bed.status === 'OCCUPIED'
                            ? 'border-[#0B1F3A]/40 bg-[#0B1F3A]/5'
                            : bed.status === 'RESERVED'
                            ? 'border-amber-300 bg-amber-50/40'
                            : bed.status === 'MAINTENANCE'
                            ? 'border-orange-300 bg-orange-50/50'
                            : 'border-slate-200 bg-slate-100';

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
                              className={`flex flex-col items-start rounded border p-2 text-left text-xs transition-colors ${tileBorder}`}
                            >
                              <div className="flex w-full items-center justify-between">
                                <span className="font-mono font-semibold text-[#0B1F3A] flex items-center gap-1">
                                  <BedDouble className="h-3.5 w-3.5" />
                                  {bed.bedCode}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold uppercase ${
                                    avail
                                      ? 'text-[#059669]'
                                      : bed.status === 'OCCUPIED'
                                      ? 'text-[#0B1F3A]'
                                      : bed.status === 'RESERVED'
                                      ? 'text-amber-700'
                                      : bed.status === 'MAINTENANCE'
                                      ? 'text-orange-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {normalizeBedStatusLabel(bed.status)}
                                </span>
                              </div>
                              <p className="mt-1 w-full truncate text-[11px] text-slate-600">
                                {prov
                                  ? `Provisional: ${String(prov.payload?.residentName || 'Pending Sync')}`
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
                ))}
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
              <TableHead>Type / Sharing</TableHead>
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
                <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                  No rooms configured matching these filters.
                </TableCell>
              </TableRow>
            ) : (
              rooms.map((room) => (
                <TableRow key={room._id} className="align-top">
                  <TableCell>
                    <p className="font-medium text-slate-900">{room.building}</p>
                    <p className="text-xs text-slate-500 tabular-nums">Floor {room.floor}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-mono font-semibold text-[#0B1F3A]">{room.roomNumber}</p>
                    {room.roomName && <p className="text-xs text-slate-500">{room.roomName}</p>}
                  </TableCell>
                  <TableCell>
                    <p className="tabular-nums">{room.sharingType}-Sharing</p>
                    <p className="text-[11px] text-slate-500">
                      {[room.attachedBathroom ? 'Bath' : null, room.ac ? 'AC' : 'Non-AC']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </TableCell>
                  <TableCell className="tabular-nums">{formatINR(room.monthlyRent)}</TableCell>
                  <TableCell className="tabular-nums">
                    <p className="font-medium text-[#0B1F3A]">
                      {room.occupiedBeds} / {room.beds.length}
                    </p>
                    <p className="text-[11px] text-slate-500">{room.status}</p>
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
                            className="flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] hover:border-[#0B1F3A]"
                          >
                            <span className="font-mono font-semibold text-[#0B1F3A]">
                              {b.bedCode}
                            </span>
                            <span
                              className={
                                avail
                                  ? 'text-[#059669] font-medium'
                                  : b.status === 'OCCUPIED'
                                  ? 'text-[#0B1F3A] font-medium'
                                  : 'text-amber-700 font-medium'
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
