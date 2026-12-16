import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Copy, CreditCard, ImagePlus, Lock, QrCode, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { readImageAsDataUrl } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, TextareaField } from '../components/ui/input';
import { Skeleton } from '../components/ui/table';

interface GatewayConfigStatus {
  mode: string;
  environment: 'sandbox' | 'production';
  v2Configured: boolean;
  v1Configured: boolean;
  clientVersion: string | null;
}

interface PaymentSettingsResponse {
  isMaskedAccount: boolean;
  paymentSettings: {
    upiId: string;
    accountHolder: string;
    bankDetails: {
      bankName: string;
      accountNumber: string;
      ifsc: string;
      branch: string;
    };
    qrImage: string;
    acceptedPaymentMethods: Array<'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CARD'>;
    paymentInstructions: string;
    requireVerificationBeforeCompletion: boolean;
  };
}

const ALL_METHODS: Array<{ key: 'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CARD'; label: string }> = [
  { key: 'UPI', label: 'UPI / QR Transfer' },
  { key: 'BANK_TRANSFER', label: 'NEFT / IMPS Bank Transfer' },
  { key: 'CASH', label: 'Cash at Reception' },
  { key: 'CARD', label: 'Debit / Credit Card' },
];

export const PaymentSettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';
  const canConfigure = !isResidentRole && hasPermission('hostel:configure');

  const settingsQuery = useQuery({
    queryKey: ['payment-settings'],
    queryFn: () => apiGet<PaymentSettingsResponse>('/api/payment-settings'),
  });

  const phonePeStatusQuery = useQuery({
    queryKey: ['phonepe-config-status'],
    queryFn: () => apiGet<GatewayConfigStatus>('/api/payments/phonepe/config-status'),
    enabled: !isResidentRole,
  });

  const [form, setForm] = useState({
    upiId: '',
    accountHolder: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    branch: '',
    qrImage: '',
    acceptedPaymentMethods: ['UPI', 'BANK_TRANSFER', 'CASH'] as Array<
      'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CARD'
    >,
    paymentInstructions: '',
  });

  useEffect(() => {
    const ps = settingsQuery.data?.paymentSettings;
    if (!ps) return;
    setForm({
      upiId: ps.upiId || '',
      accountHolder: ps.accountHolder || '',
      bankName: ps.bankDetails?.bankName || '',
      accountNumber: ps.bankDetails?.accountNumber || '',
      ifsc: ps.bankDetails?.ifsc || '',
      branch: ps.bankDetails?.branch || '',
      qrImage: ps.qrImage || '',
      acceptedPaymentMethods: ps.acceptedPaymentMethods || ['UPI', 'BANK_TRANSFER', 'CASH'],
      paymentInstructions: ps.paymentInstructions || '',
    });
  }, [settingsQuery.data?.paymentSettings]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiSend('/api/payment-settings', 'PATCH', {
        upiId: form.upiId,
        accountHolder: form.accountHolder,
        bankDetails: {
          bankName: form.bankName,
          accountNumber: form.accountNumber,
          ifsc: form.ifsc,
          branch: form.branch,
        },
        qrImage: form.qrImage,
        acceptedPaymentMethods: form.acceptedPaymentMethods,
        paymentInstructions: form.paymentInstructions,
      }),
    onSuccess: () => {
      toast.success('Payment settings updated and audited.');
      void queryClient.invalidateQueries({ queryKey: ['payment-settings'] });
      void queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update payment settings.'),
  });

  const handleQrUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setForm((prev) => ({ ...prev, qrImage: dataUrl }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid QR image.');
    }
  };

  const toggleMethod = (method: 'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CARD') => {
    if (!canConfigure) return;
    setForm((prev) => {
      const exists = prev.acceptedPaymentMethods.includes(method);
      const next = exists
        ? prev.acceptedPaymentMethods.filter((m) => m !== method)
        : [...prev.acceptedPaymentMethods, method];
      return {
        ...prev,
        acceptedPaymentMethods: next.length > 0 ? next : prev.acceptedPaymentMethods,
      };
    });
  };

  if (settingsQuery.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (isResidentRole) {
    const ps = settingsQuery.data?.paymentSettings;
    const methodLabels = (ps?.acceptedPaymentMethods || ['UPI', 'BANK_TRANSFER', 'CASH']).map(
      (key) => ALL_METHODS.find((m) => m.key === key)?.label || key
    );

    return (
      <div className="space-y-6 max-w-3xl">
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#0B1F3A]">
                <QrCode className="h-4 w-4 text-[#059669]" />
                <CardTitle>Hostel Rent Payment Details</CardTitle>
              </div>
              <CardDescription>
                Scan the official QR code or pay using the UPI ID below, then submit your UTR receipt.
              </CardDescription>
            </div>
            <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/payments">Submit Rent Payment</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="flex h-36 w-36 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                {ps?.qrImage ? (
                  <img src={ps.qrImage} alt="Hostel UPI QR Code" className="h-full w-full object-contain" />
                ) : (
                  <QrCode className="h-10 w-10 text-slate-400" />
                )}
              </div>
              <div className="space-y-3 text-sm min-w-0 flex-1">
                <div>
                  <p className="text-xs text-slate-500">Account Holder</p>
                  <p className="font-semibold text-[#0B1F3A]">
                    {ps?.accountHolder || user?.hostelName || 'Sri Srinivasa Boys Hostel'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Official UPI ID</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#0B1F3A] break-all">
                      {ps?.upiId || 'Ask hostel office for UPI ID'}
                    </span>
                    {ps?.upiId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard?.writeText(ps.upiId);
                          toast.success('UPI ID copied.');
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </Button>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Accepted Payment Modes</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                    {methodLabels.join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            {ps?.bankDetails?.bankName && (
              <div className="border-t border-slate-200 pt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <p className="text-slate-500">Bank Name</p>
                  <p className="mt-0.5 font-medium text-[#0B1F3A]">{ps.bankDetails.bankName}</p>
                </div>
                {ps.bankDetails.ifsc && (
                  <div>
                    <p className="text-slate-500">IFSC Code</p>
                    <p className="mt-0.5 font-mono font-medium text-[#0B1F3A]">{ps.bankDetails.ifsc}</p>
                  </div>
                )}
                {ps.bankDetails.branch && (
                  <div>
                    <p className="text-slate-500">Branch</p>
                    <p className="mt-0.5 font-medium text-[#0B1F3A]">{ps.bankDetails.branch}</p>
                  </div>
                )}
              </div>
            )}

            {ps?.paymentInstructions && (
              <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-[#0B1F3A]">Instructions: </span>
                {ps.paymentInstructions}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start gap-3 rounded-md border border-slate-200 bg-white p-4 text-xs text-slate-700">
        <Lock className="h-4 w-4 shrink-0 text-[#059669] mt-0.5" />
        <div>
          <strong>Verification &amp; Banking Security:</strong> Resident-submitted UPI screenshots and UTR references always remain <span className="font-mono">PENDING_APPROVAL</span> until explicitly verified by Admin or Accountant. Full bank account numbers are masked for non-authorized roles.
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#0B1F3A]">
              <Smartphone className="h-4 w-4 text-[#5F259F]" />
              <CardTitle>PhonePe Standard Checkout v2 Status</CardTitle>
            </div>
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                phonePeStatusQuery.data?.v2Configured
                  ? 'bg-emerald-50 text-[#059669]'
                  : 'bg-purple-50 text-[#5F259F]'
              }`}
            >
              {phonePeStatusQuery.data?.v2Configured
                ? phonePeStatusQuery.data.environment === 'sandbox'
                  ? 'Test Mode (Sandbox) Active'
                  : 'Live Production Active'
                : 'UPI QR Fallback Mode'}
            </span>
          </div>
          <CardDescription>
            Server-side OAuth integration using your PhonePe Client ID and Client Secret from environment secrets.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 space-y-2">
          <p>
            To enable PhonePe hosted Sandbox/Test checkout, add these server secrets in{' '}
            <strong className="text-[#0B1F3A]">Settings → Secrets</strong> (never stored in browser code):{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[#0B1F3A]">
              PHONEPE_ENV=sandbox
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[#0B1F3A]">
              PHONEPE_CLIENT_ID
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[#0B1F3A]">
              PHONEPE_CLIENT_SECRET
            </code>
            , and{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[#0B1F3A]">
              PHONEPE_CLIENT_VERSION=1
            </code>
            .
          </p>
        </CardContent>
      </Card>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="space-y-6"
      >
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#0B1F3A]">
              <QrCode className="h-4 w-4 text-[#059669]" />
              <CardTitle>UPI Collection &amp; QR Code</CardTitle>
            </div>
            <CardDescription>
              Displayed to residents and receptionists for hostel fee collection.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Hostel UPI ID</Label>
                <Input
                  disabled={!canConfigure}
                  placeholder="srisrinivasahostel@icici"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Account Holder Name</Label>
                <Input
                  disabled={!canConfigure}
                  placeholder="Sri Srinivasa Boys Hostel"
                  value={form.accountHolder}
                  onChange={(e) => setForm({ ...form, accountHolder: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Official UPI QR Code Image</Label>
              <div className="flex items-center gap-4">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                  {form.qrImage ? (
                    <img src={form.qrImage} alt="UPI QR Code" className="h-full w-full object-contain" />
                  ) : (
                    <QrCode className="h-8 w-8 text-slate-400" />
                  )}
                </div>
                {canConfigure && (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
                    <span>Upload UPI QR Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleQrUpload(e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#0B1F3A]">
              <CreditCard className="h-4 w-4 text-[#059669]" />
              <CardTitle>Bank Account &amp; Accepted Payment Modes</CardTitle>
            </div>
            <CardDescription>
              {settingsQuery.data?.isMaskedAccount
                ? 'Account number is masked for your role.'
                : 'Restricted to authorized administrators.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Bank Name</Label>
                <Input
                  disabled={!canConfigure}
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  placeholder="State Bank of India"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bank Account Number</Label>
                <Input
                  disabled={!canConfigure}
                  value={form.accountNumber}
                  onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>IFSC Code</Label>
                <Input
                  disabled={!canConfigure}
                  value={form.ifsc}
                  onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase() })}
                  className="font-mono"
                  placeholder="SBIN0001234"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Branch</Label>
                <Input
                  disabled={!canConfigure}
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  placeholder="Dilsukhnagar, Hyderabad"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-4">
              <Label>Accepted Payment Methods</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ALL_METHODS.map((m) => (
                  <label
                    key={m.key}
                    className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <input
                      type="checkbox"
                      disabled={!canConfigure}
                      checked={form.acceptedPaymentMethods.includes(m.key)}
                      onChange={() => toggleMethod(m.key)}
                      className="accent-[#059669]"
                    />
                    <span>{m.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Payment Instructions</Label>
              <TextareaField
                disabled={!canConfigure}
                value={form.paymentInstructions}
                onChange={(e) => setForm({ ...form, paymentInstructions: e.target.value })}
              />
            </div>

            {canConfigure && (
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="emerald" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? 'Saving...' : 'Save Payment Settings'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
};
