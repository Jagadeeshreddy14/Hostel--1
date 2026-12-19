import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface UpiQrPaymentProps {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}

export const UpiQrPayment: React.FC<UpiQrPaymentProps> = ({
  upiId,
  payeeName,
  amount,
  note = 'Hostel Rent Payment',
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!upiId || amount <= 0) {
      setQrDataUrl('');
      return;
    }

    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      payeeName
    )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;

    QRCode.toDataURL(upiUri, { width: 220, margin: 2 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [upiId, payeeName, amount, note]);

  if (!qrDataUrl) return null;

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 text-center shadow-xs">
      <img src={qrDataUrl} alt="UPI Payment QR Code" className="h-44 w-44 rounded-lg" />
      <p className="mt-2 text-xs font-semibold text-slate-800">
        Scan &amp; Pay ₹{amount.toLocaleString('en-IN')}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500">UPI ID: {upiId}</p>
    </div>
  );
};
