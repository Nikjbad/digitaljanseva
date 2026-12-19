import mongoose from 'mongoose';

const { Schema } = mongoose;

const toJSONOptions = {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    return ret;
  },
};

// 1. User & Profile
const userProfileSchema = new Schema(
  {
    fatherName: { type: String, default: null },
    motherName: { type: String, default: null },
    dateOfBirth: { type: String, default: null },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY', null], default: null },
    category: { type: String, enum: ['GENERAL', 'OBC', 'SC', 'ST', 'EWS', 'OTHER', null], default: null },
    addressLine1: { type: String, default: null },
    addressLine2: { type: String, default: null },
    villageOrCity: { type: String, default: null },
    state: { type: String, default: null },
    district: { type: String, default: null },
    pinCode: { type: String, default: null },
    occupation: { type: String, default: null },
    annualIncome: { type: Number, default: null },
    education: { type: Array, default: [] },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, unique: true, sparse: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true },
    preferredLanguage: { type: String, enum: ['en', 'hi'], default: 'en' },
    roles: {
      type: [String],
      enum: ['USER', 'OPERATOR', 'ADMIN', 'SUPER_ADMIN'],
      default: ['USER'],
    },
    status: { type: String, enum: ['ACTIVE', 'SUSPENDED', 'DELETED'], default: 'ACTIVE', index: true },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    profile: { type: userProfileSchema, default: () => ({}) },
    consents: [
      {
        purpose: String,
        version: String,
        granted: Boolean,
        ipAddress: String,
        grantedAt: { type: Date, default: Date.now },
      },
    ],
    notificationPrefs: {
      type: Object,
      default: { emailUpdates: true, deadlineReminders: true, inAppAlerts: true },
    },
    lastLoginAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 2. Refresh Token & OTP
const refreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    ipAddress: String,
    userAgent: String,
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const otpCodeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    target: { type: String, required: true, index: true },
    purpose: {
      type: String,
      enum: ['EMAIL_VERIFICATION', 'PASSWORD_RESET', 'MFA_LOGIN'],
      required: true,
    },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// 3. Operator & Customers
const operatorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    businessName: { type: String, required: true, trim: true },
    registrationCode: { type: String, required: true, unique: true },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED'], default: 'PENDING', index: true },
    commissionPercent: { type: Number, default: 12 },
    state: { type: String, required: true },
    district: { type: String, required: true },
    address: { type: String, default: null },
    contactPhone: { type: String, default: null },
    branches: [
      {
        branchName: String,
        branchCode: String,
        address: String,
        state: String,
        district: String,
        pinCode: String,
        phone: String,
        isActive: { type: Boolean, default: true },
      },
    ],
    approvedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const customerSchema = new Schema(
  {
    operatorId: { type: Schema.Types.ObjectId, ref: 'Operator', required: true, index: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: null },
    state: { type: String, default: null },
    district: { type: String, default: null },
    address: { type: String, default: null },
    consentGiven: { type: Boolean, default: true },
    consentAt: { type: Date, default: Date.now },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 4. Document Vault (ImageKit + encrypted local fallback)
const documentTypeSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    nameHi: { type: String, default: null },
    category: { type: String, required: true, index: true },
    description: { type: String, default: null },
    isSensitive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const documentSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
    documentTypeId: { type: Schema.Types.ObjectId, ref: 'DocumentType', required: true },
    displayName: { type: String, required: true },
    originalFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storageDriver: { type: String, enum: ['local', 'imagekit'], required: true },
    storageKey: { type: String, required: true }, // local relative path or ImageKit filePath
    imagekitFileId: { type: String, default: null },
    checksumSha256: { type: String, required: true },
    isEncrypted: { type: Boolean, default: false },
    encryptionIv: { type: String, default: null },
    encryptionAuthTag: { type: String, default: null },
    verificationStatus: {
      type: String,
      enum: ['UPLOADED', 'OCR_EXTRACTED', 'USER_CONFIRMED', 'OFFICIALLY_VERIFIED'],
      default: 'UPLOADED',
    },
    accessLogs: [
      {
        actorId: Schema.Types.ObjectId,
        action: String,
        ipAddress: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 5. Dynamic Form Engine
const formCategorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    nameHi: { type: String, default: null },
    description: { type: String, default: null },
    icon: { type: String, default: 'FileText' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const formFieldSchema = new Schema(
  {
    fieldKey: { type: String, required: true },
    label: { type: String, required: true },
    labelHi: { type: String, default: null },
    fieldType: {
      type: String,
      enum: ['TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'RADIO', 'CHECKBOX', 'ADDRESS', 'FILE', 'PHOTOGRAPH', 'SIGNATURE', 'EDUCATION'],
      default: 'TEXT',
    },
    section: { type: String, default: 'General Details' },
    helpText: { type: String, default: null },
    required: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    options: { type: Array, default: null },
    conditionalOn: { type: Object, default: null },
    profileMappingKey: { type: String, default: null },
  },
  { _id: false },
);

const formVersionSchema = new Schema(
  {
    versionNumber: { type: Number, required: true },
    changeSummary: { type: String, default: 'Initial version' },
    fields: [formFieldSchema],
    requiredDocuments: [
      {
        documentTypeId: { type: Schema.Types.ObjectId, ref: 'DocumentType', required: true },
        isMandatory: { type: Boolean, default: true },
        notes: { type: String, default: null },
      },
    ],
    publishedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const governmentFormSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    titleHi: { type: String, default: null },
    shortDescription: { type: String, required: true },
    shortDescriptionHi: { type: String, default: null },
    description: { type: String, required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'FormCategory', required: true, index: true },
    governmentLevel: { type: String, enum: ['CENTRAL', 'STATE', 'UT'], default: 'CENTRAL', index: true },
    state: { type: String, default: null, index: true },
    department: { type: String, required: true },
    officialUrl: { type: String, default: null },
    openingDate: { type: Date, default: null },
    lastDate: { type: Date, default: null, index: true },
    govtFee: { type: Number, default: 0 },
    serviceCharge: { type: Number, default: 0 },
    eligibilityRules: { type: String, required: true },
    instructions: { type: String, required: true },
    status: { type: String, enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'], default: 'PUBLISHED', index: true },
    isPopular: { type: Boolean, default: false, index: true },
    currentVersionNo: { type: Number, default: 1 },
    versions: [formVersionSchema],
    lastVerifiedAt: { type: Date, default: Date.now },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 6. Applications & History
const applicationSchema = new Schema(
  {
    applicationNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    operatorId: { type: Schema.Types.ObjectId, ref: 'Operator', default: null, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    formId: { type: Schema.Types.ObjectId, ref: 'GovernmentForm', required: true },
    formVersionNo: { type: Number, required: true },
    pinnedSchema: { type: Object, required: true }, // Immutable snapshot of fields & required docs
    status: {
      type: String,
      enum: [
        'DRAFT',
        'DOCUMENTS_PENDING',
        'READY_FOR_REVIEW',
        'AWAITING_PAYMENT',
        'PREPARED',
        'SUBMITTED_EXTERNALLY',
        'UNDER_PROCESSING',
        'COMPLETED',
        'REJECTED',
        'CANCELLED',
      ],
      default: 'DRAFT',
      index: true,
    },
    paymentStatus: { type: String, default: 'PENDING' },
    fieldValues: { type: Object, default: {} }, // { [fieldKey]: { value, userConfirmed } }
    generatedPdfVersion: { type: Number, default: 0 },
    generatedAt: { type: Date, default: null },
    externalReference: { type: String, default: null },
    submittedExternallyAt: { type: Date, default: null },
    notes: { type: String, default: null },
    statusHistory: [
      {
        fromStatus: String,
        toStatus: String,
        changedById: Schema.Types.ObjectId,
        note: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 7. Payments & Coupons
const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    description: String,
    discountType: { type: String, enum: ['FLAT', 'PERCENT'], default: 'PERCENT' },
    discountValue: { type: Number, required: true },
    maxDiscount: { type: Number, default: null },
    minOrderAmount: { type: Number, default: 0 },
    usageLimit: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const paymentSchema = new Schema(
  {
    receiptNumber: { type: String, default: null },
    idempotencyKey: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    applicationId: { type: Schema.Types.ObjectId, ref: 'Application', default: null },
    gateway: { type: String, default: 'free_sandbox' },
    gatewayOrderId: { type: String, default: null },
    govtFee: { type: Number, default: 0 },
    platformFee: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
    status: { type: String, enum: ['PENDING', 'INITIATED', 'SUCCEEDED', 'FAILED', 'REFUNDED'], default: 'INITIATED' },
    isSandbox: { type: Boolean, default: true },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 8. AI Conversations & Knowledge Base (RAG)
const knowledgeDocSchema = new Schema(
  {
    title: { type: String, required: true },
    sourceUrl: { type: String, default: null },
    category: { type: String, required: true },
    language: { type: String, default: 'en' },
    content: { type: String, required: true },
    chunks: [{ chunkIndex: Number, content: String }],
    isVerified: { type: Boolean, default: true },
    lastVerifiedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const aiConversationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: 'New Conversation' },
    language: { type: String, default: 'en' },
    messages: [
      {
        role: { type: String, enum: ['user', 'assistant'] },
        content: String,
        sourcesJson: { type: Array, default: [] },
        provider: String,
        model: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true, toJSON: toJSONOptions },
);

// 9. Notifications, Audit Logs & Support Tickets
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, default: 'SYSTEM_ANNOUNCEMENT' },
    title: { type: String, required: true },
    body: { type: String, required: true },
    linkUrl: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const auditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: 'system' },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, default: null },
    ipAddress: { type: String, default: null },
    metadata: { type: Object, default: {} },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

const supportTicketSchema = new Schema(
  {
    ticketNo: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: null },
    category: { type: String, default: 'GENERAL' },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, default: 'OPEN' },
  },
  { timestamps: true, toJSON: toJSONOptions },
);

export const User = mongoose.model('User', userSchema);
export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
export const OtpCode = mongoose.model('OtpCode', otpCodeSchema);
export const Operator = mongoose.model('Operator', operatorSchema);
export const Customer = mongoose.model('Customer', customerSchema);
export const DocumentType = mongoose.model('DocumentType', documentTypeSchema);
export const UserDocument = mongoose.model('Document', documentSchema);
export const FormCategory = mongoose.model('FormCategory', formCategorySchema);
export const GovernmentForm = mongoose.model('GovernmentForm', governmentFormSchema);
export const Application = mongoose.model('Application', applicationSchema);
export const Coupon = mongoose.model('Coupon', couponSchema);
export const Payment = mongoose.model('Payment', paymentSchema);
export const KnowledgeDocument = mongoose.model('KnowledgeDocument', knowledgeDocSchema);
export const AIConversation = mongoose.model('AIConversation', aiConversationSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
