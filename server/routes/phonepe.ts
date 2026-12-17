import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Hostel,
  Notification,
  Payment,
  PaymentGatewayTransaction,
  PaymentSettings,
  ProtectedDocument,
  RentInvoice,
  Resident,
  User,
} from '../models/index.ts';
import { runInTransaction } from '../db/connection.ts';
import { requireDatabase } from '../middleware/requireDb.ts';
import {
  requireAuth,
  requirePermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import { validateBody } from '../middleware/validate.ts';
import { recordAuditLog } from '../services/audit.ts';
import { encryptDocumentContent } from '../services/documentCrypto.ts';
import { resolveResidentSelfId } from '../services/roomOccupancy.ts';

const router = Router();

const ALLOWED_PHONEPE_HOSTS = new Set([
  'api.phonepe.com',
  'api-preprod.phonepe.com',
]);

const ALLOWED_SCREENSHOT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MERCHANT_TXN_ID_REGEX = /^[A-Za-z0-9_-]{6,80}$/;

type PhonePeEnvironment = 'sandbox' | 'production';

interface CachedV2Token {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

let cachedV2Token: CachedV2Token | null = null;

function getPhonePeEnvironment(): PhonePeEnvironment {
  const raw = (process.env.PHONEPE_ENV ?? 'sandbox').trim().toLowerCase();
  return raw === 'production' || raw === 'prod' ? 'production' : 'sandbox';
}

function getPhonePeV2Endpoints(env: PhonePeEnvironment) {
  if (env === 'production') {
    return {
      oauthUrl: 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token',
      payUrl: 'https://api.phonepe.com/apis/pg/checkout/v2/pay',
      statusBaseUrl: 'https://api.phonepe.com/apis/pg/checkout/v2/order',
    };
  }
  return {
    oauthUrl: 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token',
    payUrl: 'https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/pay',
    statusBaseUrl: 'https://api-preprod.phonepe.com/apis/pg-sandbox/checkout/v2/order',
  };
}

function getPhonePeV2Credentials() {
  const clientId = (process.env.PHONEPE_CLIENT_ID ?? '').trim();
  const clientSecret = (process.env.PHONEPE_CLIENT_SECRET ?? '').trim();
  const clientVersion = (process.env.PHONEPE_CLIENT_VERSION ?? '1').trim() || '1';
  const env = getPhonePeEnvironment();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    clientVersion,
    env,
  };
}

async function fetchPhonePeV2AccessToken(forceRefresh = false): Promise<string | null> {
  const creds = getPhonePeV2Credentials();
  if (!creds.configured) return null;

  const cacheKey = `${creds.env}:${creds.clientId}:${creds.clientVersion}`;
  if (
    !forceRefresh &&
    cachedV2Token &&
    cachedV2Token.cacheKey === cacheKey &&
    cachedV2Token.expiresAtMs - 60_000 > Date.now()
  ) {
    return cachedV2Token.accessToken;
  }

  const { oauthUrl } = getPhonePeV2Endpoints(creds.env);
  const bodyParams = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    client_version: creds.clientVersion,
    grant_type: 'client_credentials',
  });

  const tokenRes = await fetch(oauthUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: bodyParams.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!tokenRes.ok) {
    cachedV2Token = null;
    throw new Error(`PhonePe OAuth token request failed (${tokenRes.status})`);
  }

  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    expires_at?: number;
  };
  if (!tokenJson.access_token) {
    throw new Error('PhonePe OAuth response missing access_token');
  }

  // PhonePe expires_at may be epoch seconds or milliseconds
  const rawExp = Number(tokenJson.expires_at || 0);
  const expiresAtMs =
    rawExp > 1e12 ? rawExp : rawExp > 1e9 ? rawExp * 1000 : Date.now() + 15 * 60 * 1000;

  cachedV2Token = {
    cacheKey,
    accessToken: tokenJson.access_token,
    expiresAtMs,
  };
  return cachedV2Token.accessToken;
}

function getAllowedPhonePeBaseUrl(): string | null {
  const raw = (
    process.env.PHONEPE_API_BASE_URL ?? 'https://api-preprod.phonepe.com/apis/pg-sandbox'
  ).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !ALLOWED_PHONEPE_HOSTS.has(parsed.hostname)) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function resolveSafeAppOrigin(req: AuthenticatedRequest): string | null {
  const candidates: string[] = [];
  const envAppUrl = (process.env.APP_URL ?? '').trim();
  if (envAppUrl && envAppUrl !== 'MY_APP_URL') {
    candidates.push(envAppUrl);
  }
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader) {
    candidates.push(originHeader);
  }
  const hostHeader = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : req.get('host');
  const protoHeader = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim()
    : req.protocol;
  if (hostHeader && (protoHeader === 'http' || protoHeader === 'https')) {
    candidates.push(`${protoHeader}://${hostHeader}`);
  }

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function buildPhonePeVerifyHeader(
  base64Payload: string,
  apiEndpoint: string,
  saltKey: string,
  saltIndex: string
) {
  const hash = crypto
    .createHash('sha256')
    .update(base64Payload + apiEndpoint + saltKey, 'utf8')
    .digest('hex');
  return `${hash}###${saltIndex}`;
}

