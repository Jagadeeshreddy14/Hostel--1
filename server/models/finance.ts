import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const RentInvoiceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    invoiceNumber: { type: String, default: '', trim: true },
    billingMonth: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    rentAmount: { type: Number, required: true, min: 0 },
    lateFee: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    paidAmount: { type: Number, required: true, min: 0, default: 0 },
    balanceDue: { type: Number, required: true, min: 0, default: 0 },
    dueDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE'],
      default: 'UNPAID',
      index: true,
    },
    notes: { type: String, default: '', maxlength: 300 },
    generatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
RentInvoiceSchema.index({ hostelId: 1, residentId: 1, billingMonth: 1 }, { unique: true });
RentInvoiceSchema.index({ hostelId: 1, status: 1, dueDate: 1 });

const AllocatedInvoiceEntrySchema = new Schema(
  {
    invoiceId: { type: Schema.Types.ObjectId, ref: 'RentInvoice', required: true },
    billingMonth: { type: String, default: '' },
    appliedAmount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const PaymentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'RentInvoice', default: null },
    amount: { type: Number, required: true, min: 1 },
    paymentType: {
      type: String,
      enum: ['MONTHLY_RENT', 'SECURITY_DEPOSIT', 'ADVANCE', 'PARTIAL'],
      default: 'MONTHLY_RENT',
    },
    mode: { type: String, enum: ['CASH', 'UPI', 'BANK_TRANSFER', 'CARD'], required: true },
    utrRef: { type: String, default: '', trim: true },
    paymentDate: { type: Date, required: true, default: Date.now, index: true },
    // Payment screenshots are NEVER treated as verified until explicit Admin/Accountant approval
    verificationStatus: {
      type: String,
      enum: ['PENDING_APPROVAL', 'VERIFIED_APPROVED', 'REJECTED'],
      default: 'PENDING_APPROVAL',
      index: true,
    },
    screenshotDocumentId: { type: Schema.Types.ObjectId, ref: 'Document', default: null },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '', trim: true, maxlength: 300 },
    allocatedInvoices: { type: [AllocatedInvoiceEntrySchema], default: [] },
    advanceBalance: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '', maxlength: 300 },
    idempotencyKey: { type: String, default: null },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
PaymentSchema.index({ hostelId: 1, paymentDate: -1 });
PaymentSchema.index({ hostelId: 1, verificationStatus: 1 });
PaymentSchema.index(
  { hostelId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const ExpenseSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    category: {
      type: String,
      enum: ['GROCERIES', 'ELECTRICITY', 'WATER', 'MAINTENANCE', 'SALARY', 'INTERNET', 'RENT', 'OTHER'],
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    amount: { type: Number, required: true, min: 1 },
    expenseDate: { type: Date, required: true, default: Date.now, index: true },
    paymentMode: { type: String, enum: ['CASH', 'UPI', 'BANK_TRANSFER'], default: 'UPI' },
    vendorName: { type: String, default: '', trim: true, maxlength: 120 },
    receiptRef: { type: String, default: '', trim: true, maxlength: 120 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
ExpenseSchema.index({ hostelId: 1, expenseDate: -1, category: 1 });

const PaymentGatewayTransactionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'RentInvoice', default: null },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    merchantTransactionId: { type: String, required: true, unique: true, trim: true },
    provider: { type: String, enum: ['PHONEPE'], default: 'PHONEPE' },
    gatewayMode: {
      type: String,
      enum: ['PHONEPE_V2_SANDBOX', 'PHONEPE_V2_PRODUCTION', 'PHONEPE_LIVE_API', 'PHONEPE_UPI_GATEWAY'],
      default: 'PHONEPE_UPI_GATEWAY',
    },
    paymentMethod: {
      type: String,
      enum: ['UPI_QR', 'UPI_ID', 'UPI_INTENT', 'CARD', 'NETBANKING'],
      default: 'UPI_QR',
    },
    paymentType: {
      type: String,
      enum: ['MONTHLY_RENT', 'SECURITY_DEPOSIT', 'ADVANCE', 'PARTIAL'],
      default: 'MONTHLY_RENT',
    },
    upiId: { type: String, default: '', trim: true },
    payerVpa: { type: String, default: '', trim: true, maxlength: 120 },
    upiIntentUrl: { type: String, default: '' },
    redirectUrl: { type: String, default: '' },
    amount: { type: Number, required: true, min: 1 },
    amountPaise: { type: Number, required: true, min: 100 },
    status: {
      type: String,
      enum: ['INITIATED', 'PENDING', 'COMPLETED', 'FAILED', 'EXPIRED'],
      default: 'INITIATED',
      index: true,
    },
    providerOrderId: { type: String, default: '', trim: true },
    providerReferenceId: { type: String, default: '', trim: true },
    utrRef: { type: String, default: '', trim: true },
    checksumVerified: { type: Boolean, default: false },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    completedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);
PaymentGatewayTransactionSchema.index({ hostelId: 1, createdAt: -1 });
PaymentGatewayTransactionSchema.index({ hostelId: 1, residentId: 1, status: 1 });

export type RentInvoiceDoc = InferSchemaType<typeof RentInvoiceSchema>;
export type PaymentDoc = InferSchemaType<typeof PaymentSchema>;
export type ExpenseDoc = InferSchemaType<typeof ExpenseSchema>;
export type PaymentGatewayTransactionDoc = InferSchemaType<typeof PaymentGatewayTransactionSchema>;

export const RentInvoice =
  mongoose.models.RentInvoice || mongoose.model('RentInvoice', RentInvoiceSchema);
export const Payment = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
export const Expense = mongoose.models.Expense || mongoose.model('Expense', ExpenseSchema);
export const PaymentGatewayTransaction =
  mongoose.models.PaymentGatewayTransaction ||
  mongoose.model('PaymentGatewayTransaction', PaymentGatewayTransactionSchema);
