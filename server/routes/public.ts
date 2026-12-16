import { Router } from 'express';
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
    const [totalRooms, totalBeds, availableBeds, rentPlans, facilities, policies, paymentSettings] =
      await Promise.all([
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
      ]);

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
        totalRooms: totalRooms || FALLBACK_OVERVIEW.stats.totalRooms,
        totalBeds: totalBeds || hostel.capacity || FALLBACK_OVERVIEW.stats.totalBeds,
        availableBeds,
        startingRent: Number.isFinite(startingRent) ? startingRent : FALLBACK_OVERVIEW.stats.startingRent,
      },
      rentPlans: plansToShow,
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

export default router;
