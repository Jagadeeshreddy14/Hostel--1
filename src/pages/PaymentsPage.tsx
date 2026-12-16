import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarPlus,
  CheckCircle2,
  Eye,
  FileImage,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Smartphone,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import type { IncomeResponse } from '../types/dashboard';
import { PhonePeGatewayModal } from '../components/PhonePeGatewayModal';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, SelectField } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';

interface PaymentItem {
  _id: string;
  amount: number;
  paymentType: 'MONTHLY_RENT' | 'SECURITY_DEPOSIT' | 'ADVANCE' | 'PARTIAL';
  mode: string;
  utrRef: string;
  paymentDate: string;
  verificationStatus: 'PENDING_APPROVAL' | 'VERIFIED_APPROVED' | 'REJECTED';
  rejectionReason?: string;
  advanceBalance?: number;
  notes?: string;
  hasScreenshot?: boolean;
  screenshotDocumentId?: string | null;
  allocatedInvoices?: Array<{ invoiceId: string; billingMonth: string; appliedAmount: number }>;
  residentId?: { _id?: string; fullName: string; residentCode: string; mobile?: string };
  invoiceId?: { _id?: string; billingMonth: string; invoiceNumber?: string; balanceDue?: number } | null;
}

interface PaymentsResponse {
  items: PaymentItem[];
  summary?: {
    verifiedTotal: number;
    pendingTotal: number;
    pendingCount: number;
    rejectedCount: number;
  };
  pagination: { page: number; total: number; totalPages: number };
}

interface InvoiceItem {
  _id: string;
  invoiceNumber?: string;
  billingMonth: string;
  rentAmount: number;
  lateFee?: number;
  totalAmount?: number;
  paidAmount: number;
  balanceDue: number;
  dueDate: string;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE';
  residentId?: {
    _id: string;
    fullName: string;
    residentCode: string;
    mobile?: string;
    roomId?: { roomNumber?: string; building?: string } | null;
    bedId?: { bedCode?: string } | null;
  };
}

interface InvoicesResponse {
  items: InvoiceItem[];
  summary: {
    totalBilled: number;
    totalPaid: number;
    totalOutstanding: number;
    overdueCount: number;
    unpaidCount: number;
  };
  pagination: { page: number; total: number; totalPages: number };
}

interface ResidentsLookupResponse {
  items: Array<{ _id: string; fullName: string; residentCode: string; monthlyRent: number }>;
}

interface ScreenshotPayload {
  fileName: string;
  mimeType: string;
  content: string;
}

interface DecryptedScreenshotResponse {
  screenshot: {
    _id: string;
    paymentId: string;
    fileName: string;
    mimeType: string;
    verificationStatus: string;
    content: string;
    createdAt: string;
  };
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function isSafeReceiptDataUrl(value: string): boolean {
  return /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(value);
}

export const PaymentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canSubmit = hasPermission('payments:submit');
  const canApprove = hasPermission('payments:approve') && !isResidentRole;
  const canViewInvoices = hasPermission('invoices:read');

  const [activeTab, setActiveTab] = useState<'PAYMENTS' | 'INVOICES'>('PAYMENTS');

  // Payments tab filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  // Invoices tab filters
  const [invSearch, setInvSearch] = useState('');
  const [invMonthFilter, setInvMonthFilter] = useState('');
  const [invStatusFilter, setInvStatusFilter] = useState('');
  const [invPage, setInvPage] = useState(1);

