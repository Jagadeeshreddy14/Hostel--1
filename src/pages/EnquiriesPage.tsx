import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Mail, MessageSquare, Phone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';

interface EnquiryItem {
  _id: string;
  name: string;
  phone: string;
  email: string;
  sharing: string;
  message: string;
  status: 'NEW' | 'REPLIED';
  adminReply?: string;
  repliedAt?: string | null;
  createdAt: string;
}

export const EnquiriesPage: React.FC = () => {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'NEW' | 'REPLIED'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-enquiries'],
    queryFn: async () => {
      const res = await fetch('/api/enquiries', {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) throw new Error('Failed to load enquiries');
      return res.json() as Promise<{ enquiries: EnquiryItem[] }>;
    },
  });

  const replyMutation = useMutation({
    mutationFn: async ({ id, reply }: { id: string; reply: string }) => {
      const res = await fetch(`/api/enquiries/${id}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ reply }),
      });
      if (!res.ok) throw new Error('Failed to send reply');
      return res.json();
    },
    onSuccess: () => {
      toast.success('Reply sent and saved.');
      setReplyText('');
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['admin-enquiries'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to send reply.');
    },
  });

  const enquiries = (data?.enquiries ?? []).filter((e) =>
    filter === 'ALL' ? true : e.status === filter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A]">Website Enquiries</h1>
          <p className="text-sm text-slate-500">
            View enquiries submitted from the home page and reply directly via email.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
          {(['ALL', 'NEW', 'REPLIED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading enquiries...
        </div>
      ) : enquiries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No enquiries found.
        </div>
      ) : (
        <div className="space-y-4">
          {enquiries.map((item) => (
            <div
              key={item._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-[#0B1F3A]">{item.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        item.status === 'REPLIED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.sharing && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {item.sharing}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" />
                      {item.phone}
                    </span>
                    {item.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" />
                        {item.email}
                      </span>
                    )}
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(selectedId === item._id ? null : item._id);
                    setReplyText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  {selectedId === item._id ? 'Cancel' : 'Reply'}
                </button>
              </div>

              {item.message && (
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                  {item.message}
                </p>
              )}

              {item.adminReply && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <span className="font-semibold">Admin Reply: </span>
                    {item.adminReply}
                  </div>
                </div>
              )}

              {selectedId === item._id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!replyText.trim()) return;
                    replyMutation.mutate({ id: item._id, reply: replyText.trim() });
                  }}
                  className="mt-4 space-y-2.5 border-t border-slate-100 pt-4"
                >
                  <textarea
                    rows={3}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      item.email
                        ? `Write your email reply to ${item.email}...`
                        : 'No email provided; this will be saved as an internal note.'
                    }
                    className="w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-[#0B1F3A]"
                  />
                  <button
                    type="submit"
                    disabled={replyMutation.isPending}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0B1F3A] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {replyMutation.isPending ? 'Sending...' : 'Send Reply'}
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