function buildUpiIntentUri(params: {
  upiId: string;
  payeeName: string;
  merchantTransactionId: string;
  amount: number;
  note: string;
}) {
  const qp = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    tr: params.merchantTransactionId,
    tn: params.note,
    am: params.amount.toFixed(2),
    cu: 'INR',
  });
  return `upi://pay?${qp.toString()}`;
}

async function resolveResidentPortalUserId(
  organizationId: string,
  residentId: mongoose.Types.ObjectId | string
): Promise<mongoose.Types.ObjectId | null> {
  const resident = await Resident.findById(residentId).select('mobile email').lean();
  if (!resident) return null;
  const clauses: Array<Record<string, unknown>> = [];
  if (resident.mobile) clauses.push({ phone: resident.mobile });
  if (resident.email) clauses.push({ email: String(resident.email).toLowerCase() });
  if (clauses.length === 0) return null;
  const user = await User.findOne({
    organizationId,
    role: 'RESIDENT',
    isActive: true,
    $or: clauses,
  })
    .select('_id')
    .lean();
  return user?._id ? new mongoose.Types.ObjectId(String(user._id)) : null;
}

async function completeVerifiedGatewayTransaction(
  txId: mongoose.Types.ObjectId | string,
  details: {
    providerOrderId?: string;
    providerReferenceId?: string;
    utrRef?: string;
    noteLabel: string;
    notificationMessage: string;
    auditAction: string;
  }
) {
  return runInTransaction(async (session) => {
    const tx = await PaymentGatewayTransaction.findById(txId).session(session);
    if (!tx) return null;
    if (tx.status === 'COMPLETED' && tx.paymentId) {
      const existingPay = await Payment.findById(tx.paymentId).session(session).lean();
      return { transaction: tx.toObject(), payment: existingPay, alreadyCompleted: true };
    }

    tx.status = 'COMPLETED';
    tx.checksumVerified = true;
    tx.completedAt = new Date();
    if (details.providerOrderId) tx.providerOrderId = details.providerOrderId;
    if (details.providerReferenceId) tx.providerReferenceId = details.providerReferenceId;
    if (details.utrRef) tx.utrRef = details.utrRef;

    let payment = tx.paymentId ? await Payment.findById(tx.paymentId).session(session) : null;
    const modeMap: Record<string, 'UPI' | 'CARD' | 'BANK_TRANSFER'> = {
      UPI_QR: 'UPI',
      UPI_ID: 'UPI',
      UPI_INTENT: 'UPI',
      CARD: 'CARD',
      NETBANKING: 'BANK_TRANSFER',
    };

    if (!payment) {
      const [createdPay] = await Payment.create(
        [
          {
            organizationId: tx.organizationId,
            hostelId: tx.hostelId,
            residentId: tx.residentId,
            invoiceId: tx.invoiceId || null,
            amount: tx.amount,
            paymentType: tx.paymentType,
            mode: modeMap[tx.paymentMethod] || 'UPI',
            utrRef: tx.utrRef || tx.providerReferenceId || tx.merchantTransactionId,
            paymentDate: new Date(),
            verificationStatus: 'VERIFIED_APPROVED',
            verifiedBy: tx.initiatedBy,
            verifiedAt: new Date(),
            notes: `${details.noteLabel} (${tx.merchantTransactionId})`,
            idempotencyKey: `PHONEPE-${tx.merchantTransactionId}`,
            recordedBy: tx.initiatedBy,
          },
        ],
        { session: session ?? undefined }
      );
      payment = createdPay;
      tx.paymentId = payment._id;
    } else {
      payment.verificationStatus = 'VERIFIED_APPROVED';
      payment.verifiedBy = payment.verifiedBy || tx.initiatedBy;
      payment.verifiedAt = new Date();
      if (tx.utrRef) payment.utrRef = tx.utrRef;
      await payment.save({ session: session ?? undefined });
    }

    // Apply payment to linked invoice or FIFO unpaid invoices if not already settled
    const allocated: Array<{ invoiceId: mongoose.Types.ObjectId; billingMonth: string; appliedAmount: number }> = [];
    let remaining = Number(payment.amount);

    if (payment.invoiceId) {
      const inv = await RentInvoice.findOne({
        _id: payment.invoiceId,
        hostelId: tx.hostelId,
      }).session(session);
      if (inv && inv.balanceDue > 0) {
        const applyAmt = Math.min(remaining, Number(inv.balanceDue));
        const totalDue =
          Number(inv.totalAmount || inv.rentAmount) + (inv.totalAmount ? 0 : Number(inv.lateFee || 0));
        inv.paidAmount += applyAmt;
        inv.balanceDue = Math.max(0, totalDue - inv.paidAmount);
        inv.status = inv.balanceDue === 0 ? 'PAID' : 'PARTIAL';
        await inv.save({ session: session ?? undefined });
        allocated.push({
          invoiceId: inv._id as mongoose.Types.ObjectId,
          billingMonth: inv.billingMonth,
          appliedAmount: applyAmt,
        });
        remaining -= applyAmt;
      }
    } else if (payment.paymentType === 'MONTHLY_RENT' || payment.paymentType === 'PARTIAL') {
      const openInvoices = await RentInvoice.find({
        hostelId: tx.hostelId,
        residentId: tx.residentId,
        balanceDue: { $gt: 0 },
      })
        .sort({ billingMonth: 1 })
        .session(session);

      for (const inv of openInvoices) {
        if (remaining <= 0) break;
        const applyAmt = Math.min(remaining, Number(inv.balanceDue));
        const totalDue =
          Number(inv.totalAmount || inv.rentAmount) + (inv.totalAmount ? 0 : Number(inv.lateFee || 0));
        inv.paidAmount += applyAmt;
        inv.balanceDue = Math.max(0, totalDue - inv.paidAmount);
        inv.status = inv.balanceDue === 0 ? 'PAID' : 'PARTIAL';
        await inv.save({ session: session ?? undefined });
        allocated.push({
          invoiceId: inv._id as mongoose.Types.ObjectId,
          billingMonth: inv.billingMonth,
          appliedAmount: applyAmt,
        });
        remaining -= applyAmt;
      }
    }

    if (allocated.length > 0) {
      payment.allocatedInvoices = allocated as unknown as typeof payment.allocatedInvoices;
      payment.advanceBalance = Math.max(0, remaining);
      await payment.save({ session: session ?? undefined });
    }

    await tx.save({ session: session ?? undefined });

    await recordAuditLog({
      organizationId: String(tx.organizationId),
      hostelId: String(tx.hostelId),
      actorId: String(tx.initiatedBy),
      actorRole: 'SYSTEM',
      action: details.auditAction,
      entityType: 'PaymentGatewayTransaction',
      entityId: String(tx._id),
      details: {
        merchantTransactionId: tx.merchantTransactionId,
        providerOrderId: tx.providerOrderId,
        utrRef: tx.utrRef,
        amount: tx.amount,
        paymentId: String(payment._id),
      },
      session,
    });

    const recipientUserId = await resolveResidentPortalUserId(String(tx.organizationId), tx.residentId);
    await Notification.create(
      [
        {
          organizationId: tx.organizationId,
          hostelId: tx.hostelId,
          recipientUserId,
          title: 'PhonePe Payment Completed',
          message: details.notificationMessage,
          category: 'PAYMENT',
        },
      ],
      { session: session ?? undefined }
    );

    return {
      transaction: tx.toObject(),
      payment: {
        ...payment.toObject(),
        hasScreenshot: Boolean(payment.screenshotDocumentId),
      },
      alreadyCompleted: false,
    };
  });
}

