import mongoose, { Schema, type InferSchemaType } from 'mongoose';
import { USER_ROLES, type UserRoleType } from '../security/permissions.ts';
import {
  DEFAULT_WEBSITE_CONFIG,
  WEBSITE_CARD_STYLES,
  WEBSITE_COLOR_THEMES,
  WEBSITE_LAYOUT_TEMPLATES,
} from '../constants/websiteDefaults.ts';

export { USER_ROLES, type UserRoleType };

const OrganizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    ownerEmail: { type: String, required: true, trim: true, lowercase: true },
    plan: { type: String, enum: ['STARTER', 'COMMERCIAL', 'ENTERPRISE'], default: 'COMMERCIAL' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const HostelSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    slug: { type: String, default: '', trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    type: { type: String, enum: ['BOYS', 'GIRLS', 'CO_LIVING'], default: 'BOYS' },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    capacity: { type: Number, required: true, min: 1, max: 5000 },
    logo: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    ownerName: { type: String, default: '', trim: true, maxlength: 120 },
    contactDetails: {
      contactNumber: { type: String, default: '', trim: true, maxlength: 20 },
      alternateContactNumber: { type: String, default: '', trim: true, maxlength: 20 },
      email: { type: String, default: '', trim: true, lowercase: true, maxlength: 140 },
    },
    address: {
      fullAddress: { type: String, default: '', trim: true, maxlength: 300 },
      area: { type: String, default: 'Dilsukhnagar', trim: true, maxlength: 100 },
      city: { type: String, default: 'Hyderabad', trim: true, maxlength: 100 },
      state: { type: String, default: 'Telangana', trim: true, maxlength: 100 },
      pinCode: { type: String, default: '500060', trim: true, maxlength: 12 },
      googleMapsLocation: { type: String, default: '', trim: true, maxlength: 500 },
      website: { type: String, default: '', trim: true, maxlength: 200 },
    },
    businessDetails: {
      registeredBusinessName: { type: String, default: '', trim: true, maxlength: 160 },
      gstin: { type: String, default: '', trim: true, uppercase: true, maxlength: 20 },
      businessRegistrationNumber: { type: String, default: '', trim: true, maxlength: 60 },
    },
    operatingSettings: {
      receptionHours: { type: String, default: '07:00 AM - 10:00 PM', trim: true, maxlength: 80 },
      staffOperatingHours: { type: String, default: '06:00 AM - 10:30 PM', trim: true, maxlength: 80 },
      visitorTimings: { type: String, default: '09:00 AM - 08:00 PM', trim: true, maxlength: 80 },
      emergencyContacts: [
        {
          label: { type: String, required: true, trim: true, maxlength: 80 },
          phone: { type: String, required: true, trim: true, maxlength: 20 },
        },
      ],
      notificationPreferences: {
        rentReminders: { type: Boolean, default: true },
        paymentAlerts: { type: Boolean, default: true },
        maintenanceAlerts: { type: Boolean, default: true },
        visitorAlerts: { type: Boolean, default: true },
      },
      rentReminderSettings: {
        enabled: { type: Boolean, default: true },
        daysBeforeDue: { type: Number, default: 3, min: 0, max: 15 },
        repeatIntervalDays: { type: Number, default: 2, min: 1, max: 15 },
      },
      currency: { type: String, default: 'INR', trim: true },
      dateFormat: { type: String, default: 'DD-MM-YYYY', trim: true },
      timezone: { type: String, default: 'Asia/Kolkata', trim: true },
    },
    websiteConfig: {
      layoutTemplate: {
        type: String,
        enum: WEBSITE_LAYOUT_TEMPLATES,
        default: DEFAULT_WEBSITE_CONFIG.layoutTemplate,
      },
      colorTheme: {
        type: String,
        enum: WEBSITE_COLOR_THEMES,
        default: DEFAULT_WEBSITE_CONFIG.colorTheme,
      },
      cardStyle: {
        type: String,
        enum: WEBSITE_CARD_STYLES,
        default: DEFAULT_WEBSITE_CONFIG.cardStyle,
      },
      brandShortName: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.brandShortName,
        trim: true,
        maxlength: 60,
      },
      announcementText: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.announcementText,
        trim: true,
        maxlength: 180,
      },
      heroTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.heroTitle,
        trim: true,
        maxlength: 160,
      },
      heroHighlightAccent: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.heroHighlightAccent,
        trim: true,
        maxlength: 80,
      },
      heroSubtitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.heroSubtitle,
        trim: true,
        maxlength: 500,
      },
      heroPhotoCaption: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.heroPhotoCaption,
        trim: true,
        maxlength: 100,
      },
      primaryCtaLabel: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.primaryCtaLabel,
        trim: true,
        maxlength: 50,
      },
      secondaryCtaLabel: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.secondaryCtaLabel,
        trim: true,
        maxlength: 50,
      },
      aboutTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.aboutTitle,
        trim: true,
        maxlength: 120,
      },
      aboutSubtitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.aboutSubtitle,
        trim: true,
        maxlength: 400,
      },
      missionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.missionTitle,
        trim: true,
        maxlength: 60,
      },
      missionText: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.missionText,
        trim: true,
        maxlength: 200,
      },
      visionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.visionTitle,
        trim: true,
        maxlength: 60,
      },
      visionText: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.visionText,
        trim: true,
        maxlength: 200,
      },
      yearsBadgeNumber: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.yearsBadgeNumber,
        trim: true,
        maxlength: 12,
      },
      yearsBadgeLabel: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.yearsBadgeLabel,
        trim: true,
        maxlength: 60,
      },
      bentoSectionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.bentoSectionTitle,
        trim: true,
        maxlength: 120,
      },
      roomsSectionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.roomsSectionTitle,
        trim: true,
        maxlength: 120,
      },
      roomsSectionSubtitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.roomsSectionSubtitle,
        trim: true,
        maxlength: 300,
      },
      facilitiesSectionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.facilitiesSectionTitle,
        trim: true,
        maxlength: 120,
      },
      facilitiesSectionSubtitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.facilitiesSectionSubtitle,
        trim: true,
        maxlength: 300,
      },
      phonePeSectionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.phonePeSectionTitle,
        trim: true,
        maxlength: 140,
      },
      phonePeSectionSubtitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.phonePeSectionSubtitle,
        trim: true,
        maxlength: 400,
      },
      rulesSectionTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.rulesSectionTitle,
        trim: true,
        maxlength: 120,
      },
      contactCardTitle: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.contactCardTitle,
        trim: true,
        maxlength: 80,
      },
      footerTagline: {
        type: String,
        default: DEFAULT_WEBSITE_CONFIG.footerTagline,
        trim: true,
        maxlength: 160,
      },
      heroImage: { type: String, default: DEFAULT_WEBSITE_CONFIG.heroImage },
      aboutImage: { type: String, default: DEFAULT_WEBSITE_CONFIG.aboutImage },
      mobileAppLabel: { type: String, default: DEFAULT_WEBSITE_CONFIG.mobileAppLabel, trim: true },
      mobileAppUrl: { type: String, default: DEFAULT_WEBSITE_CONFIG.mobileAppUrl, trim: true },
      highlightsEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.highlightsEyebrow, trim: true },
      roomsEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.roomsEyebrow, trim: true },
      facilitiesEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.facilitiesEyebrow, trim: true },
      aboutEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.aboutEyebrow, trim: true },
      galleryEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.galleryEyebrow, trim: true },
      gallerySectionTitle: { type: String, default: DEFAULT_WEBSITE_CONFIG.gallerySectionTitle, trim: true },
      locationEyebrow: { type: String, default: DEFAULT_WEBSITE_CONFIG.locationEyebrow, trim: true },
      googleMapsUrl: { type: String, default: DEFAULT_WEBSITE_CONFIG.googleMapsUrl, trim: true },
      enquiryFormTitle: { type: String, default: DEFAULT_WEBSITE_CONFIG.enquiryFormTitle, trim: true },
      enquiryFormSubtitle: { type: String, default: DEFAULT_WEBSITE_CONFIG.enquiryFormSubtitle, trim: true },
      facilityCards: [
        {
          label: { type: String, required: true, trim: true, maxlength: 80 },
        },
      ],
      galleryImages: [
        {
          src: { type: String, required: true },
          title: { type: String, default: '', trim: true, maxlength: 100 },
          category: { type: String, default: '', trim: true, maxlength: 60 },
        },
      ],
      roomImages: { type: Schema.Types.Mixed, default: {} },
      sections: {
        showAnnouncement: { type: Boolean, default: true },
        showMetricsBar: { type: Boolean, default: true },
        showAboutAndHours: { type: Boolean, default: true },
        showHighlights: { type: Boolean, default: true },
        showRooms: { type: Boolean, default: true },
        showFacilities: { type: Boolean, default: true },
        showPhonePe: { type: Boolean, default: true },
        showPolicies: { type: Boolean, default: true },
      },
      highlights: [
        {
          title: { type: String, required: true, trim: true, maxlength: 60 },
          description: { type: String, required: true, trim: true, maxlength: 160 },
        },
      ],
      updatedAt: { type: Date, default: null },
    },
    upiId: { type: String, default: '', trim: true },
    upiDisplayName: { type: String, default: '', trim: true },
    contactMobile: { type: String, default: '', trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE', 'ARCHIVED'], default: 'ACTIVE', index: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
HostelSchema.index({ organizationId: 1, code: 1 }, { unique: true });
HostelSchema.index({ organizationId: 1, status: 1 });

const RoleSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, enum: USER_ROLES, required: true },
    permissions: [{ type: String, required: true }],
    description: { type: String, default: '' },
  },
  { timestamps: true }
);
RoleSchema.index({ organizationId: 1, name: 1 }, { unique: true });

const UserSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelIds: [{ type: Schema.Types.ObjectId, ref: 'Hostel', index: true }],
    primaryHostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    role: { type: String, enum: USER_ROLES, required: true, index: true },
    permissions: [{ type: String, required: true }],
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: {
      type: String,
      required: true,
      trim: true,
      match: /^[6-9]\d{9}$/,
    },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, default: true, index: true },
    approvalStatus: {
      type: String,
      enum: ['APPROVED', 'PENDING_APPROVAL', 'REJECTED'],
      default: 'APPROVED',
      index: true,
    },
    approvalRemarks: { type: String, default: '', trim: true, maxlength: 300 },
    requestedAccountType: {
      type: String,
      enum: ['RESIDENT', 'STAFF', ''],
      default: '',
    },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    passwordResetTokenHash: { type: String, default: null },
    passwordResetExpiresAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
UserSchema.index({ organizationId: 1, email: 1 }, { unique: true });
UserSchema.index({ organizationId: 1, phone: 1 }, { unique: true });
UserSchema.index({ primaryHostelId: 1, role: 1, isActive: 1 });

export type OrganizationDoc = InferSchemaType<typeof OrganizationSchema>;
export type HostelDoc = InferSchemaType<typeof HostelSchema>;
export type RoleDoc = InferSchemaType<typeof RoleSchema>;
export type UserDoc = InferSchemaType<typeof UserSchema>;

