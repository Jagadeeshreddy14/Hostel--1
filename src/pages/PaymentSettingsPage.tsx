import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, ImagePlus, Lock, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { readImageAsDataUrl } from '../lib/utils';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, TextareaField } from '../components/ui/input';
import { Skeleton } from '../components/ui/table';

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
  const { hasPermission } = useAuth();
  const canConfigure = hasPermission('hostel:configure');

  const settingsQuery = useQuery({
    queryKey: ['payment-settings'],
    queryFn: () => apiGet<PaymentSettingsResponse>('/api/payment-settings'),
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

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-start gap-3 rounded-md border border-slate-200 bg-white p-4 text-xs text-slate-700">
        <Lock className="h-4 w-4 shrink-0 text-[#059669] mt-0.5" />
        <div>
          <strong>Verification &amp; Banking Security:</strong> Resident-submitted UPI screenshots and UTR references always remain <span className="font-mono">PENDING_APPROVAL</span> until explicitly verified by Admin or Accountant. Full bank account numbers are masked for non-authorized roles.
        </div>
      </div>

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