async function queryPhonePeV2OrderStatus(merchantOrderId: string) {
  if (!MERCHANT_TXN_ID_REGEX.test(merchantOrderId)) {
    throw new Error('Invalid merchantTransactionId format');
  }
  const creds = getPhonePeV2Credentials();
  if (!creds.configured) return null;

  const { statusBaseUrl } = getPhonePeV2Endpoints(creds.env);
  const url = `${statusBaseUrl}/${encodeURIComponent(merchantOrderId)}/status?details=true`;

  let token = await fetchPhonePeV2AccessToken(false);
  if (!token) return null;

  let statusRes = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `O-Bearer ${token}`,
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (statusRes.status === 401) {
    token = await fetchPhonePeV2AccessToken(true);
    if (token) {
      statusRes = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `O-Bearer ${token}`,
        },
        signal: AbortSignal.timeout(10_000),
      });
    }
  }

  if (!statusRes.ok) {
    throw new Error(`PhonePe order status check returned ${statusRes.status}`);
  }

  return (await statusRes.json()) as {
    orderId?: string;
    state?: 'PENDING' | 'COMPLETED' | 'FAILED' | string;
    amount?: number;
    paymentDetails?: Array<{
      transactionId?: string;
      paymentMode?: string;
      state?: string;
      rail?: { utr?: string; type?: string };
    }>;
  };
}

// Authenticated, non-secret gateway configuration summary
router.get('/payments/phonepe/config-status', requireAuth, async (_req, res) => {
  const v2 = getPhonePeV2Credentials();
  const v1Configured = Boolean(
    (process.env.PHONEPE_MERCHANT_ID ?? '').trim() &&
      (process.env.PHONEPE_SALT_KEY ?? '').trim()
  );
  const mode = v2.configured
    ? v2.env === 'production'
      ? 'PHONEPE_V2_PRODUCTION'
      : 'PHONEPE_V2_SANDBOX'
    : v1Configured
    ? 'PHONEPE_LIVE_API'
    : 'PHONEPE_UPI_GATEWAY';

  res.json({
    mode,
    environment: v2.env,
    v2Configured: v2.configured,
    v1Configured,
    clientVersion: v2.configured ? v2.clientVersion : null,
  });
});