export const Organization =
  mongoose.models.Organization || mongoose.model('Organization', OrganizationSchema);
export const Hostel = mongoose.models.Hostel || mongoose.model('Hostel', HostelSchema);
export const Role = mongoose.models.Role || mongoose.model('Role', RoleSchema);
export const User = mongoose.models.User || mongoose.model('User', UserSchema);

const EmailOtpSchema = new Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    purpose: { type: String, required: true, enum: ['REGISTER', 'LOGIN'], index: true },
    otpHash: { type: String, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true, index: true },
    consumedAt: { type: Date, default: null },
    lastSentAt: { type: Date, required: true },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);

export type EmailOtpDoc = InferSchemaType<typeof EmailOtpSchema>;
export const EmailOtp =
  mongoose.models.EmailOtp || mongoose.model('EmailOtp', EmailOtpSchema);

const EnquirySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    sharing: { type: String, default: '', trim: true },
    message: { type: String, default: '', trim: true },
    status: { type: String, enum: ['NEW', 'REPLIED'], default: 'NEW' },
    adminReply: { type: String, default: '', trim: true },
    repliedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export type EnquiryDoc = InferSchemaType<typeof EnquirySchema>;
export const Enquiry =
  mongoose.models.Enquiry || mongoose.model('Enquiry', EnquirySchema);

const VacateNoticeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    residentName: { type: String, required: true, trim: true },
    residentEmail: { type: String, default: '', trim: true, lowercase: true },
    roomNumber: { type: String, default: '', trim: true },
    bedNumber: { type: String, default: '', trim: true },
    noticeDate: { type: Date, default: Date.now },
    plannedVacateDate: { type: Date, required: true },
    extraDays: { type: Number, default: 0, min: 0 },
    extraChargeAmount: { type: Number, default: 0, min: 0 },
    securityDeposit: { type: Number, default: 0, min: 0 },
    refundAmount: { type: Number, default: 0, min: 0 },
    reason: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'SETTLED'],
      default: 'PENDING',
    },
    adminRemarks: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

export type VacateNoticeDoc = InferSchemaType<typeof VacateNoticeSchema>;
export const VacateNotice =
  mongoose.models.VacateNotice || mongoose.model('VacateNotice', VacateNoticeSchema);

const NoticeSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['GENERAL', 'MAINTENANCE', 'MESS', 'HOLIDAY', 'URGENT'],
      default: 'GENERAL',
    },
    sendEmailBroadcast: { type: Boolean, default: false },
    createdBy: { type: String, default: 'Admin' },
  },
  { timestamps: true }
);

export type NoticeDoc = InferSchemaType<typeof NoticeSchema>;
export const Notice =
  mongoose.models.Notice || mongoose.model('Notice', NoticeSchema);