  // Modals
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openPhonePeModal, setOpenPhonePeModal] = useState(false);
  const [phonePeLookupOrderId, setPhonePeLookupOrderId] = useState<string | undefined>(undefined);
  const [phonePePreset, setPhonePePreset] = useState<
    | {
        residentId?: string;
        invoiceId?: string;
        amount?: number;
        paymentType?: 'MONTHLY_RENT' | 'PARTIAL' | 'ADVANCE' | 'SECURITY_DEPOSIT';
      }
    | undefined
  >(undefined);
  const [openGenerateModal, setOpenGenerateModal] = useState(false);
  const [viewScreenshotPayment, setViewScreenshotPayment] = useState<PaymentItem | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<PaymentItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [screenshotFile, setScreenshotFile] = useState<ScreenshotPayload | null>(null);
  const [form, setForm] = useState({
    residentId: '',
    invoiceId: '',
    amount: '6500',
    paymentType: 'MONTHLY_RENT' as 'MONTHLY_RENT' | 'SECURITY_DEPOSIT' | 'ADVANCE' | 'PARTIAL',
    mode: 'UPI',
    utrRef: '',
    notes: '',
  });

  const [generateForm, setGenerateForm] = useState({
    billingMonth: getCurrentMonthKey(),
    dueDate: '',
    defaultLateFee: '0',
    includeNoticePeriod: true,
    notes: '',
  });

  const paymentsQuery = useQuery({
    queryKey: ['payments', page, search, statusFilter, typeFilter],
    queryFn: () =>
      apiGet<PaymentsResponse>(
        `/api/payments?page=${page}&limit=12&search=${encodeURIComponent(search)}&status=${encodeURIComponent(
          statusFilter
        )}&paymentType=${encodeURIComponent(typeFilter)}`
      ),
  });

  const invoicesQuery = useQuery({
    queryKey: ['invoices', invPage, invSearch, invMonthFilter, invStatusFilter],
    queryFn: () =>
      apiGet<InvoicesResponse>(
        `/api/invoices?page=${invPage}&limit=20&search=${encodeURIComponent(
          invSearch
        )}&billingMonth=${encodeURIComponent(invMonthFilter)}&status=${encodeURIComponent(invStatusFilter)}`
      ),
    enabled: canViewInvoices && (activeTab === 'INVOICES' || openPaymentModal || openPhonePeModal),
  });

  const residentsLookup = useQuery({
    queryKey: ['residents-lookup', isResidentRole ? 'self' : 'all'],
    queryFn: () =>
      apiGet<ResidentsLookupResponse>(
        isResidentRole ? '/api/residents?limit=1' : '/api/residents?status=ACTIVE&limit=100'
      ),
    enabled: openPaymentModal || openPhonePeModal || isResidentRole,
  });

  const screenshotQuery = useQuery({
    queryKey: ['payment-screenshot', viewScreenshotPayment?._id],
    queryFn: () =>
      apiGet<DecryptedScreenshotResponse>(`/api/payments/${viewScreenshotPayment!._id}/screenshot`),
    enabled: Boolean(viewScreenshotPayment?._id),
  });

  const incomeChartQuery = useQuery({
    queryKey: ['dashboard-income'],
    queryFn: () => apiGet<IncomeResponse>('/api/dashboard/income'),
    enabled: !isResidentRole && activeTab === 'PAYMENTS',
  });

  const ownResident = isResidentRole ? residentsLookup.data?.items?.[0] : undefined;

  useEffect(() => {
    const returnedOrder = searchParams.get('phonepeOrder');
    if (returnedOrder && /^[A-Za-z0-9_-]{6,80}$/.test(returnedOrder)) {
      setPhonePeLookupOrderId(returnedOrder);
      setPhonePePreset(undefined);
      setOpenPhonePeModal(true);
      const next = new URLSearchParams(searchParams);
      next.delete('phonepeOrder');
      setSearchParams(next, { replace: true });
      return;
    }
    if (searchParams.get('gateway') === 'phonepe' && canSubmit && isResidentRole) {
      setPhonePeLookupOrderId(undefined);
      setPhonePePreset(undefined);
      setOpenPhonePeModal(true);
      const next = new URLSearchParams(searchParams);
      next.delete('gateway');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, canSubmit, isResidentRole]);

  useEffect(() => {
    if (isResidentRole && ownResident) {
      setForm((prev) => ({
        ...prev,
        residentId: ownResident._id,
        amount: prev.residentId === ownResident._id ? prev.amount : String(ownResident.monthlyRent || 6500),
      }));
    }
  }, [isResidentRole, ownResident]);

  const openResidentInvoices = useMemo(() => {
    const items = invoicesQuery.data?.items ?? [];
    return items.filter(
      (inv) =>
        inv.status !== 'PAID' &&
        inv.balanceDue > 0 &&
        (!form.residentId || String(inv.residentId?._id || '') === form.residentId)
    );
  }, [invoicesQuery.data?.items, form.residentId]);

  const resetPaymentForm = (preset?: {
    residentId?: string;
    invoiceId?: string;
    amount?: number;
    paymentType?: 'MONTHLY_RENT' | 'PARTIAL' | 'ADVANCE' | 'SECURITY_DEPOSIT';
  }) => {
    setScreenshotFile(null);
    setForm({
      residentId: preset?.residentId || (isResidentRole && ownResident ? ownResident._id : ''),
      invoiceId: preset?.invoiceId || '',
      amount: preset?.amount
        ? String(preset.amount)
        : isResidentRole && ownResident
        ? String(ownResident.monthlyRent || 6500)
        : '6500',
      paymentType: preset?.paymentType || 'MONTHLY_RENT',
      mode: 'UPI',
      utrRef: '',
      notes: '',
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setScreenshotFile(null);
      return;
    }
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type.toLowerCase())) {
      toast.error('Please upload a PNG, JPEG, WebP image or PDF receipt.');
      return;
    }
    if (file.size > 2_500_000) {
      toast.error('Screenshot exceeds 2.5 MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setScreenshotFile({
        fileName: file.name,
        mimeType: file.type.toLowerCase(),
        content: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/payments', 'POST', {
        residentId: form.residentId,
        invoiceId: form.invoiceId || undefined,
        amount: Number(form.amount),
        paymentType: form.paymentType,
        mode: form.mode,
        utrRef: form.utrRef,
        notes: form.notes,
        idempotencyKey: crypto.randomUUID(),
        ...(screenshotFile ? { screenshot: screenshotFile } : {}),
      }),
    onSuccess: () => {
      toast.success('Payment recorded as Pending Approval until admin/accountant verification.');
      setOpenPaymentModal(false);
      resetPaymentForm();
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Payment submission failed.'),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiSend<{ createdCount: number; skippedCount: number; billingMonth: string }>(
        '/api/invoices/generate',
        'POST',
        {
          billingMonth: generateForm.billingMonth,
          dueDate: generateForm.dueDate || undefined,
          defaultLateFee: Number(generateForm.defaultLateFee || 0),
          includeNoticePeriod: generateForm.includeNoticePeriod,
          notes: generateForm.notes || undefined,
        }
      ),
    onSuccess: (data) => {
      toast.success(
        `Generated ${data.createdCount} invoice(s) for ${data.billingMonth} (${data.skippedCount} already billed/skipped).`
      );
      setOpenGenerateModal(false);
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Invoice generation failed.'),
  });

  const markOverdueMutation = useMutation({
    mutationFn: (invoiceId: string) =>
      apiSend(`/api/invoices/${invoiceId}/status`, 'PATCH', { status: 'OVERDUE' }),
    onSuccess: () => {
      toast.success('Invoice marked overdue.');
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Status update failed.'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/payments/${id}/approve`, 'POST'),
    onSuccess: () => {
      toast.success('Payment verified and applied to rent ledger.');
      setViewScreenshotPayment(null);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['accounting-ledger'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-income'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Approval failed.'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiSend(`/api/payments/${id}/reject`, 'POST', { reason }),
    onSuccess: () => {
      toast.success('Payment marked rejected.');
      setRejectTarget(null);
      setRejectReason('');
      setViewScreenshotPayment(null);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Rejection failed.'),
  });

  const paySummary = paymentsQuery.data?.summary;
  const invSummary = invoicesQuery.data?.summary;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-[#F5F7FB] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('PAYMENTS')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'PAYMENTS'
                  ? 'bg-[#082B59] text-white shadow-xs'
                  : 'text-[#5E6C84] hover:text-[#082B59]'
              }`}
            >
              <FileImage className="h-3.5 w-3.5" />
              {isResidentRole ? 'My Payments & Proof' : 'Payment Dashboard & Approvals'}
            </button>
            {canViewInvoices && (
              <button
                type="button"
                onClick={() => setActiveTab('INVOICES')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'INVOICES'
                    ? 'bg-[#082B59] text-white shadow-xs'
                    : 'text-[#5E6C84] hover:text-[#082B59]'
                }`}
              >
                <ReceiptText className="h-3.5 w-3.5" />
                {isResidentRole ? 'My Rent Invoices' : 'Pending & Monthly Invoices'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canApprove && activeTab === 'INVOICES' && (
              <Button
                variant="outline"
                onClick={() => setOpenGenerateModal(true)}
                className="whitespace-nowrap shrink-0"
              >
                <CalendarPlus className="h-4 w-4" />
                Generate Monthly Rent
              </Button>
            )}
            {canSubmit && (
              <>
                {isResidentRole && (
                  <Button
                    type="button"
                    onClick={() => {
                      setPhonePePreset(undefined);
                      setOpenPhonePeModal(true);
                    }}
                    className="bg-[#5F259F] text-white hover:bg-[#4B1D7E] whitespace-nowrap shrink-0"
                  >
                    <Smartphone className="h-4 w-4" />
                    Pay via PhonePe
                  </Button>
                )}
                <Button
                  variant="emerald"
                  onClick={() => {
                    resetPaymentForm();
                    setOpenPaymentModal(true);
                  }}
                  className="whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  {isResidentRole ? 'Submit Rent Payment' : 'Record Payment'}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {activeTab === 'PAYMENTS' ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">
                  {isResidentRole ? 'Total Verified Paid' : 'Verified Rent & Deposits'}
                </div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#16A36A]">
                  {formatINR(paySummary?.verifiedTotal ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Pending Verification</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
                  {formatINR(paySummary?.pendingTotal ?? 0)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#5E6C84] tabular-nums">
                  {paySummary?.pendingCount ?? 0} awaiting approval
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-semibold text-[#5E6C84]">Rejected Entries</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {paySummary?.rejectedCount ?? 0}
                </div>
              </CardContent>
            </Card>
          </div>

          {!isResidentRole && (incomeChartQuery.data?.monthlySeries?.length ?? 0) > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-[#082B59]">
                  Monthly Rent Collection Overview (Last 6 Months)
                </CardTitle>
                <CardDescription>
                  Verified collections vs pending screenshot approvals
                </CardDescription>
              </CardHeader>
              <CardContent className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incomeChartQuery.data?.monthlySeries ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5E6C84' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#5E6C84' }} />
                    <Tooltip
                      formatter={(value) => formatINR(Number(value || 0))}
                      contentStyle={{ borderRadius: 12, borderColor: '#E5EAF2', fontSize: 12 }}
                    />
                    <Bar dataKey="income" name="Verified Collected" fill="#16A36A" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="pendingApproval" name="Pending Approval" fill="#1769D2" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F7FB] p-1 w-fit">
                {[
                  { value: '', label: 'All History' },
                  { value: 'PENDING_APPROVAL', label: 'Payment Approvals' },
                  { value: 'VERIFIED_APPROVED', label: 'Paid / Verified' },
                  { value: 'REJECTED', label: 'Rejected' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.value);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      statusFilter === opt.value
                        ? 'bg-[#082B59] text-white shadow-xs'
                        : 'text-[#5E6C84] hover:text-[#082B59]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[210px] max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6C84]" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder={isResidentRole ? 'Search by UTR or mode...' : 'Search resident or UTR...'}
                    className="pl-9"
                  />
                </div>
                <SelectField
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-44"
                  aria-label="Filter payment type"
                >
                  <option value="">All Payment Types</option>
                  <option value="MONTHLY_RENT">Monthly Rent</option>
                  <option value="PARTIAL">Partial Rent</option>
                  <option value="ADVANCE">Advance</option>
                  <option value="SECURITY_DEPOSIT">Security Deposit</option>
                </SelectField>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    {!isResidentRole && <TableHead>Resident</TableHead>}
                    <TableHead>Type &amp; Invoice</TableHead>
                    <TableHead>Mode / UTR</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Proof / Receipt</TableHead>
                    <TableHead>Verification Status</TableHead>
                    {canApprove && <TableHead className="text-right">Approval</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paymentsQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={isResidentRole ? 6 : canApprove ? 8 : 7}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : (paymentsQuery.data?.items.length ?? 0) === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={isResidentRole ? 6 : canApprove ? 8 : 7}
                        className="py-10 text-center text-[#5E6C84]"
                      >
                        No payment entries recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paymentsQuery.data?.items.map((p) => (
                      <TableRow key={p._id}>
                        {!isResidentRole && (
                          <TableCell className="font-semibold text-[#082B59]">
                            {p.residentId?.fullName || 'Resident'}
                            <div className="font-mono text-[11px] text-[#5E6C84]">
                              {p.residentId?.residentCode}
                            </div>
                          </TableCell>
                        )}
                        <TableCell>
                          <div className="font-semibold text-[#082B59]">
                            {p.paymentType.replaceAll('_', ' ')}
                          </div>
                          {p.invoiceId?.billingMonth && (
                            <div className="font-mono text-[11px] text-[#5E6C84]">
                              Invoice: {p.invoiceId.billingMonth}
                            </div>
                          )}
                          {(p.allocatedInvoices?.length ?? 0) > 0 && !p.invoiceId && (
                            <div className="font-mono text-[11px] text-[#5E6C84]">
                              Applied: {p.allocatedInvoices!.map((a) => a.billingMonth).join(', ')}
                            </div>
                          )}
                          {(p.advanceBalance ?? 0) > 0 && (
                            <div className="text-[11px] font-semibold text-[#16A36A] tabular-nums">
                              Advance credit: {formatINR(p.advanceBalance!)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{p.mode}</div>
                          {p.utrRef && (
                            <div className="font-mono text-[11px] text-[#5E6C84]">{p.utrRef}</div>
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums font-bold text-[#082B59]">
                          {formatINR(p.amount)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                          {formatDateShort(p.paymentDate)}
                        </TableCell>
                        <TableCell className="space-x-1.5 whitespace-nowrap">
                          {p.hasScreenshot && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setViewScreenshotPayment(p)}
                              className="whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Proof
                            </Button>
                          )}
                          {p.verificationStatus === 'VERIFIED_APPROVED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setReceiptPayment(p)}
                              className="whitespace-nowrap"
                            >
                              <Printer className="h-3.5 w-3.5 text-[#1769D2]" />
                              Receipt
                            </Button>
                          )}
                          {!p.hasScreenshot && p.verificationStatus !== 'VERIFIED_APPROVED' && (
                            <span className="text-xs text-[#5E6C84]">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div
                            className={
                              p.verificationStatus === 'VERIFIED_APPROVED'
                                ? 'font-semibold text-[#16A36A] text-xs'
                                : p.verificationStatus === 'REJECTED'
                                ? 'font-semibold text-red-600 text-xs'
                                : 'font-semibold text-amber-700 text-xs'
                            }
                          >
                            {p.verificationStatus.replaceAll('_', ' ')}
                          </div>
                          {p.verificationStatus === 'REJECTED' && p.rejectionReason && (
                            <div className="mt-0.5 text-[11px] text-red-600 max-w-48">
                              {p.rejectionReason}
                            </div>
                          )}
                        </TableCell>
                        {canApprove && (
                          <TableCell className="text-right space-x-2 whitespace-nowrap">
                            {p.verificationStatus === 'PENDING_APPROVAL' && (
                              <>
                                <Button
                                  variant="emerald"
                                  size="sm"
                                  onClick={() => approveMutation.mutate(p._id)}
                                  disabled={approveMutation.isPending}
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setRejectTarget(p);
                                    setRejectReason('');
                                  }}
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {(paymentsQuery.data?.pagination.totalPages ?? 1) > 1 && (
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-slate-600 tabular-nums">
                Page {page} of {paymentsQuery.data?.pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= (paymentsQuery.data?.pagination.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
              <CardContent className="p-5">
                <div className="text-xs font-semibold text-[#5E6C84]">Total Billed</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {formatINR(invSummary?.totalBilled ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
              <CardContent className="p-5">
                <div className="text-xs font-semibold text-[#5E6C84]">Collected Against Invoices</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#16A36A]">
                  {formatINR(invSummary?.totalPaid ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
              <CardContent className="p-5">
                <div className="text-xs font-semibold text-[#5E6C84]">Balance Due</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
                  {formatINR(invSummary?.totalOutstanding ?? 0)}
                </div>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-[#E5EAF2] shadow-sm">
              <CardContent className="p-5">
                <div className="text-xs font-semibold text-[#5E6C84]">Open / Overdue</div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#082B59]">
                  {invSummary?.unpaidCount ?? 0}
                  {(invSummary?.overdueCount ?? 0) > 0 && (
                    <span className="ml-2 text-xs font-semibold text-rose-600">
                      ({invSummary?.overdueCount} overdue)
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!isResidentRole && (
              <div className="relative w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={invSearch}
                  onChange={(e) => {
                    setInvSearch(e.target.value);
                    setInvPage(1);
                  }}
                  placeholder="Search resident or invoice #..."
                  className="pl-9"
                />
              </div>
            )}
            <Input
              type="month"
              value={invMonthFilter}
              onChange={(e) => {
                setInvMonthFilter(e.target.value);
                setInvPage(1);
              }}
              className="w-44"
              aria-label="Filter billing month"
            />
            <SelectField
              value={invStatusFilter}
              onChange={(e) => {
                setInvStatusFilter(e.target.value);
                setInvPage(1);
              }}
              className="w-44"
              aria-label="Filter invoice status"
            >
              <option value="">All Invoice States</option>
              <option value="UNPAID">Unpaid</option>
              <option value="PARTIAL">Partial</option>
              <option value="OVERDUE">Overdue</option>
              <option value="PAID">Paid</option>
            </SelectField>
            {(invMonthFilter || invStatusFilter || invSearch) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setInvMonthFilter('');
                  setInvStatusFilter('');
                  setInvSearch('');
                  setInvPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month / Invoice</TableHead>
                    {!isResidentRole && <TableHead>Resident</TableHead>}
                    <TableHead>Rent + Late Fee</TableHead>
                    <TableHead>Paid</TableHead>
                    <TableHead>Balance Due</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoicesQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={isResidentRole ? 7 : 8}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : (invoicesQuery.data?.items.length ?? 0) === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={isResidentRole ? 7 : 8}
                        className="py-10 text-center text-slate-500"
                      >
                        {isResidentRole
                          ? 'No rent invoices generated for your account yet.'
                          : 'No rent invoices found. Click "Generate Monthly Rent" to create monthly bills for active residents.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    invoicesQuery.data?.items.map((inv) => {
                      const totalBill = (inv.totalAmount || inv.rentAmount) + (inv.totalAmount ? 0 : inv.lateFee || 0);
                      return (
                        <TableRow key={inv._id}>
                          <TableCell>
                            <div className="font-mono font-semibold text-[#082B59] tabular-nums">
                              {inv.billingMonth}
                            </div>
                            {inv.invoiceNumber && (
                              <div className="font-mono text-[11px] text-[#5E6C84]">
                                {inv.invoiceNumber}
                              </div>
                            )}
                          </TableCell>
                          {!isResidentRole && (
                            <TableCell>
                              <div className="font-medium text-[#082B59]">
                                {inv.residentId?.fullName || 'Resident'}
                              </div>
                              <div className="font-mono text-[11px] text-[#5E6C84]">
                                {inv.residentId?.residentCode}
                                {inv.residentId?.roomId?.roomNumber
                                  ? ` · Room ${inv.residentId.roomId.roomNumber}`
                                  : ''}
                              </div>
                            </TableCell>
                          )}
                          <TableCell className="tabular-nums">
                            {formatINR(totalBill)}
                            {(inv.lateFee ?? 0) > 0 && (
                              <div className="text-[11px] text-amber-700">
                                incl. {formatINR(inv.lateFee!)} late fee
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="tabular-nums font-medium text-[#16A36A]">
                            {formatINR(inv.paidAmount)}
                          </TableCell>
                          <TableCell className="tabular-nums font-semibold text-[#082B59]">
                            {formatINR(inv.balanceDue)}
                          </TableCell>
                          <TableCell className="tabular-nums">{formatDateShort(inv.dueDate)}</TableCell>
                          <TableCell
                            className={
                              inv.status === 'PAID'
                                ? 'font-semibold text-[#16A36A]'
                                : inv.status === 'OVERDUE'
                                ? 'font-semibold text-rose-600'
                                : 'font-semibold text-amber-700'
                            }
                          >
                            {inv.status}
                          </TableCell>
                          <TableCell className="text-right space-x-2 whitespace-nowrap">
                            {inv.status !== 'PAID' && inv.balanceDue > 0 && canSubmit && (
                              <>
                                {isResidentRole && (
                                  <Button
                                    size="sm"
                                    onClick={() => {
                                      setPhonePePreset({
                                        residentId: inv.residentId?._id,
                                        invoiceId: inv._id,
                                        amount: inv.balanceDue,
                                        paymentType: inv.status === 'PARTIAL' ? 'PARTIAL' : 'MONTHLY_RENT',
                                      });
                                      setOpenPhonePeModal(true);
                                    }}
                                    className="bg-[#1769D2] text-white hover:bg-[#1254AA] whitespace-nowrap"
                                  >
                                    PhonePe
                                  </Button>
                                )}
                                <Button
                                  variant="emerald"
                                  size="sm"
                                  onClick={() => {
                                    resetPaymentForm({
                                      residentId: inv.residentId?._id,
                                      invoiceId: inv._id,
                                      amount: inv.balanceDue,
                                      paymentType: inv.status === 'PARTIAL' ? 'PARTIAL' : 'MONTHLY_RENT',
                                    });
                                    setOpenPaymentModal(true);
                                  }}
                                >
                                  {isResidentRole ? 'Pay Due' : 'Collect'}
                                </Button>
                              </>
                            )}
                            {canApprove && inv.status === 'UNPAID' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => markOverdueMutation.mutate(inv._id)}
                              >
                                Mark Overdue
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
        </>
      )}

      {/* Submit / Record Payment with Screenshot Proof */}
      <Dialog open={openPaymentModal} onOpenChange={setOpenPaymentModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {isResidentRole ? 'Submit Rent Payment & Proof' : 'Record Rent / Deposit Payment'}
            </DialogTitle>
            <DialogDescription>
              {isResidentRole
                ? 'Upload your UPI/bank screenshot and reference number. Your payment remains Pending Approval until verified by Administration.'
                : 'Recorded payments and screenshots remain Pending Approval until verified by Admin or Accountant.'}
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
              <Label>Resident</Label>
              {isResidentRole ? (
                <div className="rounded-lg border border-[#E5EAF2] bg-[#F5F7FB] px-3 py-2 text-sm font-medium text-[#082B59]">
                  {ownResident
                    ? `${ownResident.fullName} (${ownResident.residentCode})`
                    : 'Loading your resident profile...'}
                </div>
              ) : (
                <SelectField
                  required
                  value={form.residentId}
                  onChange={(e) => {
                    const res = residentsLookup.data?.items.find((r) => r._id === e.target.value);
                    setForm({
                      ...form,
                      residentId: e.target.value,
                      invoiceId: '',
                      amount: res ? String(res.monthlyRent) : form.amount,
                    });
                  }}
                >
                  <option value="">Select active resident...</option>
                  {(residentsLookup.data?.items ?? []).map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.fullName} ({r.residentCode})
                    </option>
                  ))}
                </SelectField>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Payment Type</Label>
                <SelectField
                  value={form.paymentType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      paymentType: e.target.value as
                        | 'MONTHLY_RENT'
                        | 'SECURITY_DEPOSIT'
                        | 'ADVANCE'
                        | 'PARTIAL',
                    })
                  }
                >
                  <option value="MONTHLY_RENT">Monthly Rent</option>
                  <option value="PARTIAL">Partial Rent Payment</option>
                  <option value="ADVANCE">Advance Rent</option>
                  <option value="SECURITY_DEPOSIT">Security Deposit</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label>Apply to Open Invoice (Optional)</Label>
                <SelectField
                  value={form.invoiceId}
                  onChange={(e) => {
                    const inv = openResidentInvoices.find((i) => i._id === e.target.value);
                    setForm({
                      ...form,
                      invoiceId: e.target.value,
                      amount: inv ? String(inv.balanceDue) : form.amount,
                    });
                  }}
                >
                  <option value="">Auto-apply / Unlinked</option>
                  {openResidentInvoices.map((inv) => (
                    <option key={inv._id} value={inv._id}>
                      {inv.billingMonth} · Due {formatINR(inv.balanceDue)}
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount (INR)</Label>
                <Input
                  type="number"
                  required
                  min={1}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Mode</Label>
                <SelectField
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value })}
                >
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </SelectField>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>UTR / Reference Number</Label>
                <Input
                  value={form.utrRef}
                  onChange={(e) => setForm({ ...form, utrRef: e.target.value })}
                  placeholder="Optional UPI / bank reference"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Notes (Optional)</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="e.g. Paid balance for Dec"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Payment Screenshot Proof (Optional · PNG, JPEG, WebP, PDF max 2.5 MB)</Label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FB] px-3 py-2.5 text-xs text-[#5E6C84] hover:border-[#1769D2]">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 text-[#082B59] shrink-0" />
                  <span className="truncate">
                    {screenshotFile ? screenshotFile.fileName : 'Choose UPI / Bank receipt screenshot...'}
                  </span>
                </span>
                {screenshotFile && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setScreenshotFile(null);
                    }}
                    className="ml-2 text-red-600 hover:underline shrink-0"
                  >
                    Remove
                  </button>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {screenshotFile && screenshotFile.mimeType.startsWith('image/') && (
                <img
                  src={screenshotFile.content}
                  alt="Payment proof preview"
                  className="mt-2 max-h-36 rounded border border-slate-200 object-contain"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenPaymentModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Submitting...' : 'Submit Entry'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Generate Monthly Rent Invoices Modal (Admin / Accountant) */}
      <Dialog open={openGenerateModal} onOpenChange={setOpenGenerateModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate Monthly Rent Invoices</DialogTitle>
            <DialogDescription>
              Creates monthly rent bills for all active residents who have not yet been billed for the selected month. Existing invoices are safely skipped.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              generateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Billing Month</Label>
                <Input
                  type="month"
                  required
                  value={generateForm.billingMonth}
                  onChange={(e) =>
                    setGenerateForm({ ...generateForm, billingMonth: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Due Date (Optional)</Label>
                <Input
                  type="date"
                  value={generateForm.dueDate}
                  onChange={(e) => setGenerateForm({ ...generateForm, dueDate: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default Late Fee (INR)</Label>
                <Input
                  type="number"
                  min={0}
                  value={generateForm.defaultLateFee}
                  onChange={(e) =>
                    setGenerateForm({ ...generateForm, defaultLateFee: e.target.value })
                  }
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-[#082B59] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateForm.includeNoticePeriod}
                    onChange={(e) =>
                      setGenerateForm({
                        ...generateForm,
                        includeNoticePeriod: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Include notice-period residents
                </label>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Billing Notes (Optional)</Label>
              <Input
                value={generateForm.notes}
                onChange={(e) => setGenerateForm({ ...generateForm, notes: e.target.value })}
                placeholder="e.g. Monthly hostel rent + mess charges"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpenGenerateModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={generateMutation.isPending}>
                {generateMutation.isPending ? 'Generating...' : 'Generate Invoices'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Decrypted Screenshot Proof Review Modal */}
      <Dialog
        open={Boolean(viewScreenshotPayment)}
        onOpenChange={(o) => !o && setViewScreenshotPayment(null)}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Payment Screenshot Proof</DialogTitle>
            <DialogDescription>
              {viewScreenshotPayment?.residentId?.fullName
                ? `${viewScreenshotPayment.residentId.fullName} · `
                : ''}
              {viewScreenshotPayment ? formatINR(viewScreenshotPayment.amount) : ''} ·{' '}
              {viewScreenshotPayment?.mode}
              {viewScreenshotPayment?.utrRef ? ` · UTR ${viewScreenshotPayment.utrRef}` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {screenshotQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : screenshotQuery.isError ? (
              <div className="rounded border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                {screenshotQuery.error instanceof Error
                  ? screenshotQuery.error.message
                  : 'Unable to decrypt screenshot.'}
              </div>
            ) : screenshotQuery.data?.screenshot ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span className="font-mono">{screenshotQuery.data.screenshot.fileName}</span>
                  <span>
                    Status: <strong>{screenshotQuery.data.screenshot.verificationStatus}</strong>
                  </span>
                </div>
                {screenshotQuery.data.screenshot.mimeType.startsWith('image/') &&
                isSafeReceiptDataUrl(screenshotQuery.data.screenshot.content) ? (
                  <img
                    src={screenshotQuery.data.screenshot.content}
                    alt="Decrypted payment screenshot proof"
                    className="max-h-96 w-full rounded border border-slate-200 bg-slate-50 object-contain"
                  />
                ) : isSafeReceiptDataUrl(screenshotQuery.data.screenshot.content) ? (
                  <div className="rounded border border-slate-200 bg-slate-50 p-4 text-center">
                    <a
                      href={screenshotQuery.data.screenshot.content}
                      download={screenshotQuery.data.screenshot.fileName}
                      className="text-sm font-semibold text-[#1769D2] underline"
                    >
                      Download Attached PDF Receipt
                    </a>
                  </div>
                ) : (
                  <div className="rounded border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                    Unsupported receipt format.
                  </div>
                )}
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              {canApprove && viewScreenshotPayment?.verificationStatus === 'PENDING_APPROVAL' && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setRejectTarget(viewScreenshotPayment);
                      setRejectReason('');
                    }}
                  >
                    <XCircle className="h-4 w-4 text-red-600" />
                    Reject
                  </Button>
                  <Button
                    variant="emerald"
                    onClick={() => approveMutation.mutate(viewScreenshotPayment._id)}
                    disabled={approveMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Payment
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={() => setViewScreenshotPayment(null)}>
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reject Reason Modal */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Payment Entry</DialogTitle>
            <DialogDescription>
              Provide a clear reason so the resident or reception staff can resubmit with valid proof.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rejectTarget) return;
              rejectMutation.mutate({ id: rejectTarget._id, reason: rejectReason });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Rejection Reason</Label>
              <Input
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. UTR mismatch or blurry screenshot"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-50"
                disabled={rejectMutation.isPending}
              >
                Confirm Rejection
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Official Payment Receipt Dialog */}
      <Dialog open={Boolean(receiptPayment)} onOpenChange={(o) => !o && setReceiptPayment(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Official Payment Receipt</DialogTitle>
            <DialogDescription>
              Verified Hostel Fee Receipt · {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
            </DialogDescription>
          </DialogHeader>
          {receiptPayment && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E5EAF2] bg-[#F5F7FB] p-4 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#5E6C84]">Receipt Reference</span>
                  <span className="font-mono font-bold text-[#082B59]">
                    #{receiptPayment._id.slice(-8).toUpperCase()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6C84]">Resident</span>
                  <span className="font-semibold text-[#082B59]">
                    {receiptPayment.residentId?.fullName || 'Resident'} (
                    {receiptPayment.residentId?.residentCode || '—'})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6C84]">Payment Type</span>
                  <span className="font-semibold text-[#172B4D]">
                    {receiptPayment.paymentType.replaceAll('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6C84]">Payment Mode / UTR</span>
                  <span className="font-mono text-[#172B4D]">
                    {receiptPayment.mode}
                    {receiptPayment.utrRef ? ` · ${receiptPayment.utrRef}` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5E6C84]">Date</span>
                  <span className="tabular-nums text-[#172B4D]">
                    {formatDateShort(receiptPayment.paymentDate)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E5EAF2] pt-2.5 text-sm font-bold text-[#082B59]">
                  <span>Amount Verified</span>
                  <span className="tabular-nums text-[#16A36A]">
                    {formatINR(receiptPayment.amount)}
                  </span>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setReceiptPayment(null)}>
                  Close
                </Button>
                <Button variant="default" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PhonePeGatewayModal
        open={openPhonePeModal}
        onOpenChange={(open) => {
          setOpenPhonePeModal(open);
          if (!open) setPhonePeLookupOrderId(undefined);
        }}
        isResidentRole={isResidentRole}
        ownResident={ownResident}
        residents={residentsLookup.data?.items ?? []}
        openInvoices={(invoicesQuery.data?.items ?? []).filter(
          (inv) => inv.status !== 'PAID' && inv.balanceDue > 0
        )}
        initialOrderLookupId={phonePeLookupOrderId}
        initialPreset={phonePePreset}
      />
    </div>
  );
};
