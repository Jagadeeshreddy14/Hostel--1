import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatINR } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface RoomsResponse {
  items: Array<{
    _id: string;
    building: string;
    floor: number;
    roomNumber: string;
    sharingType: 1 | 2 | 3 | 4;
    monthlyRent: number;
    status: string;
    occupiedBeds: number;
    vacantBeds: number;
    beds: Array<{
      _id: string;
      bedCode: string;
      status: string;
      currentResidentId?: { fullName: string; residentCode: string } | null;
    }>;
  }>;
  pagination: { page: number; total: number; totalPages: number };
}

export const RoomsBedsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [sharingFilter, setSharingFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const [roomForm, setRoomForm] = useState({
    building: 'Main Block',
    floor: '1',
    roomNumber: '',
    sharingType: '3',
    monthlyRent: '6500',
  });

  const roomsQuery = useQuery({
    queryKey: ['rooms', search, sharingFilter],
    queryFn: () =>
      apiGet<RoomsResponse>(
        `/api/rooms?limit=50&search=${encodeURIComponent(search)}&sharingType=${encodeURIComponent(sharingFilter)}`
      ),
  });

  const createRoomMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/rooms', 'POST', {
        building: roomForm.building,
        floor: Number(roomForm.floor),
        roomNumber: roomForm.roomNumber,
        sharingType: Number(roomForm.sharingType) as 1 | 2 | 3 | 4,
        monthlyRent: Number(roomForm.monthlyRent),
      }),
    onSuccess: () => {
      toast.success('Room and individual beds created.');
      setAddOpen(false);
      setRoomForm({
        building: 'Main Block',
        floor: '1',
        roomNumber: '',
        sharingType: '3',
        monthlyRent: '6500',
      });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Room creation failed.'),
  });

  const updateBedStatus = useMutation({
    mutationFn: ({ bedId, status }: { bedId: string; status: string }) =>
      apiSend(`/api/beds/${bedId}`, 'PATCH', { status }),
    onSuccess: () => {
      toast.success('Bed status updated.');
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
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
              placeholder="Search room or building..."
              className="pl-9"
            />
          </div>
          <SelectField
            value={sharingFilter}
            onChange={(e) => setSharingFilter(e.target.value)}
            className="w-44"
            aria-label="Filter sharing capacity"
          >
            <option value="">All Sharing Types</option>
            <option value="1">1-Sharing</option>
            <option value="2">2-Sharing</option>
            <option value="3">3-Sharing</option>
            <option value="4">4-Sharing</option>
          </SelectField>
        </div>

        <Button variant="emerald" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Room
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Building</TableHead>
                <TableHead>Floor</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Sharing</TableHead>
                <TableHead>Rent / Bed</TableHead>
                <TableHead>Occupancy</TableHead>
                <TableHead>Individual Beds</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roomsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (roomsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                    No rooms configured yet. Click &quot;Add Room&quot; to auto-generate beds for 1-4 sharing rooms.
                  </TableCell>
                </TableRow>
              ) : (
                roomsQuery.data?.items.map((room) => (
                  <TableRow key={room._id} className="align-top">
                    <TableCell className="font-medium text-slate-900">{room.building}</TableCell>
                    <TableCell className="tabular-nums">Floor {room.floor}</TableCell>
                    <TableCell className="font-mono font-semibold text-[#0B1F3A]">
                      {room.roomNumber}
                    </TableCell>
                    <TableCell className="tabular-nums">{room.sharingType}-Sharing</TableCell>
                    <TableCell className="tabular-nums">{formatINR(room.monthlyRent)}</TableCell>
                    <TableCell className="tabular-nums">
                      {room.occupiedBeds} / {room.beds.length} occupied
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        {room.beds.map((b) => (
                          <div
                            key={b._id}
                            className="flex items-center gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]"
                          >
                            <span className="font-mono font-semibold text-[#0B1F3A]">
                              {b.bedCode}
                            </span>
                            <span
                              className={
                                b.status === 'VACANT'
                                  ? 'text-[#059669] font-medium'
                                  : b.status === 'OCCUPIED'
                                  ? 'text-[#0B1F3A] font-medium'
                                  : 'text-amber-700'
                              }
                            >
                              {b.status}
                            </span>
                            {b.status !== 'OCCUPIED' && (
                              <button
                                type="button"
                                className="underline text-slate-500 hover:text-slate-900"
                                onClick={() =>
                                  updateBedStatus.mutate({
                                    bedId: b._id,
                                    status: b.status === 'MAINTENANCE' ? 'VACANT' : 'MAINTENANCE',
                                  })
                                }
                              >
                                {b.status === 'MAINTENANCE' ? 'Set Vacant' : 'Maint.'}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Hostel Room &amp; Beds</DialogTitle>
            <DialogDescription>
              Automatically creates individual bed records (A, B, C, D) matching the sharing capacity.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRoomMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Building</Label>
                <Input
                  required
                  value={roomForm.building}
                  onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Floor</Label>
                <Input
                  type="number"
                  required
                  min={0}
                  value={roomForm.floor}
                  onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Room No.</Label>
                <Input
                  required
                  placeholder="101"
                  value={roomForm.roomNumber}
                  onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Sharing</Label>
                <SelectField
                  value={roomForm.sharingType}
                  onChange={(e) => setRoomForm({ ...roomForm, sharingType: e.target.value })}
                >
                  <option value="1">1-Sharing</option>
                  <option value="2">2-Sharing</option>
                  <option value="3">3-Sharing</option>
                  <option value="4">4-Sharing</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label>Rent / Bed</Label>
                <Input
                  type="number"
                  required
                  min={0}
                  value={roomForm.monthlyRent}
                  onChange={(e) => setRoomForm({ ...roomForm, monthlyRent: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createRoomMutation.isPending}>
                Create Room
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