const InitiatePhonePeSchema = z.object({
  residentId: z.string().min(1),
  invoiceId: z.string().optional(),
  amount: z.number().min(1).max(500000),
  paymentType: z.enum(['MONTHLY_RENT', 'SECURITY_DEPOSIT', 'ADVANCE', 'PARTIAL']).default('MONTHLY_RENT'),
  method: z.enum(['UPI_QR', 'UPI_ID', 'UPI_INTENT', 'CARD', 'NETBANKING']).default('UPI_QR'),
  payerVpa: z.string().trim().max(120).optional(),
});

const ConfirmUpiSchema = z.object({
  merchantTransactionId: z.string().trim().min(6).max(80),
  utrRef: z.string().trim().min(4).max(60),
  payerVpa: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(300).optional(),
  screenshot: z
    .object({
      fileName: z.string().trim().min(1).max(160),
      mimeType: z.string().trim().min(3).max(80),
      content: z.string().min(10).max(3_800_000),
    })
    .optional(),
});

router.post(
  '/payments/phonepe/initiate',
  requireDatabase,
  requireAuth,
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'RESIDENT'),
  requirePermissions('payments:submit'),
  validateBody(InitiatePhonePeSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof InitiatePhonePeSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      if (!mongoose.Types.ObjectId.isValid(payload.residentId)) {
        res.status(400).json({ error: 'Invalid resident ID.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(payload.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only initiate PhonePe payments for their own account.',
          });
          return;
        }
      }

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentPayment = await PaymentGatewayTransaction.findOne({
        residentId: payload.residentId,
        hostelId,
        status: { $in: ['COMPLETED', 'SUCCESS'] },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (recentPayment) {
        const nextAllowed = new Date(
          new Date((recentPayment as { createdAt: Date }).createdAt).getTime() +
            30 * 24 * 60 * 60 * 1000
        );
        res.status(409).json({
          error: `Only one payment is allowed per 30 days. Next payment allowed after ${nextAllowed.toLocaleDateString()}.`,
        });
        return;
      }

      const [resident, hostel, paymentSettings] = await Promise.all([
        Resident.findOne({ _id: payload.residentId, hostelId }).lean(),
        Hostel.findById(hostelId).select('name upiId upiDisplayName').lean(),
        PaymentSettings.findOne({ hostelId }).lean(),
      ]);

      if (!resident) {
        res.status(404).json({ error: 'Resident not found in this hostel.' });
        return;
      }

      let validInvoiceId: mongoose.Types.ObjectId | null = null;
      let invoiceLabel = payload.paymentType.replaceAll('_', ' ');
      if (payload.invoiceId) {
        if (!mongoose.Types.ObjectId.isValid(payload.invoiceId)) {
          res.status(400).json({ error: 'Invalid invoice ID.' });
          return;
        }
        const invoice = await RentInvoice.findOne({
          _id: payload.invoiceId,
          hostelId,
          residentId: resident._id,
        }).lean();
        if (!invoice) {
          res.status(404).json({ error: 'Referenced rent invoice not found for this resident.' });
          return;
        }
        validInvoiceId = new mongoose.Types.ObjectId(String(invoice._id));
        invoiceLabel = `Rent ${invoice.billingMonth}`;
      }

      const payeeUpiId = (
        paymentSettings?.upiId ||
        hostel?.upiId ||
        'srisrinivasa@ybl'
      ).trim();
      const payeeName = (
        paymentSettings?.accountHolder ||
        hostel?.upiDisplayName ||
        hostel?.name ||
        'Sri Srinivasa Boys Hostel'
      ).trim();

      const merchantTransactionId = `PGSSBH${Date.now().toString(36).toUpperCase()}${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
      const amountPaise = Math.round(payload.amount * 100);
      const note = `${invoiceLabel} - ${resident.residentCode || resident.fullName}`;
      const upiIntentUrl = buildUpiIntentUri({
        upiId: payeeUpiId,
        payeeName,
        merchantTransactionId,
        amount: payload.amount,
        note,
      });

      const appOrigin = resolveSafeAppOrigin(req);
      const returnUrl = appOrigin
        ? `${appOrigin}/payments?phonepeOrder=${encodeURIComponent(merchantTransactionId)}`
        : undefined;

      let gatewayMode:
        | 'PHONEPE_V2_SANDBOX'
        | 'PHONEPE_V2_PRODUCTION'
        | 'PHONEPE_LIVE_API'
        | 'PHONEPE_UPI_GATEWAY' = 'PHONEPE_UPI_GATEWAY';
      let redirectUrl = '';
      let providerOrderId = '';
      let providerReferenceId = '';
      let gatewayNotice = '';

      // 1. Prefer PhonePe Standard Checkout v2 (Client ID + Client Secret OAuth 2.0)
      const v2Creds = getPhonePeV2Credentials();
      if (v2Creds.configured) {
        try {
          const accessToken = await fetchPhonePeV2AccessToken(false);
          if (accessToken) {
            const { payUrl } = getPhonePeV2Endpoints(v2Creds.env);
            const v2Body = {
              merchantOrderId: merchantTransactionId,
              amount: amountPaise,
              expireAfter: 900,
              metaInfo: {
                udf1: String(hostelId),
                udf2: String(resident._id),
                udf3: payload.paymentType,
              },
              paymentFlow: {
                type: 'PG_CHECKOUT',
                message: note.slice(0, 100),
                ...(returnUrl ? { merchantUrls: { redirectUrl: returnUrl } } : {}),
              },
            };

            const payRes = await fetch(payUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `O-Bearer ${accessToken}`,
              },
              body: JSON.stringify(v2Body),
              signal: AbortSignal.timeout(10_000),
            });

            if (payRes.ok) {
              const payJson = (await payRes.json()) as {
                orderId?: string;
                state?: string;
                redirectUrl?: string;
              };
              if (payJson?.redirectUrl) {
                gatewayMode =
                  v2Creds.env === 'production' ? 'PHONEPE_V2_PRODUCTION' : 'PHONEPE_V2_SANDBOX';
                redirectUrl = payJson.redirectUrl;
                providerOrderId = payJson.orderId || '';
                providerReferenceId = payJson.orderId || merchantTransactionId;
              } else {
                gatewayNotice = 'PhonePe Checkout v2 returned no redirect URL; UPI QR remains active.';
              }
            } else {
              gatewayNotice = `PhonePe ${v2Creds.env === 'production' ? 'Production' : 'Sandbox'} Checkout returned HTTP ${payRes.status}. Verify Client ID, Client Secret, and Client Version in server environment secrets.`;
            }
          }
        } catch {
          gatewayNotice = `Could not reach PhonePe ${v2Creds.env === 'production' ? 'Production' : 'Sandbox'} OAuth/Pay API. Check server secrets or continue with UPI QR below.`;
        }
      } else {
        // 2. Legacy PhonePe PG v1 fallback (Merchant ID + Salt Key)
        const merchantId = (process.env.PHONEPE_MERCHANT_ID ?? '').trim();
        const saltKey = (process.env.PHONEPE_SALT_KEY ?? '').trim();
        const saltIndex = (process.env.PHONEPE_SALT_INDEX ?? '1').trim();
        const phonePeBaseUrl = getAllowedPhonePeBaseUrl();

        if (merchantId && saltKey && phonePeBaseUrl) {
          try {
            const payRequestBody = {
              merchantId,
              merchantTransactionId,
              merchantUserId: String(resident._id),
              amount: amountPaise,
              redirectUrl: returnUrl,
              redirectMode: 'REDIRECT',
              callbackUrl: appOrigin ? `${appOrigin}/api/payments/phonepe/callback` : undefined,
              paymentInstrument: {
                type: payload.method === 'UPI_ID' && payload.payerVpa ? 'UPI_COLLECT' : 'PAY_PAGE',
                ...(payload.method === 'UPI_ID' && payload.payerVpa ? { vpa: payload.payerVpa } : {}),
              },
            };
            const base64Payload = Buffer.from(JSON.stringify(payRequestBody), 'utf8').toString('base64');
            const xVerify = buildPhonePeVerifyHeader(base64Payload, '/pg/v1/pay', saltKey, saltIndex);
            const apiRes = await fetch(`${phonePeBaseUrl}/pg/v1/pay`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-VERIFY': xVerify,
              },
              body: JSON.stringify({ request: base64Payload }),
              signal: AbortSignal.timeout(10_000),
            });
            if (apiRes.ok) {
              const apiJson = (await apiRes.json()) as {
                success?: boolean;
                data?: {
                  merchantTransactionId?: string;
                  instrumentResponse?: { redirectInfo?: { url?: string } };
                };
              };
              const url = apiJson?.data?.instrumentResponse?.redirectInfo?.url;
              if (apiJson?.success && url) {
                gatewayMode = 'PHONEPE_LIVE_API';
                redirectUrl = url;
                providerReferenceId = apiJson.data?.merchantTransactionId || merchantTransactionId;
              }
            }
          } catch {
            // Fall back cleanly to merchant UPI QR / intent checkout
          }
        }
      }

      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const transaction = await PaymentGatewayTransaction.create({
        organizationId,
        hostelId,
        residentId: resident._id,
        invoiceId: validInvoiceId,
        merchantTransactionId,
        provider: 'PHONEPE',
        gatewayMode,
        paymentMethod: payload.method,
        paymentType: payload.paymentType,
        upiId: payeeUpiId,
        payerVpa: payload.payerVpa ?? '',
        upiIntentUrl,
        redirectUrl,
        amount: payload.amount,
        amountPaise,
        status: 'INITIATED',
        providerOrderId,
        providerReferenceId,
        initiatedBy: req.auth!.userId,
        expiresAt,
      });

      await recordAuditLog({
        organizationId,
        hostelId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.roleName,
        action: 'PHONEPE_GATEWAY_INITIATED',
        entityType: 'PaymentGatewayTransaction',
        entityId: String(transaction._id),
        details: {
          merchantTransactionId,
          providerOrderId,
          amount: payload.amount,
          method: payload.method,
          gatewayMode,
          residentId: String(resident._id),
        },
        ipAddress: req.ip || '',
      });

      res.status(201).json({
        transaction,
        gatewayMode,
        environment: v2Creds.env,
        payeeUpiId,
        payeeName,
        upiConfigured: Boolean(paymentSettings?.upiId || hostel?.upiId),
        upiIntentUrl,
        redirectUrl: redirectUrl || null,
        gatewayNotice: gatewayNotice || null,
        expiresInSeconds: 900,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to initiate PhonePe payment.',
      });
    }
  }
);

// Verify PhonePe Standard Checkout v2 order status server-to-server & settle approved invoice
router.post(
  '/payments/phonepe/verify/:merchantTransactionId',
  requireDatabase,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const merchantTransactionId = String(req.params.merchantTransactionId || '').trim();
      if (!MERCHANT_TXN_ID_REGEX.test(merchantTransactionId)) {
        res.status(400).json({ error: 'Invalid PhonePe order reference.' });
        return;
      }

      const hostelId = req.scopedHostelId!;
      const tx = await PaymentGatewayTransaction.findOne({
        merchantTransactionId,
        hostelId,
      });
      if (!tx) {
        res.status(404).json({ error: 'PhonePe gateway transaction not found.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(tx.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only verify their own PhonePe transactions.',
          });
          return;
        }
      }

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentPayment = await PaymentGatewayTransaction.findOne({
        residentId: payload.residentId,
        hostelId,
        status: { $in: ['COMPLETED', 'SUCCESS'] },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (recentPayment) {
        const nextAllowed = new Date(
          new Date((recentPayment as { createdAt: Date }).createdAt).getTime() +
            30 * 24 * 60 * 60 * 1000
        );
        res.status(409).json({
          error: `Only one payment is allowed per 30 days. Next payment allowed after ${nextAllowed.toLocaleDateString()}.`,
        });
        return;
      }

      if (tx.status === 'COMPLETED' && tx.paymentId) {
        const existingPay = await Payment.findById(tx.paymentId).lean();
        res.json({
          transaction: tx.toObject(),
          payment: existingPay,
          phonePeState: 'COMPLETED',
        });
        return;
      }

      const v2Status = await queryPhonePeV2OrderStatus(merchantTransactionId);
      if (!v2Status) {
        res.status(400).json({
          error:
            'PhonePe Client ID & Client Secret are not configured on the server. Use UTR confirmation for manual office verification.',
        });
        return;
      }

      if (v2Status.state === 'COMPLETED') {
        if (Number(v2Status.amount) !== Number(tx.amountPaise)) {
          res.status(409).json({
            error: 'PhonePe paid amount mismatch detected. Office verification required.',
          });
          return;
        }

        const primaryAttempt = v2Status.paymentDetails?.[0];
        const utrRef =
          primaryAttempt?.rail?.utr ||
          primaryAttempt?.transactionId ||
          v2Status.orderId ||
          tx.merchantTransactionId;

        const completed = await completeVerifiedGatewayTransaction(tx._id, {
          providerOrderId: v2Status.orderId || tx.providerOrderId,
          providerReferenceId: primaryAttempt?.transactionId || v2Status.orderId || '',
          utrRef,
          noteLabel: 'PhonePe Checkout v2 Verified',
          notificationMessage: `PhonePe payment of INR ${tx.amount.toLocaleString('en-IN')} verified and applied to your rent ledger.`,
          auditAction: 'PHONEPE_V2_ORDER_VERIFIED',
        });

        res.json({
          transaction: completed?.transaction || tx.toObject(),
          payment: completed?.payment || null,
          phonePeState: 'COMPLETED',
        });
        return;
      }

      if (v2Status.state === 'FAILED') {
        tx.status = 'FAILED';
        tx.checksumVerified = true;
        if (v2Status.orderId) tx.providerOrderId = v2Status.orderId;
        await tx.save();
        res.json({
          transaction: tx.toObject(),
          payment: null,
          phonePeState: 'FAILED',
        });
        return;
      }

      res.json({
        transaction: tx.toObject(),
        payment: null,
        phonePeState: v2Status.state || 'PENDING',
      });
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Unable to verify transaction with PhonePe.',
      });
    }
  }
);

router.post(
  '/payments/phonepe/confirm-upi',
  requireDatabase,
  requireAuth,
  requireRoles('SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST', 'RESIDENT'),
  requirePermissions('payments:submit'),
  validateBody(ConfirmUpiSchema),
  async (req: AuthenticatedRequest, res) => {
    try {
      const payload = req.body as z.infer<typeof ConfirmUpiSchema>;
      const hostelId = req.scopedHostelId!;
      const organizationId = req.auth!.organizationId;

      const tx = await PaymentGatewayTransaction.findOne({
        merchantTransactionId: payload.merchantTransactionId,
        hostelId,
      });
      if (!tx) {
        res.status(404).json({ error: 'PhonePe gateway transaction not found.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(tx.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only confirm their own PhonePe transactions.',
          });
          return;
        }
      }

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentPayment = await PaymentGatewayTransaction.findOne({
        residentId: payload.residentId,
        hostelId,
        status: { $in: ['COMPLETED', 'SUCCESS'] },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (recentPayment) {
        const nextAllowed = new Date(
          new Date((recentPayment as { createdAt: Date }).createdAt).getTime() +
            30 * 24 * 60 * 60 * 1000
        );
        res.status(409).json({
          error: `Only one payment is allowed per 30 days. Next payment allowed after ${nextAllowed.toLocaleDateString()}.`,
        });
        return;
      }

      if (tx.status === 'FAILED' || tx.status === 'EXPIRED' || tx.expiresAt.getTime() < Date.now()) {
        tx.status = tx.expiresAt.getTime() < Date.now() ? 'EXPIRED' : tx.status;
        await tx.save();
        res.status(400).json({ error: 'This PhonePe payment session has expired. Please start a fresh session.' });
        return;
      }

      if (tx.paymentId) {
        const existingPay = await Payment.findById(tx.paymentId).lean();
        res.status(200).json({ transaction: tx, payment: existingPay, deduplicated: true });
        return;
      }

      let encryptedScreenshot: ReturnType<typeof encryptDocumentContent> | null = null;
      if (payload.screenshot) {
        const mime = payload.screenshot.mimeType.trim().toLowerCase();
        if (!ALLOWED_SCREENSHOT_MIMES.has(mime)) {
          res.status(400).json({ error: 'Unsupported screenshot format. Allowed: JPEG, PNG, WebP, or PDF.' });
          return;
        }
        if (!/^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,/i.test(payload.screenshot.content)) {
          res.status(400).json({ error: 'Screenshot must be a valid base64 image or PDF data URI.' });
          return;
        }
        encryptedScreenshot = encryptDocumentContent(payload.screenshot.content);
      }

      const modeMap: Record<string, 'UPI' | 'CARD' | 'BANK_TRANSFER'> = {
        UPI_QR: 'UPI',
        UPI_ID: 'UPI',
        UPI_INTENT: 'UPI',
        CARD: 'CARD',
        NETBANKING: 'BANK_TRANSFER',
      };

      const result = await runInTransaction(async (session) => {
        // UPI/UTR submissions stay PENDING_APPROVAL until verified by Admin/Accountant
        const [payment] = await Payment.create(
          [
            {
              organizationId,
              hostelId,
              residentId: tx.residentId,
              invoiceId: tx.invoiceId || null,
              amount: tx.amount,
              paymentType: tx.paymentType,
              mode: modeMap[tx.paymentMethod] || 'UPI',
              utrRef: payload.utrRef,
              paymentDate: new Date(),
              verificationStatus: 'PENDING_APPROVAL',
              notes:
                payload.notes ||
                `PhonePe Gateway (${tx.merchantTransactionId}) · ${tx.paymentMethod.replaceAll('_', ' ')}`,
              idempotencyKey: `PHONEPE-${tx.merchantTransactionId}`,
              recordedBy: req.auth!.userId,
            },
          ],
          { session: session ?? undefined }
        );

        if (payload.screenshot && encryptedScreenshot) {
          const [doc] = await ProtectedDocument.create(
            [
              {
                organizationId,
                hostelId,
                ownerType: 'PAYMENT',
                ownerId: payment._id,
                docType: 'PAYMENT_SCREENSHOT',
                fileName: payload.screenshot.fileName,
                mimeType: payload.screenshot.mimeType.trim().toLowerCase(),
                storageRef: `db-aes256gcm://${crypto.randomUUID()}`,
                encryptedDataB64: encryptedScreenshot.encryptedDataB64,
                ivHex: encryptedScreenshot.ivHex,
                authTagHex: encryptedScreenshot.authTagHex,
                checksumSha256: encryptedScreenshot.checksumSha256,
                byteSize: encryptedScreenshot.byteSize,
                isProtected: true,
                verificationStatus: 'PENDING',
                remarks: `PhonePe UTR: ${payload.utrRef}`,
                uploadedBy: req.auth!.userId,
              },
            ],
            { session: session ?? undefined }
          );
          payment.screenshotDocumentId = doc._id;
          await payment.save({ session: session ?? undefined });
        }

        tx.paymentId = payment._id;
        tx.utrRef = payload.utrRef;
        if (payload.payerVpa) tx.payerVpa = payload.payerVpa;
        tx.status = 'PENDING';
        await tx.save({ session: session ?? undefined });

        await recordAuditLog({
          organizationId,
          hostelId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.roleName,
          action: 'PHONEPE_GATEWAY_SUBMITTED_FOR_VERIFICATION',
          entityType: 'PaymentGatewayTransaction',
          entityId: String(tx._id),
          details: {
            merchantTransactionId: tx.merchantTransactionId,
            utrRef: payload.utrRef,
            paymentId: String(payment._id),
          },
          ipAddress: req.ip || '',
          session,
        });

        return { payment, transaction: tx };
      });

      res.status(201).json({
        transaction: result.transaction,
        payment: {
          ...result.payment.toObject(),
          hasScreenshot: Boolean(result.payment.screenshotDocumentId),
        },
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to confirm PhonePe payment.',
      });
    }
  }
);

