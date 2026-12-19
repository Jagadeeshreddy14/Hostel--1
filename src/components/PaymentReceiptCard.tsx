import React, { useState } from 'react';
import { CheckCircle2, Mail, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';

interface PaymentReceiptCardProps {
  receiptNumber: string;
  residentName: string;
  residentPhone?: string;
  residentEmail?: string;
  roomNumber?: string;
  bedNumber?: string;
  amount: number;
  paymentMethod?: string;
  paidAt?: string | Date;
  hostelName?: string;
}

export const PaymentReceiptCard: React.FC<PaymentReceiptCardProps> = ({
  receiptNumber,
  residentName,
  residentPhone,
  residentEmail,
  roomNumber,
  bedNumber,
  amount,
  paymentMethod = 'UPI / Bank',
  paidAt,
  hostelName = 'Sri Srinivasa Boys Hostel',
}) => {
  const { accessToken } = useAuth();
  const [sending, setSending] = useState(false);

  const dateLabel = new Date(paidAt || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleSendEmail = async () => {
    if (!residentEmail) {
      toast.error('Resident email is not available.');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/payments/receipt-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          to: residentEmail,
          residentName,
          amount,
          receiptNumber,
          paymentMethod,
          paidAt,
        }),
      });
      if (!res.ok) throw new Error('Failed to send receipt email.');
      toast.success(`Receipt #${receiptNumber} emailed to ${residentEmail}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to send receipt email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="bg-[#172B3A] px-6 py-4 text-white flex items-center justify-between">
        <div>
          <div className="text-sm font-bold">{hostelName}</div>
          <div className="text-[11px] text-[#C7A77B]">Official Rent Receipt</div>
        </div>
        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
      </div>

      <div className="p-6 space-y-3 text-sm">
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="text-slate-500">Receipt No.</span>
          <span className="font-semibold text-[#172B3A]">#{receiptNumber}</span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="text-slate-500">Resident</span>
          <span className="font-semibold text-[#172B3A]">{residentName}</span>
        </div>
        {residentPhone && (
          <div className="flex justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500">Mobile</span>
            <span className="text-slate-800">{residentPhone}</span>
          </div>
        )}
        {(roomNumber || bedNumber) && (
          <div className="flex justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500">Room / Bed</span>
            <span className="font-semibold text-[#172B3A]">
              {roomNumber ? `Room ${roomNumber}` : ''}
              {roomNumber && bedNumber ? ' · ' : ''}
              {bedNumber ? `Bed ${bedNumber}` : ''}
            </span>
          </div>
        )}
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="text-slate-500">Amount Paid</span>
          <span className="text-base font-bold text-emerald-700">
            ₹{amount.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-2">
          <span className="text-slate-500">Payment Method</span>
          <span className="text-slate-800">{paymentMethod}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Date</span>
          <span className="text-slate-800">{dateLabel}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Printer className="h-3.5 w-3.5" />
          Print / PDF
        </button>
        {residentEmail && (
          <button
            type="button"
            disabled={sending}
            onClick={handleSendEmail}
            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#172B3A] text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <Mail className="h-3.5 w-3.5" />
            {sending ? 'Sending...' : 'Email Receipt'}
          </button>
        )}
      </div>
    </div>
  );
};
