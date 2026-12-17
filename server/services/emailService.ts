export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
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

function buildRawMimeMessage(from: string, to: string, subject: string, html: string): string {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    '',
    html,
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
  const raw = buildRawMimeMessage(from, input.to, input.subject, input.html);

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
