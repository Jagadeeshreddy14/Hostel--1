import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatINR } from '../lib/utils';
import { Button } from './ui/button';
import { Input, Label, SelectField } from './ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

export interface PhonePeInvoiceOption {
  _id: string;
  billingMonth: string;
  balanceDue: number;
  residentId?: { _id: string; fullName: string; residentCode: string };
}

export interface PhonePeResidentOption {
  _id: string;
  fullName: string;
  residentCode: string;
  monthlyRent: number;
}

interface InitiateGatewayResponse {
  transaction: {
    _id: string;
    merchantTransactionId: string;
    amount: number;
    status: string;
  };
  gatewayMode:
    | 'PHONEPE_V2_SANDBOX'
    | 'PHONEPE_V2_PRODUCTION'
    | 'PHONEPE_LIVE_API'
    | 'PHONEPE_UPI_GATEWAY';
  environment?: 'sandbox' | 'production';
  payeeUpiId: string;
  payeeName: string;
  upiConfigured: boolean;
  upiIntentUrl: string;
  redirectUrl: string | null;
  gatewayNotice?: string | null;
  expiresInSeconds: number;
}

interface ConfirmGatewayResponse {
  transaction: {
    merchantTransactionId: string;
    utrRef: string;
    status: string;
  };
  payment: {
    _id: string;
    amount: number;
    utrRef: string;
    verificationStatus: string;
  };
}

interface VerifyV2Response {
  transaction: {
    merchantTransactionId: string;
    amount: number;
    utrRef?: string;
    status: string;
  };
  payment: {
    _id: string;
    amount: number;
    utrRef: string;
    verificationStatus: string;
  } | null;
  phonePeState: string;
}

interface GatewayConfigStatusResponse {
  mode: string;
  environment: 'sandbox' | 'production';
  v2Configured: boolean;
  v1Configured: boolean;
}

interface PhonePeGatewayModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isResidentRole: boolean;
  ownResident?: PhonePeResidentOption;
  residents: PhonePeResidentOption[];
  openInvoices: PhonePeInvoiceOption[];
  initialOrderLookupId?: string;
  initialPreset?: {
    residentId?: string;
    invoiceId?: string;
    amount?: number;
    paymentType?: 'MONTHLY_RENT' | 'PARTIAL' | 'ADVANCE' | 'SECURITY_DEPOSIT';
  };
}

function isSafeUpiIntent(url: string): boolean {
  return /^upi:\/\/pay\?/i.test(url);
}

function isSafePhonePeRedirect(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.phonepe.com') || parsed.hostname === 'phonepe.com')
    );
  } catch {
    return false;
  }
}

