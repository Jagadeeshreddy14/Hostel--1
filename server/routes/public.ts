import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles } from '../middleware/auth.ts';
import { sendEmail, sendPaymentReceiptEmail } from '../services/emailService.ts';
import { sendMonthlyRentReminders } from '../services/rentReminderService.ts';
import { Enquiry, Notice, Resident, VacateNotice } from '../models/index.ts';
import { isMongoConnected } from '../db/connection.ts';
import {
  Bed,
  Facility,
  Hostel,
  HostelPolicy,
  PaymentSettings,
  RentPlan,
  Room,
} from '../models/index.ts';
import { AVAILABLE_BED_STATUSES } from '../services/roomOccupancy.ts';
import {
  DEFAULT_WEBSITE_CONFIG,
  mergeWebsiteConfig,
  type WebsiteConfig,
} from '../constants/websiteDefaults.ts';

const router = Router();

const FALLBACK_OVERVIEW = {
  dbConnected: false,
  hostel: {
    name: 'Sri Srinivasa Boys Hostel',
    type: 'BOYS',
    area: 'Dilsukhnagar',
    city: 'Hyderabad',
    state: 'Telangana',
    pinCode: '500060',
    fullAddress: 'Main Road, Near Metro Station, Dilsukhnagar, Hyderabad',
    contactNumber: '+91 98480 00000',
    email: 'office@srisrinivasahostel.in',
    receptionHours: '07:00 AM - 10:00 PM',
    visitorTimings: '09:00 AM - 08:00 PM',
    capacity: 150,
  },
  stats: {
    totalRooms: 42,
    totalBeds: 150,
    availableBeds: 18,
    startingRent: 5800,
  },
  rentPlans: [
    {
      roomTypeLabel: 'Single Occupancy Executive',
      sharingType: 1,
      monthlyRent: 10500,
      securityDeposit: 5000,
      rentDueDay: 5,
    },
    {
      roomTypeLabel: 'Two Sharing Deluxe',
      sharingType: 2,
      monthlyRent: 7500,
      securityDeposit: 5000,
      rentDueDay: 5,
    },
    {
      roomTypeLabel: 'Three Sharing Standard',
      sharingType: 3,
      monthlyRent: 6500,
      securityDeposit: 4000,
      rentDueDay: 5,
    },
    {
      roomTypeLabel: 'Four Sharing Economy',
      sharingType: 4,
      monthlyRent: 5800,
      securityDeposit: 3500,
      rentDueDay: 5,
    },
  ],
  facilities: [
    { name: 'High-Speed Wi-Fi', category: 'UTILITY', description: 'Dual-band fiber broadband across all hostel floors.' },
    { name: 'CCTV Surveillance', category: 'SECURITY', description: '24/7 corridor and main gate security coverage.' },
    { name: 'Hot & RO Drinking Water', category: 'AMENITY', description: 'Purified RO dispensers and solar hot water supply.' },
    { name: 'Hygienic Mess & Dining', category: 'AMENITY', description: 'Homely South & North Indian meals three times daily.' },
    { name: 'Power Backup', category: 'UTILITY', description: 'Uninterrupted inverter and generator support for study hours.' },
    { name: 'Study Lounge & Laundry', category: 'HOUSEKEEPING', description: 'Dedicated quiet study seating and washing machines.' },
  ],
  policies: [
    {
      category: 'VACATING_NOTICE',
      title: '30-Day Prior Vacating Notice',
      content: 'Residents must submit notice 30 days in advance before vacating to process security deposit refunds smoothly.',
      noticePeriodDays: 30,
    },
    {
      category: 'RENT_POLICY',
      title: 'Monthly Rent Due by 5th',
      content: 'Monthly rent is payable on or before the 5th via PhonePe UPI, QR code, or hostel reception.',
      noticePeriodDays: 30,
    },
    {
      category: 'VISITOR_POLICY',
      title: 'Registered Visitor Hours',
      content: 'Visitors are permitted between 09:00 AM and 08:00 PM upon reception entry verification.',
      noticePeriodDays: 30,
    },
  ],
  paymentCapabilities: {
    phonePeUpiReady: true,
    acceptedMethods: ['UPI', 'BANK_TRANSFER', 'CASH'],
  },
  websiteConfig: DEFAULT_WEBSITE_CONFIG,
};

