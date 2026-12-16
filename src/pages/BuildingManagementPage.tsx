import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Building, ImagePlus, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { readImageAsDataUrl } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';

interface BuildingItem {
  _id: string;
  name: string;
  code: string;
  description: string;
  totalFloors: number;
  photographs: string[];
  status: 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED';
  configuredFloorsCount: number;
  roomCount: number;
  activeAllocationsCount: number;
}

export const BuildingManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('hostel:configure');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<BuildingItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<BuildingItem | null>(null);

  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    totalFloors: '4',
    status: 'ACTIVE' as 'ACTIVE' | 'MAINTENANCE' | 'ARCHIVED',
    photographs: [] as string[],
  });

  const buildingsQuery = useQuery({
    queryKey: ['buildings', search, statusFilter],
    queryFn: () =>
      apiGet<{ items: BuildingItem[] }>(
        `/api/buildings?search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const openAdd = () => {
    setForm({ name: '', code: '', description: '', totalFloors: '4', status: 'ACTIVE', photographs: [] });
    setAddOpen(true);
  };

  const openEdit = (b: BuildingItem) => {
    setForm({
      name: b.name,
      code: b.code,
      description: b.description || '',
      totalFloors: String(b.totalFloors),
      status: b.status,
      photographs: b.photographs || [],
    });
    setEditTarget(b);
  };

  const handlePhotoUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({
        ...prev,
        photographs: [...prev.photographs, dataUrl].slice(0, 6),
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid photo.');
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/buildings', 'POST', {
        name: form.name,
        code: form.code,
        description: form.description,
        totalFloors: Number(form.totalFloors),
        status: form.status,
        photographs: form.photographs,
      }),
    onSuccess: () => {
      toast.success('Building added to hostel.');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['buildings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create building.'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/buildings/${editTarget?._id}`, 'PATCH', {
        name: form.name,
        code: form.code,
        description: form.description,
        totalFloors: Number(form.totalFloors),
        status: form.status,
        photographs: form.photographs,
      }),
    onSuccess: () => {
      toast.success('Building updated.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['buildings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/buildings/${id}`, 'DELETE'),
    onSuccess: () => {
      toast.success('Building archived.');
      setArchiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['buildings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Cannot archive building.'),
  });

  const renderFormFields = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Building Name</Label>
          <Input
            required
            placeholder="Main Block"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Building Code</Label>
          <Input
            required
            placeholder="BLK-A"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Number of Floors</Label>
          <Input
            type="number"
            min={1}
            max={50}
            required
            value={form.totalFloors}
            onChange={(e) => setForm({ ...form, totalFloors: e.target.value })}
          />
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
            <option value="MAINTENANCE">Under Maintenance</option>
            <option value="ARCHIVED">Archived</option>
          </SelectField>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Description</Label>
        <TextareaField
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Notes on wing facilities, lift access, or layout..."
        />
      </div>
      <div className="space-y-2">
        <Label>Building Photographs ({form.photographs.length}/6)</Label>
        <div className="flex flex-wrap items-center gap-3">
          {form.photographs.map((src, i) => (
            <div key={i} className="relative h-14 w-20 overflow-hidden rounded border border-slate-200">
              <img src={src} alt={`Building ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    photographs: prev.photographs.filter((_, idx) => idx !== i),
                  }))
                }
                className="absolute right-0.5 top-0.5 rounded bg-slate-900/75 px-1 text-[10px] text-white"
              >
                ×
              </button>
            </div>
          ))}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
            <span>Add Photo</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search building name or code..."
                className="pl-9"
              />
            </div>
            <SelectField
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
              aria-label="Filter building status"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="ARCHIVED">Archived</option>
            </SelectField>
          </div>

          {canConfigure && (
            <Button variant="emerald" onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add Building
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Building</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Planned / Configured Floors</TableHead>
                <TableHead>Rooms / Active Beds</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {buildingsQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (buildingsQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-[#5E6C84]">
                    No buildings configured yet. Add your hostel blocks (e.g. Main Block, Annexe).
                  </TableCell>
                </TableRow>
              ) : (
                buildingsQuery.data?.items.map((b) => (
                  <TableRow key={b._id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]">
                          {b.photographs?.[0] ? (
                            <img src={b.photographs[0]} alt={b.name} className="h-full w-full object-cover" />
                          ) : (
                            <Building className="h-4 w-4 text-[#1769D2]" />
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-[#082B59]">{b.name}</div>
                          {b.description && (
                            <div className="text-xs text-[#5E6C84] truncate max-w-xs">{b.description}</div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-[#082B59]">{b.code}</TableCell>
                    <TableCell className="tabular-nums">
                      {b.configuredFloorsCount} / {b.totalFloors} floors
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {b.roomCount} rooms · {b.activeAllocationsCount} occupied
                    </TableCell>
                    <TableCell
                      className={
                        b.status === 'ACTIVE'
                          ? 'font-semibold text-[#16A36A]'
                          : b.status === 'MAINTENANCE'
                          ? 'font-semibold text-amber-700'
                          : 'text-[#5E6C84]'
                      }
                    >
                      {b.status}
                    </TableCell>
                    <TableCell className="text-right space-x-2 whitespace-nowrap">
                      {canConfigure && (
                        <>
                          <Button variant="outline" size="sm" onClick={() => openEdit(b)}>
                            Edit
                          </Button>
                          {b.status !== 'ARCHIVED' && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setArchiveTarget(b)}
                            >
                              <Archive className="h-3.5 w-3.5" />
                              Archive
                            </Button>
                          )}
                        </>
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
            <DialogTitle>Add Hostel Building</DialogTitle>
            <DialogDescription>Configure a building wing or block under this hostel.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderFormFields()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Save Building
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Building · {editTarget?.code}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderFormFields()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                Update Building
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!archiveTarget} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive Building</DialogTitle>
            <DialogDescription>
              Archive {archiveTarget?.name} ({archiveTarget?.code}). Buildings with active resident allocations are protected and cannot be archived until residents vacate or transfer.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setArchiveTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={archiveMutation.isPending}
              onClick={() => archiveTarget && archiveMutation.mutate(archiveTarget._id)}
            >
              Confirm Archive
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