export const PhonePeGatewayModal: React.FC<PhonePeGatewayModalProps> = ({
  open,
  onOpenChange,
  isResidentRole,
  ownResident,
  residents,
  openInvoices,
  initialOrderLookupId,
  initialPreset,
}) => {
  const queryClient = useQueryClient();

  const [step, setStep] = useState<'CONFIGURE' | 'CHECKOUT' | 'RECEIPT'>('CONFIGURE');
  const [method, setMethod] = useState<'UPI_QR' | 'UPI_ID' | 'UPI_INTENT' | 'CARD' | 'NETBANKING'>(
    'UPI_QR'
  );
  const [residentId, setResidentId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('6500');
  const [paymentType, setPaymentType] = useState<
    'MONTHLY_RENT' | 'PARTIAL' | 'ADVANCE' | 'SECURITY_DEPOSIT'
  >('MONTHLY_RENT');
  const [payerVpa, setPayerVpa] = useState('');

  // Active Gateway Session
  const [sessionData, setSessionData] = useState<InitiateGatewayResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState(900);
  const [utrRef, setUtrRef] = useState('');
  const [notes, setNotes] = useState('');
  const [screenshot, setScreenshot] = useState<{
    fileName: string;
    mimeType: string;
    content: string;
  } | null>(null);
  const [receipt, setReceipt] = useState<ConfirmGatewayResponse | null>(null);

  const configStatusQuery = useQuery({
    queryKey: ['phonepe-config-status'],
    queryFn: () => apiGet<GatewayConfigStatusResponse>('/api/payments/phonepe/config-status'),
    enabled: open,
  });

  const verifyMutation = useMutation({
    mutationFn: (merchantTxnId: string) =>
      apiSend<VerifyV2Response>(
        `/api/payments/phonepe/verify/${encodeURIComponent(merchantTxnId)}`,
        'POST'
      ),
    onSuccess: (data) => {
      if (data.phonePeState === 'COMPLETED' && data.payment) {
        setReceipt({
          transaction: {
            merchantTransactionId: data.transaction.merchantTransactionId,
            utrRef: data.payment.utrRef || data.transaction.utrRef || data.transaction.merchantTransactionId,
            status: data.transaction.status,
          },
          payment: data.payment,
        });
        setStep('RECEIPT');
        toast.success('PhonePe payment verified and applied to your rent ledger.');
        void queryClient.invalidateQueries({ queryKey: ['payments'] });
        void queryClient.invalidateQueries({ queryKey: ['invoices'] });
        void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      } else if (data.phonePeState === 'FAILED') {
        toast.error('PhonePe reported this transaction as Failed.');
      } else {
        toast.message(`PhonePe status: ${data.phonePeState || 'PENDING'}. Complete payment in PhonePe PayPage then re-check.`);
      }
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Unable to verify PhonePe order status.'),
  });

  useEffect(() => {
    if (!open) return;
    setStep('CONFIGURE');
    setSessionData(null);
    setQrDataUrl('');
    setReceipt(null);
    setUtrRef('');
    setNotes('');
    setScreenshot(null);
    setPayerVpa('');
    const targetResidentId =
      initialPreset?.residentId || (isResidentRole && ownResident ? ownResident._id : '');
    setResidentId(targetResidentId);
    setInvoiceId(initialPreset?.invoiceId || '');
    setAmount(
      initialPreset?.amount
        ? String(initialPreset.amount)
        : isResidentRole && ownResident
        ? String(ownResident.monthlyRent || 6500)
        : '6500'
    );
    setPaymentType(initialPreset?.paymentType || 'MONTHLY_RENT');
  }, [open, initialPreset, isResidentRole, ownResident]);

  useEffect(() => {
    if (!open || !initialOrderLookupId) return;
    verifyMutation.mutate(initialOrderLookupId);
  }, [open, initialOrderLookupId]);

  useEffect(() => {
    if (step !== 'CHECKOUT') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (!sessionData?.upiIntentUrl) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(sessionData.upiIntentUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1F3A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [sessionData?.upiIntentUrl]);

  const filteredInvoices = useMemo(
    () =>
      openInvoices.filter(
        (inv) => !residentId || String(inv.residentId?._id || '') === residentId
      ),
    [openInvoices, residentId]
  );

  const initiateMutation = useMutation({
    mutationFn: () =>
      apiSend<InitiateGatewayResponse>('/api/payments/phonepe/initiate', 'POST', {
        residentId,
        invoiceId: invoiceId || undefined,
        amount: Number(amount),
        paymentType,
        method,
        payerVpa: payerVpa || undefined,
      }),
    onSuccess: (data) => {
      setSessionData(data);
      setSecondsLeft(data.expiresInSeconds || 900);
      setStep('CHECKOUT');
      toast.success('PhonePe gateway session initialized.');
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Unable to start PhonePe checkout.'),
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      apiSend<ConfirmGatewayResponse>('/api/payments/phonepe/confirm-upi', 'POST', {
        merchantTransactionId: sessionData!.transaction.merchantTransactionId,
        utrRef: utrRef.trim(),
        payerVpa: payerVpa.trim() || undefined,
        notes: notes.trim() || undefined,
        ...(screenshot ? { screenshot } : {}),
      }),
    onSuccess: (data) => {
      setReceipt(data);
      setStep('RECEIPT');
      toast.success('PhonePe payment submitted and queued for office verification.');
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Could not submit UTR confirmation.'),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setScreenshot(null);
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
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) {
        setScreenshot({ fileName: file.name, mimeType: file.type.toLowerCase(), content });
      }
    };
    reader.readAsDataURL(file);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        {/* Authentic PhonePe Deep Purple Checkout Header */}
        <div className="bg-[#5F259F] px-6 py-4 text-white">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-sm font-bold text-[#5F259F]">
                Pe
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  PhonePe Payment Gateway
                  {configStatusQuery.data?.v2Configured && (
                    <span className="ml-2 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      {configStatusQuery.data.environment === 'sandbox' ? 'Test Mode' : 'Live v2'}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-purple-100">
                  Sri Srinivasa Boys Hostel ·{' '}
                  {configStatusQuery.data?.v2Configured
                    ? `Standard Checkout v2 (${
                        configStatusQuery.data.environment === 'sandbox' ? 'Sandbox' : 'Production'
                      })`
                    : 'Verified Merchant UPI Checkout'}
                </DialogDescription>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-purple-100">Payable Amount</div>
              <div className="text-lg font-bold tabular-nums text-white">
                {formatINR(Number(amount || 0))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6">
          {step === 'CONFIGURE' && verifyMutation.isPending && initialOrderLookupId && (
            <div className="py-10 text-center space-y-2">
              <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#5F259F]" />
              <div className="text-sm font-semibold text-[#0B1F3A]">
                Verifying PhonePe Transaction Status...
              </div>
              <p className="text-xs font-mono text-slate-500">{initialOrderLookupId}</p>
            </div>
          )}
          {step === 'CONFIGURE' && !(verifyMutation.isPending && initialOrderLookupId) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                initiateMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label>Resident Account</Label>
                {isResidentRole ? (
                  <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-[#0B1F3A]">
                    {ownResident
                      ? `${ownResident.fullName} (${ownResident.residentCode})`
                      : 'Loading your resident profile...'}
                  </div>
                ) : (
                  <SelectField
                    required
                    value={residentId}
                    onChange={(e) => {
                      const r = residents.find((x) => x._id === e.target.value);
                      setResidentId(e.target.value);
                      setInvoiceId('');
                      if (r) setAmount(String(r.monthlyRent || 6500));
                    }}
                  >
                    <option value="">Select active resident...</option>
                    {residents.map((r) => (
                      <option key={r._id} value={r._id}>
                        {r.fullName} ({r.residentCode})
                      </option>
                    ))}
                  </SelectField>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Apply to Rent Invoice</Label>
                  <SelectField
                    value={invoiceId}
                    onChange={(e) => {
                      const inv = filteredInvoices.find((x) => x._id === e.target.value);
                      setInvoiceId(e.target.value);
                      if (inv) setAmount(String(inv.balanceDue));
                    }}
                  >
                    <option value="">Auto-apply / Direct Rent</option>
                    {filteredInvoices.map((inv) => (
                      <option key={inv._id} value={inv._id}>
                        {inv.billingMonth} · Balance {formatINR(inv.balanceDue)}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="space-y-1.5">
                  <Label>Payment Category</Label>
                  <SelectField
                    value={paymentType}
                    onChange={(e) =>
                      setPaymentType(
                        e.target.value as
                          | 'MONTHLY_RENT'
                          | 'PARTIAL'
                          | 'ADVANCE'
                          | 'SECURITY_DEPOSIT'
                      )
                    }
                  >
                    <option value="MONTHLY_RENT">Monthly Rent</option>
                    <option value="PARTIAL">Partial Payment</option>
                    <option value="ADVANCE">Advance Rent</option>
                    <option value="SECURITY_DEPOSIT">Security Deposit</option>
                  </SelectField>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Amount (INR)</Label>
                <Input
                  type="number"
                  required
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Choose PhonePe Payment Method</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { key: 'UPI_QR', label: 'UPI QR', icon: QrCode },
                    { key: 'UPI_ID', label: 'UPI ID', icon: Smartphone },
                    { key: 'CARD', label: 'Card', icon: CreditCard },
                    { key: 'NETBANKING', label: 'NetBank', icon: Landmark },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = method === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setMethod(
                            item.key as 'UPI_QR' | 'UPI_ID' | 'CARD' | 'NETBANKING'
                          )
                        }
                        className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#5F259F] bg-purple-50 text-[#5F259F]'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === 'UPI_ID' && (
                <div className="space-y-1.5">
                  <Label>Your PhonePe / UPI VPA</Label>
                  <Input
                    required
                    value={payerVpa}
                    onChange={(e) => setPayerVpa(e.target.value)}
                    placeholder="e.g. 9876543210@ybl or name@okaxis"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={initiateMutation.isPending || !residentId}
                  className="bg-[#5F259F] text-white hover:bg-[#4B1D7E]"
                >
                  {initiateMutation.isPending ? 'Creating Session...' : 'Proceed to PhonePe Checkout'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>
          )}

          {step === 'CHECKOUT' && sessionData && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <span className="text-slate-500">Order Ref: </span>
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {sessionData.transaction.merchantTransactionId}
                  </span>
                </div>
                <span className="font-mono font-semibold text-amber-700 tabular-nums">
                  Expires {mins}:{secs}
                </span>
              </div>

              {sessionData.gatewayNotice && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {sessionData.gatewayNotice}
                </div>
              )}

              {sessionData.redirectUrl && isSafePhonePeRedirect(sessionData.redirectUrl) && (
                <div className="rounded-md border border-purple-200 bg-purple-50 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[#0B1F3A]">
                      <div className="font-semibold">
                        {sessionData.gatewayMode === 'PHONEPE_V2_SANDBOX'
                          ? 'PhonePe Test Mode (Sandbox) Hosted Checkout Ready'
                          : 'PhonePe Hosted Checkout Ready'}
                      </div>
                      <div className="text-slate-600">
                        Complete payment on PhonePe PayPage, then verify status below.
                      </div>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      className="bg-[#5F259F] text-white hover:bg-[#4B1D7E] whitespace-nowrap shrink-0"
                    >
                      <a href={sessionData.redirectUrl} target="_blank" rel="noopener noreferrer">
                        Open PhonePe PayPage
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                  <div className="flex items-center justify-between border-t border-purple-200/70 pt-2">
                    <span className="text-[11px] text-slate-600">
                      Finished paying in the PhonePe tab?
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={verifyMutation.isPending}
                      onClick={() =>
                        verifyMutation.mutate(sessionData.transaction.merchantTransactionId)
                      }
                      className="border-[#5F259F] text-[#5F259F] hover:bg-white"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${verifyMutation.isPending ? 'animate-spin' : ''}`}
                      />
                      {verifyMutation.isPending ? 'Checking...' : 'Verify Status with PhonePe'}
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
                <div className="sm:col-span-5 flex flex-col items-center rounded-lg border border-slate-200 bg-white p-4">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="PhonePe UPI Payment QR Code"
                      className="h-44 w-44 rounded border border-slate-100"
                    />
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center rounded border border-slate-200 bg-slate-50">
                      <QrCode className="h-12 w-12 text-slate-400" />
                    </div>
                  )}
                  <p className="mt-2 text-[11px] font-medium text-slate-600 text-center">
                    Scan with PhonePe, GPay, or Paytm
                  </p>
                </div>

                <div className="sm:col-span-7 space-y-3 text-xs">
                  <div className="rounded-md border border-slate-200 p-3 space-y-1.5">
                    <div className="text-slate-500">Payee Merchant UPI ID</div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#0B1F3A] break-all">
                        {sessionData.payeeUpiId}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(sessionData.payeeUpiId);
                          toast.success('UPI ID copied');
                        }}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="text-slate-500">{sessionData.payeeName}</div>
                  </div>

                  {isSafeUpiIntent(sessionData.upiIntentUrl) && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="w-full border-[#5F259F] text-[#5F259F] hover:bg-purple-50"
                    >
                      <a href={sessionData.upiIntentUrl}>
                        <Smartphone className="h-3.5 w-3.5" />
                        Launch PhonePe / UPI App on This Device
                      </a>
                    </Button>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      confirmMutation.mutate();
                    }}
                    className="space-y-2.5 border-t border-slate-200 pt-3"
                  >
                    <div className="space-y-1">
                      <Label>12-Digit PhonePe UTR / Transaction Ref *</Label>
                      <Input
                        required
                        minLength={4}
                        value={utrRef}
                        onChange={(e) => setUtrRef(e.target.value)}
                        placeholder="e.g. T261215104523890123"
                        className="font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Attach PhonePe Screenshot Proof (Optional)</Label>
                      <label className="flex cursor-pointer items-center justify-between rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600 hover:border-[#5F259F]">
                        <span className="flex items-center gap-2 truncate">
                          <Upload className="h-3.5 w-3.5 text-[#5F259F] shrink-0" />
                          <span className="truncate">
                            {screenshot ? screenshot.fileName : 'Upload PhonePe receipt screenshot...'}
                          </span>
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button type="button" variant="outline" size="sm" onClick={() => setStep('CONFIGURE')}>
                        Back
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={confirmMutation.isPending}
                        className="bg-[#059669] text-white hover:bg-[#047857]"
                      >
                        {confirmMutation.isPending ? 'Recording...' : 'Confirm & Submit UTR'}
                      </Button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {step === 'RECEIPT' && receipt && (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 text-[#059669] shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="text-sm font-bold text-[#0B1F3A]">
                    {receipt.payment.verificationStatus === 'VERIFIED_APPROVED'
                      ? 'PhonePe Payment Verified & Applied to Rent Ledger'
                      : 'PhonePe Payment Submitted for Office Verification'}
                  </div>
                  <p className="text-slate-700">
                    {receipt.payment.verificationStatus === 'VERIFIED_APPROVED'
                      ? 'Confirmed directly by PhonePe Gateway. Your invoice balance and rent ledger have been updated automatically.'
                      : 'Your UTR reference and encrypted proof have been attached to your rent ledger. Your hostel administrator or accountant will verify and credit your invoice.'}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-200 rounded-md border border-slate-200 px-4 text-xs">
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-500">Gateway Order ID</span>
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {receipt.transaction.merchantTransactionId}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-500">UTR Reference</span>
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {receipt.payment.utrRef}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-bold tabular-nums text-[#0B1F3A]">
                    {formatINR(receipt.payment.amount)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-slate-500">Verification Status</span>
                  <span
                    className={`font-semibold ${
                      receipt.payment.verificationStatus === 'VERIFIED_APPROVED'
                        ? 'text-[#059669]'
                        : 'text-amber-700'
                    }`}
                  >
                    {receipt.payment.verificationStatus.replaceAll('_', ' ')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                  Secured &amp; Audited
                </span>
                <Button variant="emerald" onClick={() => onOpenChange(false)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