// Server-to-Server PhonePe PG Callback (verifies X-VERIFY SHA-256 signature for v1 PG)
router.post('/payments/phonepe/callback', requireDatabase, async (req, res) => {
  try {
    const saltKey = (process.env.PHONEPE_SALT_KEY ?? '').trim();
    const saltIndex = (process.env.PHONEPE_SALT_INDEX ?? '1').trim();
    const encodedResponse = typeof req.body?.response === 'string' ? req.body.response : '';
    const xVerifyHeader = String(req.headers['x-verify'] ?? '');

    if (!saltKey || !encodedResponse || !xVerifyHeader) {
      res.status(400).json({ error: 'Invalid or unconfigured PhonePe callback signature.' });
      return;
    }

    const expectedHash = crypto
      .createHash('sha256')
      .update(encodedResponse + saltKey, 'utf8')
      .digest('hex');
    const expectedHeader = `${expectedHash}###${saltIndex}`;

    const actualBuf = Buffer.from(xVerifyHeader, 'utf8');
    const expectedBuf = Buffer.from(expectedHeader, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      res.status(401).json({ error: 'PhonePe X-VERIFY signature mismatch.' });
      return;
    }

    const decoded = JSON.parse(Buffer.from(encodedResponse, 'base64').toString('utf8')) as {
      code?: string;
      data?: {
        merchantTransactionId?: string;
        transactionId?: string;
        paymentInstrument?: { utr?: string };
      };
    };

    const merchantTransactionId = decoded?.data?.merchantTransactionId;
    if (!merchantTransactionId) {
      res.status(400).json({ error: 'Missing merchantTransactionId in callback payload.' });
      return;
    }

    const tx = await PaymentGatewayTransaction.findOne({ merchantTransactionId });
    if (!tx) {
      res.status(404).json({ error: 'Gateway transaction not found.' });
      return;
    }

    if (decoded.code === 'PAYMENT_SUCCESS') {
      await completeVerifiedGatewayTransaction(tx._id, {
        providerReferenceId: decoded.data?.transactionId || tx.providerReferenceId,
        utrRef: decoded.data?.paymentInstrument?.utr || decoded.data?.transactionId || tx.utrRef,
        noteLabel: 'PhonePe PG S2S Verified',
        notificationMessage: `PhonePe payment of INR ${tx.amount.toLocaleString('en-IN')} confirmed automatically.`,
        auditAction: 'PHONEPE_V1_CALLBACK_VERIFIED',
      });
    } else if (decoded.code === 'PAYMENT_ERROR' || decoded.code === 'PAYMENT_DECLINED') {
      tx.status = 'FAILED';
      tx.checksumVerified = true;
      await tx.save();
    }

    res.json({ received: true });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Callback failed.' });
  }
});

