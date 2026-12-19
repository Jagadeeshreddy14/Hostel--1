export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  sent: boolean;
  provider: string;
  messageId?: string;
  reason?: string;
}

async function getGmailAccessToken(): Promise<string> {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Missing GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, or GMAIL_REFRESH_TOKEN');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail OAuth token error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Gmail OAuth response missing access_token');
  }
  return data.access_token;
}

function wrapEmailHtml(subject: string, bodyHtml: string): string {
  if (/<!doctype\s+html/i.test(bodyHtml)) {
    return bodyHtml;
  }
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:24px;background:#F8F9F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#202B33;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E9ECE8;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:#172B3A;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:16px;font-weight:700;">Sri Srinivasa Boys Hostel</div>
        <div style="font-size:12px;color:#C7A77B;margin-top:4px;">${subject}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:14px;line-height:1.6;color:#202B33;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="background:#F8F9F7;padding:14px 24px;border-top:1px solid #E9ECE8;font-size:12px;color:#64748b;">
        Automated notification from Sri Srinivasa Boys Hostel.
        <div style="margin-top:8px;">
          <a href="https://median.co/share/xlmwajp#apk" style="color:#172B3A;font-weight:600;text-decoration:underline;">
            Download Mobile App (Android APK)
          </a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildRawMimeMessage(
  from: string,
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): string {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    wrapEmailHtml(subject, html),
  ];
  return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url');
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const provider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const from = process.env.EMAIL_FROM?.trim();

  if (!provider) {
    return { sent: false, provider: 'none', reason: 'EMAIL_PROVIDER is not configured' };
  }

  if (provider !== 'gmail') {
    return { sent: false, provider, reason: `Unsupported EMAIL_PROVIDER: ${provider}` };
  }

  if (!from) {
    throw new Error('EMAIL_FROM is required when EMAIL_PROVIDER=gmail');
  }

  const accessToken = await getGmailAccessToken();
  const raw = buildRawMimeMessage(from, input.to, input.subject, input.html, input.replyTo);

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail API send error (${res.status}): ${errText}`);
  }

  const result = (await res.json()) as { id?: string };
  return {
    sent: true,
    provider: 'gmail',
    messageId: result.id,
  };
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  residentName: string;
  amount: number;
  receiptNumber: string;
  paymentMethod?: string;
  paidAt?: Date | string;
}): Promise<SendEmailResult> {
  const dateStr = new Date(params.paidAt || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return sendEmail({
    to: params.to,
    subject: `Payment Receipt #${params.receiptNumber} — Sri Srinivasa Boys Hostel`,
    html: `<p>Hello <strong>${params.residentName}</strong>,</p>
      <p>Thank you! Your hostel rent payment has been received.</p>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:#F8F9F7;border:1px solid #E9ECE8;border-radius:8px;padding:16px;font-size:14px;">
        <tr><td style="padding:6px 0;color:#64748b;">Receipt Number</td><td style="padding:6px 0;font-weight:700;color:#172B3A;">#${params.receiptNumber}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Amount Paid</td><td style="padding:6px 0;font-weight:700;color:#059669;">₹${params.amount.toLocaleString('en-IN')}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Payment Method</td><td style="padding:6px 0;color:#172B3A;">${params.paymentMethod || 'UPI / Bank'}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;">Payment Date</td><td style="padding:6px 0;color:#172B3A;">${dateStr}</td></tr>
      </table>
      <p style="font-size:12px;color:#64748b;">Please keep this receipt for your records.</p>`,
  });
}
