import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, ImagePlus, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { readImageAsDataUrl } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton } from '../components/ui/table';

interface HostelRecord {
  _id: string;
  code: string;
  name: string;
  type: 'BOYS' | 'GIRLS' | 'CO_LIVING';
  location: string;
  capacity: number;
  logo?: string;
  coverImage?: string;
  ownerName?: string;
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  contactDetails?: {
    contactNumber?: string;
    alternateContactNumber?: string;
    email?: string;
  };
  address?: {
    fullAddress?: string;
    area?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    googleMapsLocation?: string;
    website?: string;
  };
  businessDetails?: {
    registeredBusinessName?: string;
    gstin?: string;
    businessRegistrationNumber?: string;
  };
}

export const HostelProfilePage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const canEdit = hasPermission('hostel:configure');
  const canCreateHostel =
    canEdit && (user?.role === 'SUPER_ADMIN' || user?.role === 'HOSTEL_OWNER');

  const [selectedHostelId, setSelectedHostelId] = useState(user?.hostelId || '');
  const [addOpen, setAddOpen] = useState(false);

  const hostelsQuery = useQuery({
    queryKey: ['hostels'],
    queryFn: () => apiGet<{ items: HostelRecord[] }>('/api/hostels'),
  });

  const activeHostel =
    hostelsQuery.data?.items.find((h) => h._id === selectedHostelId) ||
    hostelsQuery.data?.items[0] ||
    null;

  const [form, setForm] = useState({
    name: '',
    type: 'BOYS' as 'BOYS' | 'GIRLS' | 'CO_LIVING',
    capacity: '150',
    logo: '',
    coverImage: '',
    ownerName: '',
    registeredBusinessName: '',
    contactNumber: '',
    alternateContactNumber: '',
    email: '',
    fullAddress: '',
    area: 'Dilsukhnagar',
    city: 'Hyderabad',
    state: 'Telangana',
    pinCode: '500060',
    googleMapsLocation: '',
    website: '',
    gstin: '',
    businessRegistrationNumber: '',
  });

  const [newHostelForm, setNewHostelForm] = useState({
    name: '',
    code: '',
    type: 'BOYS' as 'BOYS' | 'GIRLS' | 'CO_LIVING',
    location: '',
    capacity: '150',
    ownerName: '',
  });

  useEffect(() => {
    if (!activeHostel) return;
    setSelectedHostelId(activeHostel._id);
    setForm({
      name: activeHostel.name || '',
      type: activeHostel.type || 'BOYS',
      capacity: String(activeHostel.capacity || 150),
      logo: activeHostel.logo || '',
      coverImage: activeHostel.coverImage || '',
      ownerName: activeHostel.ownerName || '',
      registeredBusinessName: activeHostel.businessDetails?.registeredBusinessName || '',
      contactNumber: activeHostel.contactDetails?.contactNumber || '',
      alternateContactNumber: activeHostel.contactDetails?.alternateContactNumber || '',
      email: activeHostel.contactDetails?.email || '',
      fullAddress: activeHostel.address?.fullAddress || '',
      area: activeHostel.address?.area || 'Dilsukhnagar',
      city: activeHostel.address?.city || 'Hyderabad',
      state: activeHostel.address?.state || 'Telangana',
      pinCode: activeHostel.address?.pinCode || '500060',
      googleMapsLocation: activeHostel.address?.googleMapsLocation || '',
      website: activeHostel.address?.website || '',
      gstin: activeHostel.businessDetails?.gstin || '',
      businessRegistrationNumber: activeHostel.businessDetails?.businessRegistrationNumber || '',
    });
  }, [activeHostel?._id, activeHostel?.name]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/hostels/${activeHostel?._id}`, 'PATCH', {
        name: form.name,
        type: form.type,
        capacity: Number(form.capacity) || 150,
        logo: form.logo,
        coverImage: form.coverImage,
        ownerName: form.ownerName,
        location: [form.area, form.city].filter(Boolean).join(', ') || 'Hyderabad',
        contactDetails: {
          contactNumber: form.contactNumber,
          alternateContactNumber: form.alternateContactNumber,
          email: form.email,
        },
        address: {
          fullAddress: form.fullAddress,
          area: form.area,
          city: form.city,
          state: form.state,
          pinCode: form.pinCode,
          googleMapsLocation: form.googleMapsLocation,
          website: form.website,
        },
        businessDetails: {
          registeredBusinessName: form.registeredBusinessName,
          gstin: form.gstin,
          businessRegistrationNumber: form.businessRegistrationNumber,
        },
      }),
    onSuccess: () => {
      toast.success('Hostel profile updated and audited.');
      void queryClient.invalidateQueries({ queryKey: ['hostels'] });
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save hostel profile.'),
  });

  const createHostelMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/hostels', 'POST', {
        name: newHostelForm.name,
        code: newHostelForm.code || undefined,
        type: newHostelForm.type,
        location: newHostelForm.location,
        capacity: Number(newHostelForm.capacity) || 150,
        ownerName: newHostelForm.ownerName,
      }),
    onSuccess: () => {
      toast.success('New hostel property created under organization.');
      setAddOpen(false);
      setNewHostelForm({ name: '', code: '', type: 'BOYS', location: '', capacity: '150', ownerName: '' });
      void queryClient.invalidateQueries({ queryKey: ['hostels'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Hostel creation failed.'),
  });

  const handleImagePick = async (field: 'logo' | 'coverImage', file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid image file.');
    }
  };

  if (hostelsQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {(hostelsQuery.data?.items.length ?? 0) > 1 && (
            <SelectField
              value={selectedHostelId}
              onChange={(e) => setSelectedHostelId(e.target.value)}
              className="w-64"
              aria-label="Select hostel property"
            >
              {hostelsQuery.data?.items.map((h) => (
                <option key={h._id} value={h._id}>
                  {h.name} ({h.code})
                </option>
              ))}
            </SelectField>
          )}
          <div className="text-xs text-slate-500 font-mono">
            Property Code: {activeHostel?.code || 'SSBH-DILSUKHNAGAR'}
          </div>
        </div>
        {canCreateHostel && (
          <Button variant="outline" size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Multi-Hostel Branch
          </Button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate();
        }}
        className="space-y-6"
      >
        {/* Branding & Visual Assets */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#082B59]">
              <Building2 className="h-4 w-4 text-[#16A36A]" />
              <CardTitle>Hostel Identity &amp; Visual Branding</CardTitle>
            </div>
            <CardDescription>
              Configure hostel name, category, capacity, logo, and cover photograph.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Hostel Logo</Label>
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#E5EAF2] bg-slate-50">
                    {form.logo ? (
                      <img src={form.logo} alt="Hostel logo" className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  {canEdit && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#E5EAF2] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <ImagePlus className="h-3.5 w-3.5 text-[#16A36A]" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImagePick('logo', e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Hostel Cover Image</Label>
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-32 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#E5EAF2] bg-slate-50">
                    {form.coverImage ? (
                      <img src={form.coverImage} alt="Hostel cover" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[11px] text-slate-400">No Cover</span>
                    )}
                  </div>
                  {canEdit && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#E5EAF2] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <ImagePlus className="h-3.5 w-3.5 text-[#16A36A]" />
                      <span>Upload Cover</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleImagePick('coverImage', e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Hostel Name</Label>
                <Input
                  required
                  disabled={!canEdit}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Hostel Type</Label>
                <SelectField
                  disabled={!canEdit}
                  value={form.type}
                  onChange={(e) =>
                    setForm({ ...form, type: e.target.value as 'BOYS' | 'GIRLS' | 'CO_LIVING' })
                  }
                >
                  <option value="BOYS">Boys Hostel</option>
                  <option value="GIRLS">Girls Hostel</option>
                  <option value="CO_LIVING">Co-living</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label>Approved Bed Capacity</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  disabled={!canEdit}
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Owner Name</Label>
                <Input
                  disabled={!canEdit}
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                  placeholder="e.g. Srikanth Reddy"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Registered Business Name</Label>
                <Input
                  disabled={!canEdit}
                  value={form.registeredBusinessName}
                  onChange={(e) => setForm({ ...form, registeredBusinessName: e.target.value })}
                  placeholder="Sri Srinivasa Hospitality Services"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Contact & Location */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#082B59]">
              <MapPin className="h-4 w-4 text-[#16A36A]" />
              <CardTitle>Contact, Address &amp; Business Registration</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Primary Contact Number</Label>
                <Input
                  disabled={!canEdit}
                  value={form.contactNumber}
                  onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Alternate Contact Number</Label>
                <Input
                  disabled={!canEdit}
                  value={form.alternateContactNumber}
                  onChange={(e) => setForm({ ...form, alternateContactNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Official Email Address</Label>
                <Input
                  type="email"
                  disabled={!canEdit}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="contact@srisrinivasahostel.in"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Full Street Address</Label>
              <TextareaField
                disabled={!canEdit}
                value={form.fullAddress}
                onChange={(e) => setForm({ ...form, fullAddress: e.target.value })}
                placeholder="Plot No., Street, Landmark near Dilsukhnagar Metro Station..."
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Area / Locality</Label>
                <Input
                  disabled={!canEdit}
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input
                  disabled={!canEdit}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>State</Label>
                <Input
                  disabled={!canEdit}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>PIN Code</Label>
                <Input
                  disabled={!canEdit}
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Google Maps Location Link / Coordinates</Label>
                <Input
                  disabled={!canEdit}
                  value={form.googleMapsLocation}
                  onChange={(e) => setForm({ ...form, googleMapsLocation: e.target.value })}
                  placeholder="https://maps.google.com/?q=17.3688,78.5247"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Website</Label>
                <Input
                  disabled={!canEdit}
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://srisrinivasahostel.in"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#E5EAF2] pt-4">
              <div className="space-y-1.5">
                <Label>GSTIN (Optional)</Label>
                <Input
                  disabled={!canEdit}
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder="36AAAAA0000A1Z5"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Business Registration Number (Optional)</Label>
                <Input
                  disabled={!canEdit}
                  value={form.businessRegistrationNumber}
                  onChange={(e) => setForm({ ...form, businessRegistrationNumber: e.target.value })}
                />
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Saving Profile...' : 'Save Hostel Profile'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* Multi-Hostel Creation Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Hostel Property</DialogTitle>
            <DialogDescription>
              Provision another hostel branch under your SaaS organization with isolated data.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createHostelMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Hostel Name</Label>
              <Input
                required
                value={newHostelForm.name}
                onChange={(e) => setNewHostelForm({ ...newHostelForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Property Code</Label>
                <Input
                  placeholder="e.g. SSBH-KPHB"
                  value={newHostelForm.code}
                  onChange={(e) => setNewHostelForm({ ...newHostelForm, code: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <SelectField
                  value={newHostelForm.type}
                  onChange={(e) =>
                    setNewHostelForm({
                      ...newHostelForm,
                      type: e.target.value as 'BOYS' | 'GIRLS' | 'CO_LIVING',
                    })
                  }
                >
                  <option value="BOYS">Boys</option>
                  <option value="GIRLS">Girls</option>
                  <option value="CO_LIVING">Co-living</option>
                </SelectField>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Input
                  required
                  value={newHostelForm.location}
                  onChange={(e) => setNewHostelForm({ ...newHostelForm, location: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Capacity</Label>
                <Input
                  type="number"
                  required
                  min={1}
                  value={newHostelForm.capacity}
                  onChange={(e) => setNewHostelForm({ ...newHostelForm, capacity: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createHostelMutation.isPending}>
                Create Branch
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