router.get(
  '/payments/phonepe/status/:merchantTransactionId',
  requireDatabase,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const merchantTransactionId = String(req.params.merchantTransactionId || '').trim();
      const tx = await PaymentGatewayTransaction.findOne({
        merchantTransactionId,
        hostelId,
      }).lean();

      if (!tx) {
        res.status(404).json({ error: 'PhonePe gateway transaction not found.' });
        return;
      }

      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId || String(tx.residentId) !== selfId) {
          res.status(403).json({
            error: 'Forbidden: Residents can only check their own PhonePe transactions.',
          });
          return;
        }
      }

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const recentPayment = await PaymentGatewayTransaction.findOne({
        residentId: payload.residentId,
        hostelId,
        status: { $in: ['COMPLETED', 'SUCCESS'] },
        createdAt: { $gte: thirtyDaysAgo },
      })
        .sort({ createdAt: -1 })
        .lean();

      if (recentPayment) {
        const nextAllowed = new Date(
          new Date((recentPayment as { createdAt: Date }).createdAt).getTime() +
            30 * 24 * 60 * 60 * 1000
        );
        res.status(409).json({
          error: `Only one payment is allowed per 30 days. Next payment allowed after ${nextAllowed.toLocaleDateString()}.`,
        });
        return;
      }

      const payment = tx.paymentId ? await Payment.findById(tx.paymentId).lean() : null;
      res.json({ transaction: tx, payment });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to inspect status.' });
    }
  }
);

router.get(
  '/payments/phonepe/transactions',
  requireDatabase,
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const hostelId = req.scopedHostelId!;
      const filter: Record<string, unknown> = { hostelId };
      if (req.auth!.roleName === 'RESIDENT') {
        const selfId = await resolveResidentSelfId(req.auth!, hostelId);
        if (!selfId) {
          res.json({ items: [] });
          return;
        }
        filter.residentId = selfId;
      }
      const items = await PaymentGatewayTransaction.find(filter)
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('residentId', 'fullName residentCode')
        .lean();
      res.json({ items });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load transactions.' });
    }
  }
);

export default router;
