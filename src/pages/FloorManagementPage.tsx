import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface BuildingOption {
  _id: string;
  name: string;
  code: string;
  status: string;
}

interface FloorItem {
  _id: string;
  floorNumber: number;
  floorName: string;
  description: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
  buildingId?: { _id: string; name: string; code: string };
  roomCount: number;
  occupancySummary: { totalBeds: number; occupiedBeds: number; vacantBeds: number };
}

function defaultFloorLabel(num: number): string {
  if (num < 0) return `Basement B${Math.abs(num)}`;
  if (num === 0) return 'Ground Floor';
  return `Floor ${num}`;
}

export const FloorManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('hostel:configure');

  const [buildingFilter, setBuildingFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FloorItem | null>(null);

  const [form, setForm] = useState({
    buildingId: '',
    floorNumber: '0',
    floorName: 'Ground Floor',
    description: '',
    status: 'ACTIVE' as 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED',
  });

  const buildingsQuery = useQuery({
    queryKey: ['buildings-list'],
    queryFn: () => apiGet<{ items: BuildingOption[] }>('/api/buildings'),
  });

  const floorsQuery = useQuery({
    queryKey: ['floors', buildingFilter, statusFilter],
    queryFn: () =>
      apiGet<{ items: FloorItem[] }>(
        `/api/floors?buildingId=${encodeURIComponent(buildingFilter)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const activeBuildings = (buildingsQuery.data?.items ?? []).filter((b) => b.status !== 'ARCHIVED');

  const openAdd = () => {
    setForm({
      buildingId: buildingFilter || activeBuildings[0]?._id || '',
      floorNumber: '0',
      floorName: 'Ground Floor',
      description: '',
      status: 'ACTIVE',
    });
    setAddOpen(true);
  };

  const openEdit = (f: FloorItem) => {
    setForm({
      buildingId: f.buildingId?._id || '',
      floorNumber: String(f.floorNumber),
      floorName: f.floorName,
      description: f.description || '',
      status: f.status,
    });
    setEditTarget(f);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/floors', 'POST', {
        buildingId: form.buildingId,
        floorNumber: Number(form.floorNumber),
        floorName: form.floorName,
        description: form.description,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success('Floor added to building.');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['floors'] });
      void queryClient.invalidateQueries({ queryKey: ['buildings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Floor creation failed.'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/floors/${editTarget?._id}`, 'PATCH', {
        floorNumber: Number(form.floorNumber),
        floorName: form.floorName,
        description: form.description,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success('Floor updated.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['floors'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <SelectField
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              className="w-56"
              aria-label="Filter by building"
            >
              <option value="">All Buildings</option>
              {(buildingsQuery.data?.items ?? []).map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </SelectField>
            <SelectField
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-40"
              aria-label="Filter floor status"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="ARCHIVED">Archived</option>
            </SelectField>
          </div>

          {canConfigure && (
            <Button variant="emerald" onClick={openAdd} disabled={activeBuildings.length === 0}>
              <Plus className="h-4 w-4" />
              Add Floor
            </Button>
          )}
        </CardContent>
      </Card>

      {activeBuildings.length === 0 && !buildingsQuery.isLoading && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Create a Building first under Building Management before configuring floors.
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Building</TableHead>
                <TableHead>Floor Number</TableHead>
                <TableHead>Floor Name</TableHead>
                <TableHead>Rooms</TableHead>
                <TableHead>Occupancy Summary</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {floorsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (floorsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-[#5E6C84]">
                    No floors configured yet. Supports Basement (-1, -2), Ground (0), and numbered floors.
                  </TableCell>
                </TableRow>
              ) : (
                floorsQuery.data?.items.map((f) => (
                  <TableRow key={f._id}>
                    <TableCell className="font-semibold text-[#082B59]">
                      {f.buildingId?.name || 'Building'}{' '}
                      <span className="font-mono text-xs text-[#5E6C84]">
                        ({f.buildingId?.code})
                      </span>
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {f.floorNumber < 0 ? `B${Math.abs(f.floorNumber)}` : f.floorNumber === 0 ? 'G (0)' : f.floorNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 font-semibold text-[#082B59]">
                        <Layers className="h-3.5 w-3.5 text-[#1769D2]" />
                        <span>{f.floorName}</span>
                      </div>
                      {f.description && <div className="text-xs text-[#5E6C84]">{f.description}</div>}
                    </TableCell>
                    <TableCell className="tabular-nums">{f.roomCount} rooms</TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {f.occupancySummary.occupiedBeds} occupied / {f.occupancySummary.totalBeds} beds (
                      {f.occupancySummary.vacantBeds} vacant)
                    </TableCell>
                    <TableCell
                      className={
                        f.status === 'ACTIVE'
                          ? 'font-semibold text-[#16A36A]'
                          : f.status === 'MAINTENANCE'
                          ? 'font-semibold text-amber-700'
                          : 'text-[#5E6C84]'
                      }
                    >
                      {f.status}
                    </TableCell>
                    <TableCell className="text-right">
                      {canConfigure && (
                        <Button variant="outline" size="sm" onClick={() => openEdit(f)}>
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

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Building Floor</DialogTitle>
            <DialogDescription>
              Use -1 / -2 for Basement, 0 for Ground Floor, or 1+ for upper floors.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Building</Label>
              <SelectField
                required
                value={form.buildingId}
                onChange={(e) => setForm({ ...form, buildingId: e.target.value })}
              >
                {activeBuildings.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Floor Number (-5 to 50)</Label>
                <Input
                  type="number"
                  min={-5}
                  max={50}
                  required
                  value={form.floorNumber}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setForm({
                      ...form,
                      floorNumber: e.target.value,
                      floorName: Number.isNaN(num) ? form.floorName : defaultFloorLabel(num),
                    });
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Floor Name</Label>
                <Input
                  required
                  value={form.floorName}
                  onChange={(e) => setForm({ ...form, floorName: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <SelectField
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED' })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="ARCHIVED">Archived</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <TextareaField
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Save Floor
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Floor · {editTarget?.floorName}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Floor Number</Label>
                <Input
                  type="number"
                  min={-5}
                  max={50}
                  required
                  value={form.floorNumber}
                  onChange={(e) => setForm({ ...form, floorNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Floor Name</Label>
                <Input
                  required
                  value={form.floorName}
                  onChange={(e) => setForm({ ...form, floorName: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <SelectField
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED' })
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="ARCHIVED">Archived</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <TextareaField
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                Update Floor
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
