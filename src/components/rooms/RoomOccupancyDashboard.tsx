import React, { useState } from 'react';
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
import { formatINR } from '../../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import type { RoomOccupancyDashboardData } from './types';

interface Props {
  data?: RoomOccupancyDashboardData;
  isLoading: boolean;
}

type DrillTab = 'BUILDING' | 'FLOOR' | 'ROOM' | 'BEDS';

export const RoomOccupancyDashboard: React.FC<Props> = ({ data, isLoading }) => {
  const [drillTab, setDrillTab] = useState<DrillTab>('BUILDING');

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-7 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const s = data.summary;

  return (
    <div className="space-y-5">
      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Buildings / Floors
            </p>
            <p className="mt-1 text-2xl font-bold text-[#082B59] tabular-nums">
              {s.totalBuildings} / {s.totalFloors}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
              {s.totalRooms} total rooms
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Total Beds
            </p>
            <p className="mt-1 text-2xl font-bold text-[#082B59] tabular-nums">
              {s.totalBeds}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
              {s.activeBeds} active beds
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Occupied Beds
            </p>
            <p className="mt-1 text-2xl font-bold text-[#082B59] tabular-nums">
              {s.occupiedBeds}
            </p>
            <p className="mt-0.5 text-[11px] text-[#16A36A] font-semibold tabular-nums">
              {s.occupancyPercentage}% occupancy
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Available Beds
            </p>
            <p className="mt-1 text-2xl font-bold text-[#16A36A] tabular-nums">
              {s.availableBeds}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
              Ready for allocation
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Reserved / Maint.
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
              {s.reservedBeds} / {s.maintenanceBeds}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
              {s.inactiveBeds} inactive beds
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E6C84]">
              Room Status Split
            </p>
            <p className="mt-1 text-2xl font-bold text-[#082B59] tabular-nums">
              {s.fullRooms} Full
            </p>
            <p className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
              {s.partiallyOccupiedRooms} Partial · {s.vacantRooms} Vacant
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Building Occupancy Chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-[#082B59]">
            Building-wise Bed Capacity &amp; Occupancy
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!data.buildingWise?.length ? (
            <p className="py-10 text-center text-sm text-[#5E6C84]">
              No building occupancy data available yet.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.buildingWise ?? []} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                  <XAxis dataKey="building" tick={{ fill: '#5E6C84', fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#5E6C84', fontSize: 12 }} />
                  <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E5EAF2', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="occupiedBeds" name="Occupied" fill="#082B59" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="availableBeds" name="Available" fill="#16A36A" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="reservedBeds" name="Reserved" fill="#D97706" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="maintenanceBeds" name="Maintenance" fill="#EA580C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Breakdown Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-white border border-[#E5EAF2] p-1.5 w-fit">
          {(
            [
              { id: 'BUILDING', label: `Building-wise (${data.buildingWise?.length ?? 0})` },
              { id: 'FLOOR', label: `Floor-wise (${data.floorWise?.length ?? 0})` },
              { id: 'ROOM', label: `Room-wise (${data.roomWise?.length ?? 0})` },
              {
                id: 'BEDS',
                label: `Available / Occupied / Maint. Lists`,
              },
            ] as Array<{ id: DrillTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDrillTab(t.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                drillTab === t.id
                  ? 'bg-[#082B59] text-white shadow-xs'
                  : 'text-[#5E6C84] hover:text-[#082B59]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {drillTab === 'BUILDING' && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Building</TableHead>
                    <TableHead>Rooms</TableHead>
                    <TableHead>Total Beds</TableHead>
                    <TableHead>Occupied</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead>Reserved</TableHead>
                    <TableHead>Maintenance</TableHead>
                    <TableHead className="text-right">Occupancy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data.buildingWise ?? []).map((b) => (
                    <TableRow key={b.building}>
                      <TableCell className="font-semibold text-[#082B59]">{b.building}</TableCell>
                      <TableCell className="tabular-nums">{b.totalRooms}</TableCell>
                      <TableCell className="tabular-nums">{b.totalBeds}</TableCell>
                      <TableCell className="tabular-nums font-medium">{b.occupiedBeds}</TableCell>
                      <TableCell className="tabular-nums text-[#16A36A] font-semibold">
                        {b.availableBeds}
                      </TableCell>
                      <TableCell className="tabular-nums">{b.reservedBeds}</TableCell>
                      <TableCell className="tabular-nums">{b.maintenanceBeds}</TableCell>
                      <TableCell className="text-right tabular-nums font-bold text-[#082B59]">
                        {b.occupancyPercentage}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {drillTab === 'FLOOR' && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Building</TableHead>
                    <TableHead>Floor</TableHead>
                    <TableHead>Rooms</TableHead>
                    <TableHead>Total Beds</TableHead>
                    <TableHead>Occupied</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead>Maintenance</TableHead>
                    <TableHead className="text-right">Occupancy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data.floorWise ?? []).map((f) => (
                    <TableRow key={`${f.building}-${f.floor}`}>
                      <TableCell className="font-semibold text-[#082B59]">{f.building}</TableCell>
                      <TableCell>{f.floorLocation}</TableCell>
                      <TableCell className="tabular-nums">{f.totalRooms}</TableCell>
                      <TableCell className="tabular-nums">{f.totalBeds}</TableCell>
                      <TableCell className="tabular-nums">{f.occupiedBeds}</TableCell>
                      <TableCell className="tabular-nums text-[#16A36A] font-semibold">
                        {f.availableBeds}
                      </TableCell>
                      <TableCell className="tabular-nums">{f.maintenanceBeds}</TableCell>
                      <TableCell className="text-right tabular-nums font-bold text-[#082B59]">
                        {f.occupancyPercentage}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {drillTab === 'ROOM' && (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Room</TableHead>
                    <TableHead>Building / Floor</TableHead>
                    <TableHead>Sharing</TableHead>
                    <TableHead>Rent / Bed</TableHead>
                    <TableHead>Occupied / Active</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Occupancy</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data.roomWise ?? []).map((r) => (
                    <TableRow key={r._id}>
                      <TableCell className="font-mono font-bold text-[#082B59]">
                        {r.roomNumber}
                        {r.roomName ? ` · ${r.roomName}` : ''}
                      </TableCell>
                      <TableCell className="text-[#5E6C84]">
                        {r.building} · Floor {r.floor}
                      </TableCell>
                      <TableCell className="tabular-nums">{r.sharingType}-Sharing</TableCell>
                      <TableCell className="tabular-nums">{formatINR(r.monthlyRent)}</TableCell>
                      <TableCell className="tabular-nums">
                        {r.occupiedBeds} / {r.totalBeds - r.inactiveBeds}
                      </TableCell>
                      <TableCell className="tabular-nums text-[#16A36A] font-semibold">
                        {r.availableBeds}
                      </TableCell>
                      <TableCell className="text-xs font-semibold">{r.status}</TableCell>
                      <TableCell className="text-right tabular-nums font-bold text-[#082B59]">
                        {r.occupancyPercentage}%
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {drillTab === 'BEDS' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-[#16A36A]">
                  Available Beds ({data.bedLists?.available?.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 overflow-y-auto space-y-2">
                {!data.bedLists?.available?.length ? (
                  <p className="text-xs text-[#5E6C84]">No vacant beds available.</p>
                ) : (
                  (data.bedLists?.available ?? []).map((b) => (
                    <div
                      key={b._id}
                      className="flex items-center justify-between rounded-xl border border-[#E5EAF2] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#082B59]">{b.bedCode}</p>
                        <p className="text-[#5E6C84]">
                          {b.building} · Floor {b.floor} · Room {b.roomNumber}
                        </p>
                      </div>
                      <span className="tabular-nums font-semibold text-[#16A36A]">
                        {formatINR(b.monthlyRent)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-[#082B59]">
                  Occupied Beds ({data.bedLists?.occupied?.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 overflow-y-auto space-y-2">
                {!data.bedLists?.occupied?.length ? (
                  <p className="text-xs text-[#5E6C84]">No occupied beds.</p>
                ) : (
                  (data.bedLists?.occupied ?? []).map((b) => (
                    <div
                      key={b._id}
                      className="flex items-center justify-between rounded-xl border border-[#E5EAF2] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-mono font-bold text-[#082B59]">{b.bedCode}</p>
                        <p className="text-[#5E6C84]">
                          {b.building} · Room {b.roomNumber}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-[#172B4D]">{b.residentName}</p>
                        <p className="font-mono text-[11px] text-[#5E6C84]">{b.residentCode}</p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-amber-700">
                  Maintenance Beds ({data.bedLists?.maintenance?.length ?? 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 overflow-y-auto space-y-2">
                {!data.bedLists?.maintenance?.length ? (
                  <p className="text-xs text-[#5E6C84]">No beds under maintenance.</p>
                ) : (
                  (data.bedLists?.maintenance ?? []).map((b) => (
                    <div
                      key={b._id}
                      className="rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-xs"
                    >
                      <p className="font-mono font-bold text-[#082B59]">
                        {b.bedCode} · Room {b.roomNumber}
                      </p>
                      <p className="text-[#5E6C84]">{b.notes || 'Maintenance inspection'}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};
