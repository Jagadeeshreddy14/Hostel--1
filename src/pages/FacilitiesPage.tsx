import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ImagePlus, Plus, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { readImageAsDataUrl } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton } from '../components/ui/table';

interface FacilityItem {
  _id: string;
  name: string;
  category: 'UTILITY' | 'SECURITY' | 'AMENITY' | 'RECREATION' | 'HOUSEKEEPING' | 'CUSTOM';
  description: string;
  icon: string;
  image: string;
  isCustom: boolean;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'UNAVAILABLE';
}

export const FacilitiesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('hostel:configure');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FacilityItem | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: 'CUSTOM' as FacilityItem['category'],
    description: '',
    image: '',
    status: 'AVAILABLE' as FacilityItem['status'],
    isCustom: true,
  });

  const facilitiesQuery = useQuery({
    queryKey: ['facilities', search, statusFilter],
    queryFn: () =>
      apiGet<{ items: FacilityItem[] }>(
        `/api/facilities?search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const seedMutation = useMutation({
    mutationFn: () => apiSend<{ inserted: number }>('/api/facilities/seed-defaults', 'POST'),
    onSuccess: (res) => {
      toast.success(
        res.inserted > 0
          ? `Added ${res.inserted} standard hostel facilities.`
          : 'All 12 standard hostel facilities are already present.'
      );
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Seed failed.'),
  });

  const createMutation = useMutation({
    mutationFn: () => apiSend('/api/facilities', 'POST', form),
    onSuccess: () => {
      toast.success('Facility added.');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create facility.'),
  });

  const updateMutation = useMutation({
    mutationFn: () => apiSend(`/api/facilities/${editTarget?._id}`, 'PATCH', form),
    onSuccess: () => {
      toast.success('Facility updated.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const handleImagePick = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({ ...prev, image: dataUrl }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid image.');
    }
  };

  const renderForm = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Facility Name</Label>
          <Input
            required
            placeholder="e.g. Biometric Gate, EV Charging"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <SelectField
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as FacilityItem['category'] })}
          >
            <option value="UTILITY">Utility</option>
            <option value="SECURITY">Security</option>
            <option value="AMENITY">Amenity</option>
            <option value="RECREATION">Recreation</option>
            <option value="HOUSEKEEPING">Housekeeping</option>
            <option value="CUSTOM">Custom</option>
          </SelectField>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Availability Status</Label>
        <SelectField
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value as FacilityItem['status'] })}
        >
          <option value="AVAILABLE">Available</option>
          <option value="MAINTENANCE">Under Maintenance</option>
          <option value="UNAVAILABLE">Unavailable</option>
        </SelectField>
      </div>
      <div className="space-y-1.5">
        <Label>Description</Label>
        <TextareaField
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Describe timings, coverage, or usage terms..."
        />
      </div>
      <div className="space-y-2">
        <Label>Facility Photograph</Label>
        <div className="flex items-center gap-4">
          {form.image && (
            <img
              src={form.image}
              alt="Facility preview"
              className="h-14 w-20 rounded border border-slate-200 object-cover"
            />
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
            <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
            <span>Upload Image</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleImagePick(e.target.files?.[0])}
            />
          </label>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search facilities..."
                className="pl-9"
              />
            </div>
            <SelectField
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-44"
            >
              <option value="">All Statuses</option>
              <option value="AVAILABLE">Available</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </SelectField>
          </div>

          {canConfigure && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                onClick={() => seedMutation.mutate()}
                disabled={seedMutation.isPending}
                className="whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4 text-[#16A36A]" />
                Load 12 Standard Facilities
              </Button>
              <Button
                variant="emerald"
                onClick={() => {
                  setForm({
                    name: '',
                    category: 'CUSTOM',
                    description: '',
                    image: '',
                    status: 'AVAILABLE',
                    isCustom: true,
                  });
                  setAddOpen(true);
                }}
                className="whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add Custom Facility
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {facilitiesQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (facilitiesQuery.data?.items.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            {canConfigure
              ? 'No hostel facilities added yet. Click "Load 12 Standard Facilities" (Wi-Fi, CCTV, Drinking water, Hot water, etc.) or add a custom facility.'
              : 'No hostel facilities have been listed yet.'}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facilitiesQuery.data?.items.map((f) => (
            <Card key={f._id} className="overflow-hidden">
              {f.image && (
                <div className="h-36 w-full border-b border-[#E5EAF2] bg-slate-100">
                  <img src={f.image} alt={f.name} className="h-full w-full object-cover" />
                </div>
              )}
              <CardContent className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A36A]" />
                    <div>
                      <div className="font-semibold text-[#082B59]">{f.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {f.category} {f.isCustom ? '· CUSTOM' : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      f.status === 'AVAILABLE'
                        ? 'text-[#16A36A]'
                        : f.status === 'MAINTENANCE'
                        ? 'text-amber-700'
                        : 'text-red-600'
                    }`}
                  >
                    {f.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {f.description || 'Standard hostel resident amenity.'}
                </p>
                {canConfigure && (
                  <div className="pt-1 flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setForm({
                          name: f.name,
                          category: f.category,
                          description: f.description || '',
                          image: f.image || '',
                          status: f.status,
                          isCustom: f.isCustom,
                        });
                        setEditTarget(f);
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Hostel Facility</DialogTitle>
            <DialogDescription>
              Add a standard or custom facility with description and optional image.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderForm()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                Save Facility
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Facility · {editTarget?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderForm()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                Update Facility
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