// Public non-PII marketing & hostel showcase endpoint for the unauthenticated Home page
router.get('/public/hostel-overview', async (_req, res) => {
  try {
    if (!isMongoConnected()) {
      res.json(FALLBACK_OVERVIEW);
      return;
    }

    const hostel = await Hostel.findOne({ status: 'ACTIVE' })
      .sort({ createdAt: 1 })
      .select(
        'name type location capacity contactDetails address operatingSettings websiteConfig'
      )
      .lean();

    if (!hostel) {
      res.json(FALLBACK_OVERVIEW);
      return;
    }

    const hostelId = hostel._id;
    const [
      totalRooms,
      totalBeds,
      availableBeds,
      rentPlans,
      facilities,
      policies,
      paymentSettings,
      uploadedRoomDocs,
    ] = await Promise.all([
      Room.countDocuments({ hostelId, status: { $ne: 'INACTIVE' } }),
      Bed.countDocuments({ hostelId, status: { $ne: 'INACTIVE' } }),
      Bed.countDocuments({ hostelId, status: { $in: [...AVAILABLE_BED_STATUSES] } }),
      RentPlan.find({ hostelId, status: 'ACTIVE' })
        .select('roomTypeLabel sharingType monthlyRent securityDeposit rentDueDay')
        .sort({ sharingType: 1, monthlyRent: 1 })
        .lean(),
      Facility.find({ hostelId, status: 'AVAILABLE' })
        .select('name category description')
        .sort({ name: 1 })
        .limit(12)
        .lean(),
      HostelPolicy.find({ hostelId, status: 'PUBLISHED' })
        .select('category title content noticePeriodDays')
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      PaymentSettings.findOne({ hostelId })
        .select('upiId acceptedPaymentMethods')
        .lean(),
      Room.find({
        hostelId,
        status: { $ne: 'INACTIVE' },
      })
        .select('roomNumber roomName roomType sharingType sharingCapacity monthlyRent totalBeds photographs attachedBathroom')
        .sort({ roomNumber: 1 })
        .lean(),
    ]);

    const uploadedRooms = await Promise.all(
      uploadedRoomDocs.map(async (r: any) => {
        const [actualTotalBeds, occupiedBeds] = await Promise.all([
          Bed.countDocuments({ roomId: r._id }),
          Bed.countDocuments({ roomId: r._id, status: 'OCCUPIED' }),
        ]);
        const totalBeds = actualTotalBeds > 0 ? actualTotalBeds : Number(r.totalBeds || r.sharingType || r.sharingCapacity || 1);
        const availableBeds = Math.max(0, totalBeds - occupiedBeds);
        const sharingCap = Number(r.sharingType || r.sharingCapacity || totalBeds || 1);
        return {
          _id: String(r._id),
          roomNumber: r.roomNumber,
          roomName: r.roomName || '',
          roomType: r.roomType || 'THREE_SHARING',
          sharingCapacity: sharingCap,
          monthlyRent: Number(r.monthlyRent || 0),
          totalBeds,
          availableBeds,
          photographs: Array.isArray(r.photographs) ? r.photographs : [],
          attachedBathroom: Boolean(r.attachedBathroom),
        };
      })
    );

    const plansToShow = rentPlans.length > 0 ? rentPlans : FALLBACK_OVERVIEW.rentPlans;
    const startingRent = Math.min(...plansToShow.map((p) => Number(p.monthlyRent || 0)).filter((v) => v > 0));

    res.json({
      dbConnected: true,
      hostel: {
        name: hostel.name || FALLBACK_OVERVIEW.hostel.name,
        type: hostel.type || 'BOYS',
        area: hostel.address?.area || 'Dilsukhnagar',
        city: hostel.address?.city || 'Hyderabad',
        state: hostel.address?.state || 'Telangana',
        pinCode: hostel.address?.pinCode || '500060',
        fullAddress: hostel.address?.fullAddress || hostel.location || FALLBACK_OVERVIEW.hostel.fullAddress,
        contactNumber: hostel.contactDetails?.contactNumber || FALLBACK_OVERVIEW.hostel.contactNumber,
        email: hostel.contactDetails?.email || FALLBACK_OVERVIEW.hostel.email,
        receptionHours: hostel.operatingSettings?.receptionHours || FALLBACK_OVERVIEW.hostel.receptionHours,
        visitorTimings: hostel.operatingSettings?.visitorTimings || FALLBACK_OVERVIEW.hostel.visitorTimings,
        capacity: hostel.capacity || 150,
      },
      stats: {
        totalRooms,
        totalBeds,
        availableBeds,
        startingRent: Number.isFinite(startingRent) ? startingRent : 0,
      },
      rentPlans: plansToShow,
      rooms: uploadedRooms,
      facilities: facilities.length > 0 ? facilities : FALLBACK_OVERVIEW.facilities,
      policies: policies.length > 0 ? policies : FALLBACK_OVERVIEW.policies,
      paymentCapabilities: {
        phonePeUpiReady: true,
        acceptedMethods: paymentSettings?.acceptedPaymentMethods?.length
          ? paymentSettings.acceptedPaymentMethods
          : ['UPI', 'BANK_TRANSFER', 'CASH'],
      },
      websiteConfig: mergeWebsiteConfig(
        (hostel as { websiteConfig?: Partial<WebsiteConfig> }).websiteConfig ?? null
      ),
    });
  } catch {
    res.json(FALLBACK_OVERVIEW);
  }
});

const EnquirySchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  email: z.string().trim().email('Enter a valid email address'),
  sharing: z.string().trim().max(80).optional(),
  message: z.string().trim().max(1000).optional(),
});

router.post('/public/enquiry', async (req, res) => {
  const parsed = EnquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid enquiry details.' });
    return;
  }

  const { name, phone, email, sharing, message } = parsed.data;
  await Enquiry.create({
    name,
    phone,
    email: email || '',
    sharing: sharing || '',
    message: message || '',
  }).catch(() => undefined);

  const adminEmail = (process.env.ADMIN_EMAIL || process.env.EMAIL_FROM || '').trim();

  if (adminEmail) {
    await sendEmail({
      to: adminEmail,
      replyTo: email || undefined,
      subject: `New Hostel Enquiry — ${name}`,
      html: `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F8F9F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#202B33;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E9ECE8;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:#172B3A;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:16px;font-weight:700;">New Hostel Enquiry</div>
        <div style="font-size:12px;color:#C7A77B;margin-top:4px;">Submitted from Hostel Website</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.6;">
          <tr><td style="padding:6px 0;color:#64748b;width:140px;">Full Name</td><td style="padding:6px 0;font-weight:600;color:#172B3A;">${name}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Mobile Number</td><td style="padding:6px 0;font-weight:600;color:#172B3A;"><a href="tel:${phone}" style="color:#172B3A;text-decoration:none;">${phone}</a></td></tr>
          ${email ? `<tr><td style="padding:6px 0;color:#64748b;">Email</td><td style="padding:6px 0;color:#172B3A;">${email}</td></tr>` : ''}
          ${sharing ? `<tr><td style="padding:6px 0;color:#64748b;">Preferred Sharing</td><td style="padding:6px 0;color:#172B3A;">${sharing}</td></tr>` : ''}
          ${message ? `<tr><td style="padding:10px 0 0;color:#64748b;vertical-align:top;">Message</td><td style="padding:10px 0 0;color:#202B33;">${message}</td></tr>` : ''}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
    }).catch((err) => {
      console.error('[Enquiry Email Error]', err);
    });
  }

  res.status(201).json({
    ok: true,
    message: 'Thank you! Your enquiry has been submitted. Our team will contact you shortly.',
  });
});

const ADMIN_STAFF_ROLES = [
  'SUPER_ADMIN',
  'HOSTEL_OWNER',
  'HOSTEL_ADMIN',
  'RECEPTIONIST',
  'ACCOUNTANT',
] as const;

router.get('/enquiries', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (_req, res) => {
  const list = await Enquiry.find().sort({ createdAt: -1 }).limit(100).lean();
  res.json({ enquiries: list });
});

router.post('/enquiries/:id/reply', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (req, res) => {
  const replyText = typeof req.body?.reply === 'string' ? req.body.reply.trim() : '';
  if (!replyText) {
    res.status(400).json({ error: 'Reply message is required.' });
    return;
  }

  const enquiry = await Enquiry.findById(req.params.id);
  if (!enquiry) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }

  enquiry.adminReply = replyText;
  enquiry.status = 'REPLIED';
  enquiry.repliedAt = new Date();
  await enquiry.save();

  if (enquiry.email) {
    await sendEmail({
      to: enquiry.email,
      subject: `Reply to your Hostel Enquiry — Sri Srinivasa Boys Hostel`,
      html: `<p>Hello <strong>${enquiry.name}</strong>,</p>
        <p>${replyText}</p>
        <p style="margin-top:16px;font-size:12px;color:#64748b;">Regards,<br/>Hostel Administration</p>`,
    }).catch((err) => {
      console.error('[Enquiry Reply Email Error]', err);
    });
  }

  res.json({ ok: true, enquiry });
});

router.post('/rent-reminders/run', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (_req, res) => {
  const result = await sendMonthlyRentReminders();
  res.json({ ok: true, ...result });
});

router.post('/payments/receipt-email', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (req, res) => {
  const { to, residentName, amount, receiptNumber, paymentMethod, paidAt } = req.body || {};
  if (!to || !residentName || !amount || !receiptNumber) {
    res.status(400).json({ error: 'to, residentName, amount, and receiptNumber are required.' });
    return;
  }
  const result = await sendPaymentReceiptEmail({
    to: String(to).trim(),
    residentName: String(residentName).trim(),
    amount: Number(amount),
    receiptNumber: String(receiptNumber).trim(),
    paymentMethod: paymentMethod ? String(paymentMethod) : undefined,
    paidAt,
  });
  res.json({ ok: true, ...result });
});

router.post('/vacate-notices', requireAuth, async (req: any, res) => {
  const { plannedVacateDate, roomNumber, bedNumber, securityDeposit, reason } = req.body || {};
  if (!plannedVacateDate) {
    res.status(400).json({ error: 'plannedVacateDate is required.' });
    return;
  }

  const noticeDate = new Date();
  const vacateDate = new Date(plannedVacateDate);
  const diffDays = Math.ceil((vacateDate.getTime() - noticeDate.getTime()) / (1000 * 60 * 60 * 24));
  const shortNoticeDays = Math.max(0, 15 - diffDays);
  const extraChargeAmount = shortNoticeDays * 250;
  const deposit = Math.max(0, Number(securityDeposit || 0));
  const refundAmount = Math.max(0, deposit - extraChargeAmount);

  const notice = await VacateNotice.create({
    userId: req.auth.userId,
    residentName: req.auth.name || 'Resident',
    residentEmail: req.auth.email || '',
    roomNumber: roomNumber || '',
    bedNumber: bedNumber || '',
    noticeDate,
    plannedVacateDate: vacateDate,
    extraDays: shortNoticeDays,
    extraChargeAmount,
    securityDeposit: deposit,
    refundAmount,
    reason: reason || '',
    status: 'PENDING',
  });

  res.status(201).json({ ok: true, notice });
});

router.get('/vacate-notices', requireAuth, async (req: any, res) => {
  const isResident = req.auth.roleName === 'RESIDENT';
  const filter = isResident ? { userId: req.auth.userId } : {};
  const notices = await VacateNotice.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ notices });
});

router.patch('/vacate-notices/:id', requireAuth, async (req, res) => {
  const { status, refundAmount, adminRemarks } = req.body || {};
  const notice = await VacateNotice.findById(req.params.id);
  if (!notice) {
    res.status(404).json({ error: 'Vacate notice not found.' });
    return;
  }
  if (status) notice.status = status;
  if (refundAmount !== undefined) notice.refundAmount = Math.max(0, Number(refundAmount));
  if (adminRemarks !== undefined) notice.adminRemarks = String(adminRemarks);
  await notice.save();

  if (notice.residentEmail) {
    await sendEmail({
      to: notice.residentEmail,
      subject: `Vacate Notice ${notice.status} — Sri Srinivasa Boys Hostel`,
      html: `<p>Hello <strong>${notice.residentName}</strong>,</p>
        <p>Your vacate notice status is now <strong>${notice.status}</strong>.</p>
        <p><strong>Security Deposit:</strong> ₹${notice.securityDeposit}<br/>
        <strong>Short-Notice / Extra-Stay Charge (₹250/day):</strong> ₹${notice.extraChargeAmount}<br/>
        <strong>Net Refund Amount:</strong> ₹${notice.refundAmount}</p>
        ${notice.adminRemarks ? `<p><strong>Remarks:</strong> ${notice.adminRemarks}</p>` : ''}`,
    }).catch(() => undefined);
  }

  res.json({ ok: true, notice });
});

router.get('/notices', requireAuth, async (_req, res) => {
  const notices = await Notice.find().sort({ createdAt: -1 }).limit(50).lean();
  res.json({ notices });
});

router.post('/notices', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (req: any, res) => {
  const { title, message, category, sendEmailBroadcast } = req.body || {};
  if (!title || !message) {
    res.status(400).json({ error: 'title and message are required.' });
    return;
  }

  const notice = await Notice.create({
    title: String(title).trim(),
    message: String(message).trim(),
    category: category || 'GENERAL',
    sendEmailBroadcast: Boolean(sendEmailBroadcast),
    createdBy: req.auth?.name || 'Admin',
  });

  if (sendEmailBroadcast) {
    const residents = await Resident.find({ status: 'ACTIVE', email: { $ne: '' } })
      .select('email fullName')
      .lean();
    for (const r of residents as Array<{ email?: string; fullName?: string }>) {
      if (!r.email) continue;
      await sendEmail({
        to: r.email,
        subject: `[Notice] ${notice.title} — Sri Srinivasa Boys Hostel`,
        html: `<p>Hello <strong>${r.fullName || 'Resident'}</strong>,</p>
          <p><strong>${notice.title}</strong></p>
          <p>${notice.message}</p>`,
      }).catch(() => undefined);
    }
  }

  res.status(201).json({ ok: true, notice });
});

router.get('/dues/upcoming', requireAuth, requireRoles(...ADMIN_STAFF_ROLES), async (_req, res) => {
  const now = new Date();
  const residents = await Resident.find({
    status: 'ACTIVE',
    monthlyRent: { $gt: 0 },
  })
    .select('fullName mobile email monthlyRent joiningDate moveInDate residentCode')
    .lean();

  const upcoming = (residents as Array<{
    _id: unknown;
    fullName?: string;
    mobile?: string;
    email?: string;
    monthlyRent?: number;
    joiningDate?: Date;
    moveInDate?: Date;
    residentCode?: string;
  }>)
    .map((r) => {
      const refDate = new Date(r.joiningDate || r.moveInDate || now);
      const dueDay = refDate.getDate();
      const candidate = new Date(now.getFullYear(), now.getMonth(), dueDay);
      if (candidate < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
        candidate.setMonth(candidate.getMonth() + 1);
      }
      const diffDays = Math.ceil(
        (candidate.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      return {
        _id: String(r._id),
        residentCode: r.residentCode || '',
        fullName: r.fullName || 'Resident',
        mobile: r.mobile || '',
        email: r.email || '',
        monthlyRent: r.monthlyRent || 0,
        dueDate: candidate.toISOString(),
        daysLeft: diffDays,
      };
    })
    .filter((item) => item.daysLeft >= 0 && item.daysLeft <= 5)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  res.json({ upcoming });
});

export default router;
