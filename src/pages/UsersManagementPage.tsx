import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Search, ShieldOff, Unlock, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input, Label, SelectField } from '../components/ui/input';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface UserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  roleLabel: string;
  permissions: string[];
  primaryHostelId: string;
  hostelIds: string[];
  isActive: boolean;
  approvalStatus?: 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED';
  approvalRemarks?: string;
  requestedAccountType?: 'RESIDENT' | 'STAFF' | '';
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
}

interface UsersResponse {
  items: UserRecord[];
  hostels: Array<{ _id: string; name: string; code: string }>;
}

interface PermissionsMetaResponse {
  permissions: Array<{ key: string; label: string; group: string }>;
  roles: Array<{ role: string; label: string; defaultPermissions: string[] }>;
}

export const UsersManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user: currentUser, hasPermission } = useAuth();
  const canManage = hasPermission('users:manage');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserRecord | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserRecord | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'RECEPTIONIST',
    permissions: [] as string[],
    hostelIds: [] as string[],
    isActive: true,
  });

  const usersQuery = useQuery({
    queryKey: ['users', search, roleFilter, statusFilter],
    queryFn: () =>
      apiGet<UsersResponse>(
        `/api/users?search=${encodeURIComponent(search)}&role=${encodeURIComponent(roleFilter)}&status=${encodeURIComponent(statusFilter)}`
      ),
  });

  const permMetaQuery = useQuery({
    queryKey: ['permissions-meta'],
    queryFn: () => apiGet<PermissionsMetaResponse>('/api/permissions'),
  });

  const roleList = permMetaQuery.data?.roles ?? [];
  const allPerms = permMetaQuery.data?.permissions ?? [];
  const permGroups = Array.from(new Set(allPerms.map((p) => p.group)));

  const openCreateModal = () => {
    const defaultRole = 'RECEPTIONIST';
    const roleMeta = roleList.find((r) => r.role === defaultRole);
    setForm({
      name: '',
      email: '',
      phone: '',
      password: '',
      role: defaultRole,
      permissions: roleMeta ? [...roleMeta.defaultPermissions] : [],
      hostelIds: currentUser?.hostelId ? [currentUser.hostelId] : [],
      isActive: true,
    });
    setAddOpen(true);
  };

  const openEditModal = (u: UserRecord) => {
    setForm({
      name: u.name,
      email: u.email,
      phone: u.phone,
      password: '',
      role: u.role,
      permissions: [...u.permissions],
      hostelIds: u.hostelIds.length > 0 ? [...u.hostelIds] : [u.primaryHostelId],
      isActive: u.isActive,
    });
    setEditTarget(u);
  };

  const handleRoleChange = (nextRole: string) => {
    const match = roleList.find((r) => r.role === nextRole);
    setForm((prev) => ({
      ...prev,
      role: nextRole,
      permissions: match ? [...match.defaultPermissions] : prev.permissions,
    }));
  };

  const togglePermission = (permKey: string) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(permKey)
        ? prev.permissions.filter((p) => p !== permKey)
        : [...prev.permissions, permKey],
    }));
  };

  const toggleHostel = (hostelId: string) => {
    setForm((prev) => {
      const exists = prev.hostelIds.includes(hostelId);
      const next = exists
        ? prev.hostelIds.filter((h) => h !== hostelId)
        : [...prev.hostelIds, hostelId];
      return { ...prev, hostelIds: next.length > 0 ? next : prev.hostelIds };
    });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/users', 'POST', {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: form.role,
        permissions: form.permissions,
        hostelIds: form.hostelIds,
        primaryHostelId: form.hostelIds[0],
        isActive: form.isActive,
      }),
    onSuccess: () => {
      toast.success('User account created with RBAC permissions.');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create user.'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/users/${editTarget?.id}`, 'PATCH', {
        name: form.name,
        email: form.email,
        phone: form.phone,
        role: form.role,
        permissions: form.permissions,
        hostelIds: form.hostelIds,
        primaryHostelId: form.hostelIds[0],
        isActive: form.isActive,
      }),
    onSuccess: () => {
      toast.success('User permissions and profile updated.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const unlockMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/users/${id}`, 'PATCH', { unlockAccount: true }),
    onSuccess: () => {
      toast.success('User account unlocked.');
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Unlock failed.'),
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/users/${id}`, 'DELETE'),
    onSuccess: () => {
      toast.success('User deactivated and all active sessions revoked.');
      setDeactivateTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Deactivation failed.'),
  });

  const approvalMutation = useMutation({
    mutationFn: ({
      id,
      approvalStatus,
      approvalRemarks,
      role,
    }: {
      id: string;
      approvalStatus: 'APPROVED' | 'REJECTED';
      approvalRemarks?: string;
      role?: string;
    }) =>
      apiSend(`/api/users/${id}`, 'PATCH', {
        approvalStatus,
        ...(approvalRemarks !== undefined ? { approvalRemarks } : {}),
        ...(role ? { role } : {}),
      }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.approvalStatus === 'APPROVED'
          ? 'Account approved and activated.'
          : 'Registration request declined.'
      );
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Approval update failed.'),
  });

  const renderPermissionEditor = () => (
    <div className="space-y-3 border-t border-slate-200 pt-3">
      <div className="flex items-center justify-between">
        <Label>Granular Permissions ({form.permissions.length} assigned)</Label>
      </div>
      <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-3 space-y-3">
        {permGroups.map((group) => (
          <div key={group} className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {group}
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {allPerms
                .filter((p) => p.group === group)
                .map((perm) => (
                  <label
                    key={perm.key}
                    className="flex items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(perm.key)}
                      onChange={() => togglePermission(perm.key)}
                      className="accent-[#059669]"
                    />
                    <span className="text-slate-700">{perm.label}</span>
                  </label>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const allUsers = usersQuery.data?.items ?? [];
  const pendingApprovalUsers = allUsers.filter((u) => u.approvalStatus === 'PENDING_APPROVAL');

  return (
    <div className="space-y-5">
      {canManage && statusFilter !== 'PENDING_APPROVAL' && pendingApprovalUsers.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#082B59]">
                {pendingApprovalUsers.length} account registration{pendingApprovalUsers.length === 1 ? '' : 's'} awaiting approval
              </p>
              <p className="text-xs text-[#5E6C84]">
                Review newly registered resident and staff accounts before granting dashboard access.
              </p>
            </div>
            <Button
              variant="royal"
              size="sm"
              onClick={() => setStatusFilter('PENDING_APPROVAL')}
              className="whitespace-nowrap shrink-0"
            >
              Review Pending Queue
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex flex-wrap rounded-xl bg-[#F5F7FB] p-1">
              {[
                { key: '', label: 'All Accounts' },
                { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
                { key: 'ACTIVE', label: 'Active' },
                { key: 'REJECTED', label: 'Rejected' },
                { key: 'DISABLED', label: 'Disabled' },
              ].map((tab) => (
                <button
                  key={tab.key || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.key
                      ? 'bg-[#082B59] text-white shadow-xs'
                      : 'text-[#5E6C84] hover:text-[#082B59]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {canManage && (
              <Button variant="emerald" onClick={openCreateModal} className="whitespace-nowrap shrink-0">
                <Plus className="h-4 w-4" />
                Add User
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, mobile..."
                className="pl-9"
              />
            </div>
            <SelectField
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-48"
              aria-label="Filter by role"
            >
              <option value="">All 8 Roles</option>
              {roleList.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </SelectField>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersQuery.isLoading ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : (usersQuery.data?.items.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-[#5E6C84]">
                    No matching staff or resident user accounts found.
                  </TableCell>
                </TableRow>
              ) : (
                usersQuery.data?.items.map((u) => {
                  const isLocked =
                    Boolean(u.lockedUntil) && new Date(u.lockedUntil!).getTime() > Date.now();
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-semibold text-[#082B59]">
                        <div>{u.name}</div>
                        {u.requestedAccountType && u.approvalStatus === 'PENDING_APPROVAL' && (
                          <div className="text-[11px] font-normal text-amber-700">
                            Requested: {u.requestedAccountType}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs text-[#172B4D]">{u.email}</div>
                        <div className="font-mono text-[11px] text-[#5E6C84]">{u.phone}</div>
                      </TableCell>
                      <TableCell className="font-medium text-[#172B4D]">{u.roleLabel}</TableCell>
                      <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                        {u.permissions.length} granted
                      </TableCell>
                      <TableCell>
                        {u.approvalStatus === 'PENDING_APPROVAL' ? (
                          <span className="font-semibold text-amber-700">PENDING APPROVAL</span>
                        ) : u.approvalStatus === 'REJECTED' ? (
                          <span className="font-semibold text-rose-600">REJECTED</span>
                        ) : !u.isActive ? (
                          <span className="font-semibold text-rose-600">DISABLED</span>
                        ) : isLocked ? (
                          <span className="font-semibold text-amber-700">LOCKED</span>
                        ) : (
                          <span className="font-semibold text-[#16A36A]">ACTIVE</span>
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                        {u.lastLoginAt ? formatDateShort(u.lastLoginAt) : 'Never'}
                      </TableCell>
                      <TableCell className="text-right space-x-2 whitespace-nowrap">
                        {canManage && u.approvalStatus === 'PENDING_APPROVAL' && (
                          <>
                            <Button
                              variant="emerald"
                              size="sm"
                              disabled={approvalMutation.isPending}
                              onClick={() =>
                                approvalMutation.mutate({
                                  id: u.id,
                                  approvalStatus: 'APPROVED',
                                  role:
                                    u.requestedAccountType === 'STAFF' && u.role === 'RESIDENT'
                                      ? 'WARDEN'
                                      : u.role,
                                })
                              }
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={approvalMutation.isPending}
                              onClick={() =>
                                approvalMutation.mutate({
                                  id: u.id,
                                  approvalStatus: 'REJECTED',
                                  approvalRemarks: 'Declined during hostel verification review.',
                                })
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                              Decline
                            </Button>
                          </>
                        )}
                        {canManage && isLocked && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => unlockMutation.mutate(u.id)}
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            Unlock
                          </Button>
                        )}
                        {canManage && (
                          <Button variant="outline" size="sm" onClick={() => openEditModal(u)}>
                            Edit
                          </Button>
                        )}
                        {canManage && u.isActive && u.id !== currentUser?.id && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setDeactivateTarget(u)}
                          >
                            <ShieldOff className="h-3.5 w-3.5" />
                            Deactivate
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Add User Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create User Account</DialogTitle>
            <DialogDescription>
              Provision a hostel role account with scoped hostel access and granular permissions.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mobile (10 digits)</Label>
                <Input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Email Address</Label>
                <Input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <SelectField value={form.role} onChange={(e) => handleRoleChange(e.target.value)}>
                  {roleList
                    .filter(
                      (r) =>
                        currentUser?.role === 'SUPER_ADMIN' || r.role !== 'SUPER_ADMIN'
                    )
                    .map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.label}
                      </option>
                    ))}
                </SelectField>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Temporary Password (min 8 chars, letters + numbers)</Label>
              <Input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>

            {(usersQuery.data?.hostels.length ?? 0) > 1 && (
              <div className="space-y-1.5">
                <Label>Assigned Hostels</Label>
                <div className="flex flex-wrap gap-2">
                  {usersQuery.data?.hostels.map((h) => (
                    <label
                      key={h._id}
                      className="flex items-center gap-2 rounded border border-slate-200 px-2.5 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={form.hostelIds.includes(h._id)}
                        onChange={() => toggleHostel(h._id)}
                        className="accent-[#059669]"
                      />
                      <span>{h.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {renderPermissionEditor()}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creating...' : 'Create User'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit User &amp; Permissions · {editTarget?.name}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mobile</Label>
                <Input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Email Address</Label>
                <Input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Role</Label>
                <SelectField value={form.role} onChange={(e) => handleRoleChange(e.target.value)}>
                  {roleList
                    .filter(
                      (r) =>
                        currentUser?.role === 'SUPER_ADMIN' || r.role !== 'SUPER_ADMIN'
                    )
                    .map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.label}
                      </option>
                    ))}
                </SelectField>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="accent-[#059669]"
              />
              <span>Account Active (uncheck to suspend user and revoke sessions)</span>
            </label>

            {renderPermissionEditor()}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation Dialog */}
      <Dialog open={!!deactivateTarget} onOpenChange={(o) => !o && setDeactivateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deactivate User Account</DialogTitle>
            <DialogDescription>
              This suspends {deactivateTarget?.name} ({deactivateTarget?.email}), immediately revokes all active sessions, and untrusts their devices. Audit records remain preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDeactivateTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deactivateMutation.isPending}
              onClick={() => deactivateTarget && deactivateMutation.mutate(deactivateTarget.id)}
            >
              Confirm Deactivate
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
