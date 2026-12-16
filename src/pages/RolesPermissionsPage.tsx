import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Skeleton } from '../components/ui/table';

interface RoleTemplate {
  role: string;
  label: string;
  permissions: string[];
  description: string;
}

interface PermissionsMetaResponse {
  permissions: Array<{ key: string; label: string; group: string }>;
}

export const RolesPermissionsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const canEditRoles = hasPermission('roles:manage');

  const [selectedRole, setSelectedRole] = useState<string>('HOSTEL_ADMIN');
  const [draftPerms, setDraftPerms] = useState<string[]>([]);

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiGet<{ items: RoleTemplate[] }>('/api/roles'),
  });

  const permsQuery = useQuery({
    queryKey: ['permissions-meta'],
    queryFn: () => apiGet<PermissionsMetaResponse>('/api/permissions'),
  });

  const roles = rolesQuery.data?.items ?? [];
  const activeRole = roles.find((r) => r.role === selectedRole) ?? roles[0];

  useEffect(() => {
    if (activeRole) {
      setDraftPerms([...activeRole.permissions]);
    }
  }, [activeRole?.role, activeRole?.permissions]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/roles/${selectedRole}`, 'PATCH', {
        permissions: draftPerms,
      }),
    onSuccess: () => {
      toast.success(`Default permission template updated for ${activeRole?.label}.`);
      void queryClient.invalidateQueries({ queryKey: ['roles'] });
      void queryClient.invalidateQueries({ queryKey: ['permissions-meta'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed.'),
  });

  const allPerms = permsQuery.data?.permissions ?? [];
  const groups = Array.from(new Set(allPerms.map((p) => p.group)));
  const isEditable =
    canEditRoles && (selectedRole !== 'SUPER_ADMIN' || user?.role === 'SUPER_ADMIN');

  const togglePerm = (key: string) => {
    if (!isEditable) return;
    setDraftPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-4">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#082B59]">
            <Shield className="h-4 w-4 text-[#16A36A]" />
            <CardTitle>System Roles (8)</CardTitle>
          </div>
          <CardDescription>Select a role to inspect or update its permission matrix.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {rolesQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            roles.map((r) => (
              <button
                key={r.role}
                type="button"
                onClick={() => setSelectedRole(r.role)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  selectedRole === r.role
                    ? 'border-[#082B59] bg-[#082B59] text-white'
                    : 'border-[#E5EAF2] bg-white text-[#172B4D] hover:bg-[#F5F7FB]'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold">{r.label}</div>
                  <div className={`font-mono text-[11px] ${selectedRole === r.role ? 'text-white/75' : 'text-[#5E6C84]'}`}>
                    {r.role}
                  </div>
                </div>
                <span className={`tabular-nums text-xs font-semibold ${selectedRole === r.role ? 'text-[#6EE7B7]' : 'text-[#16A36A]'}`}>
                  {r.permissions.length} perms
                </span>
              </button>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-8">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-[#E5EAF2]">
          <div>
            <CardTitle>{activeRole?.label || 'Role Matrix'}</CardTitle>
            <CardDescription>{activeRole?.description}</CardDescription>
          </div>
          {isEditable && (
            <Button
              variant="emerald"
              size="sm"
              disabled={saveMutation.isPending || draftPerms.length === 0}
              onClick={() => saveMutation.mutate()}
              className="whitespace-nowrap shrink-0"
            >
              {saveMutation.isPending ? 'Saving...' : 'Save Role Template'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          {permsQuery.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : (
            groups.map((group) => (
              <div key={group} className="space-y-2">
                <h3 className="text-xs font-semibold tracking-wide text-[#5E6C84]">
                  {group}
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {allPerms
                    .filter((p) => p.group === group)
                    .map((p) => {
                      const enabled = draftPerms.includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          disabled={!isEditable}
                          onClick={() => togglePerm(p.key)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                            enabled
                              ? 'border-[#16A36A]/40 bg-[#ECFDF5] text-[#082B59]'
                              : 'border-[#E5EAF2] bg-white text-[#5E6C84]'
                          } ${isEditable ? 'cursor-pointer hover:border-[#1769D2]' : 'cursor-default'}`}
                        >
                          <div>
                            <div className="font-semibold">{p.label}</div>
                            <div className="font-mono text-[10px] text-[#5E6C84]">{p.key}</div>
                          </div>
                          {enabled && <Check className="h-4 w-4 shrink-0 text-[#16A36A]" />}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
