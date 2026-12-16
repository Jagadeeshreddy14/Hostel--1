import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookText, History, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Input, Label, SelectField, TextareaField } from '../components/ui/input';
import { Skeleton } from '../components/ui/table';

const POLICY_CATEGORY_LABELS: Record<string, string> = {
  HOSTEL_RULES: 'Hostel Rules',
  VISITOR_POLICY: 'Visitor Policy',
  SECURITY_POLICY: 'Security Policy',
  RENT_POLICY: 'Rent Policy',
  REFUND_POLICY: 'Refund Policy',
  VACATING_NOTICE: 'Vacating Notice Period',
  MAINTENANCE_RULES: 'Maintenance Rules',
  GENERAL_INSTRUCTIONS: 'General Instructions',
};

interface PolicyItem {
  _id: string;
  policyKey: string;
  category: keyof typeof POLICY_CATEGORY_LABELS;
  title: string;
  content: string;
  noticePeriodDays: number;
  version: number;
  effectiveDate: string;
  status: 'PUBLISHED' | 'DRAFT' | 'SUPERSEDED' | 'ARCHIVED';
  updatedBy?: { name: string; role: string } | null;
}

export const HostelPoliciesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canConfigure = !isResidentRole && hasPermission('hostel:configure');

  const [categoryFilter, setCategoryFilter] = useState('');
  const [includeHistory, setIncludeHistory] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<PolicyItem | null>(null);

  const [form, setForm] = useState({
    category: 'HOSTEL_RULES',
    title: '',
    content: '',
    noticePeriodDays: '30',
    status: 'PUBLISHED' as 'PUBLISHED' | 'DRAFT',
  });

  const policiesQuery = useQuery({
    queryKey: ['hostel-policies', categoryFilter, includeHistory],
    queryFn: () =>
      apiGet<{ items: PolicyItem[] }>(
        `/api/hostel-policies?category=${encodeURIComponent(categoryFilter)}&includeHistory=${includeHistory}`
      ),
  });

  const openAdd = () => {
    setForm({
      category: categoryFilter || 'HOSTEL_RULES',
      title: '',
      content: '',
      noticePeriodDays: '30',
      status: 'PUBLISHED',
    });
    setAddOpen(true);
  };

  const openEdit = (p: PolicyItem) => {
    setForm({
      category: p.category,
      title: p.title,
      content: p.content,
      noticePeriodDays: String(p.noticePeriodDays ?? 30),
      status: p.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
    });
    setEditTarget(p);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/hostel-policies', 'POST', {
        category: form.category,
        title: form.title,
        content: form.content,
        noticePeriodDays: Number(form.noticePeriodDays) || 0,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success('Hostel policy published (v1).');
      setAddOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['hostel-policies'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Policy creation failed.'),
  });

  const reviseMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/hostel-policies/${editTarget?._id}`, 'PATCH', {
        category: form.category,
        title: form.title,
        content: form.content,
        noticePeriodDays: Number(form.noticePeriodDays) || 0,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success('New policy revision published; previous version preserved in history.');
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['hostel-policies'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Revision failed.'),
  });

  const renderFormFields = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Policy Section</Label>
          <SelectField
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            {Object.entries(POLICY_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="space-y-1.5">
          <Label>Publish Status</Label>
          <SelectField
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as 'PUBLISHED' | 'DRAFT' })}
          >
            <option value="PUBLISHED">Published (Visible in Resident Portal)</option>
            <option value="DRAFT">Draft (Admin Only)</option>
          </SelectField>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Policy Title</Label>
          <Input
            required
            placeholder="e.g. Gate Timings & Visitor Entry Guidelines"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Notice Period (Days)</Label>
          <Input
            type="number"
            min={0}
            max={180}
            value={form.noticePeriodDays}
            onChange={(e) => setForm({ ...form, noticePeriodDays: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Policy Content</Label>
        <TextareaField
          required
          className="min-h-[140px]"
          value={form.content}
          onChange={(e) => setForm({ ...form, content: e.target.value })}
          placeholder="Specify clear guidelines, timings, notice period rules, and penalties..."
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <SelectField
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-56"
              aria-label="Filter policy category"
            >
              <option value="">All 8 Policy Sections</option>
              {Object.entries(POLICY_CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </SelectField>

            {canConfigure && (
              <label className="flex items-center gap-2 rounded-xl border border-[#E5EAF2] bg-[#F5F7FB] px-3 py-2 text-xs font-medium text-[#172B4D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeHistory}
                  onChange={(e) => setIncludeHistory(e.target.checked)}
                  className="accent-[#16A36A]"
                />
                <History className="h-3.5 w-3.5 text-[#5E6C84]" />
                <span>Show Revision History</span>
              </label>
            )}
          </div>

          {canConfigure && (
            <Button variant="emerald" onClick={openAdd} className="whitespace-nowrap shrink-0">
              <Plus className="h-4 w-4" />
              Add Policy Section
            </Button>
          )}
        </CardContent>
      </Card>

      {policiesQuery.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (policiesQuery.data?.items.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            {canConfigure
              ? 'No hostel policies published yet. Add sections for Hostel Rules, Visitor Policy, Vacating Notice Period, and Rent Rules.'
              : 'No hostel rules or policies have been published yet.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {policiesQuery.data?.items.map((p) => (
            <Card key={p._id} className={p.status === 'SUPERSEDED' ? 'bg-slate-50/80' : ''}>
              <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#16A36A]">
                    <BookText className="h-3.5 w-3.5" />
                    <span>{POLICY_CATEGORY_LABELS[p.category] || p.category}</span>
                    {canConfigure && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-[#082B59]">v{p.version}</span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={
                            p.status === 'PUBLISHED'
                              ? 'text-[#16A36A]'
                              : p.status === 'SUPERSEDED'
                              ? 'text-slate-500'
                              : 'text-amber-700'
                          }
                        >
                          {p.status}
                        </span>
                      </>
                    )}
                  </div>
                  <CardTitle className="mt-1">{p.title}</CardTitle>
                  <CardDescription className="mt-0.5 tabular-nums">
                    Effective {formatDateShort(p.effectiveDate)} · Notice period: {p.noticePeriodDays} days
                    {canConfigure && p.updatedBy?.name ? ` · Updated by ${p.updatedBy.name}` : ''}
                  </CardDescription>
                </div>

                {canConfigure && p.status !== 'SUPERSEDED' && p.status !== 'ARCHIVED' && (
                  <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                    Edit / Revise
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {p.content}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Hostel Policy</DialogTitle>
            <DialogDescription>
              Published policies are immediately visible in the resident portal.
            </DialogDescription>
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
                Publish Policy
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Publish Policy Revision (v{(editTarget?.version ?? 1) + 1})</DialogTitle>
            <DialogDescription>
              Version v{editTarget?.version} will remain archived in the revision audit trail.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reviseMutation.mutate();
            }}
            className="space-y-4"
          >
            {renderFormFields()}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={reviseMutation.isPending}>
                Save Revision
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
