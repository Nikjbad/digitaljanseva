import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Operator, OtpCode, RefreshToken, User } from '../database/models.js';
import { authenticate, authRateLimiter, recordAuditLog } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess, validateBody } from '../utils/errors.js';
import { generateNumericOtp, generateReferenceCode, generateSecureToken, sha256 } from '../utils/crypto.js';
import { emailService } from '../services/email.service.js';
import { notifyAdminAlert, notifyUserEvent } from '../services/notification.service.js';

const router = Router();

const indianPhoneSchema = z
  .string()
  .trim()
  .refine((value) => !value || /^(?:\+91[-\s]?|0)?[6-9]\d{9}$/.test(value), {
    message: 'Enter a valid 10-digit Indian mobile number',
  });

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must contain at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  phone: indianPhoneSchema.optional().or(z.literal('')),
  password: z
    .string()
    .min(8, 'Password must contain at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  preferredLanguage: z.enum(['en', 'hi']).default('en'),
  acceptPrivacyPolicy: z.literal(true),
  registerAsOperator: z.boolean().optional().default(false),
  businessName: z.string().trim().optional(),
  state: z.string().trim().optional(),
  district: z.string().trim().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit OTP code'),
  newPassword: z
    .string()
    .min(8, 'Password must contain at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, roles: user.roles, type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn },
  );
}

async function issueTokens(req, res, user, familyId = crypto.randomUUID()) {
  const accessToken = signAccessToken(user);
  const rawRefresh = generateSecureToken(48);
  await RefreshToken.create({
    userId: user._id,
    tokenHash: sha256(rawRefresh),
    familyId,
    ipAddress: req.ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 250),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });
  res.cookie('refreshToken', rawRefresh, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: `${env.apiPrefix}/auth`,
  });
  return { accessToken, refreshToken: rawRefresh };
}

function serializeUser(user, operator) {
  return {
    id: user._id.toString(),
    email: user.email,
    phone: user.phone || null,
    fullName: user.fullName,
    preferredLanguage: user.preferredLanguage,
    emailVerified: user.emailVerified,
    roles: user.roles,
    operatorId: operator?._id?.toString() || null,
    operatorStatus: operator?.status || null,
  };
}

router.post('/register', authRateLimiter, validateBody(registerSchema), asyncHandler(async (req, res) => {
  const { fullName, email, phone, password, preferredLanguage, registerAsOperator, businessName, state, district } = req.body;
  const exists = await User.findOne({ email });
  if (exists) throw AppError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  const roles = registerAsOperator ? ['OPERATOR'] : ['USER'];
  const user = await User.create({
    fullName,
    email,
    ...(phone ? { phone } : {}),
    passwordHash,
    preferredLanguage,
    roles,
    profile: { state: state || null, district: district || null },
    consents: [{ purpose: 'PRIVACY_POLICY_AND_TERMS', version: '1.0', granted: true, ipAddress: req.ip }],
  });

  let operator = null;
  if (registerAsOperator) {
    operator = await Operator.create({
      userId: user._id,
      businessName: businessName || `${fullName} Jan Seva Kendra`,
      registrationCode: generateReferenceCode('JSK'),
      status: 'PENDING',
      state: state || 'Uttar Pradesh',
      district: district || 'General',
      contactPhone: phone || null,
    });
  }

  const otp = generateNumericOtp(6);
  await OtpCode.create({
    userId: user._id,
    target: email,
    purpose: 'EMAIL_VERIFICATION',
    codeHash: sha256(otp),
    expiresAt: new Date(Date.now() + env.otpExpiresMinutes * 60 * 1000),
  });
  await emailService.sendOtpEmail(email, otp, 'Email Verification');
  await notifyUserEvent({
    userId: user._id,
    email: user.email,
    phone: user.phone,
    type: 'SYSTEM_ANNOUNCEMENT',
    title: registerAsOperator ? 'Operator Registration Received' : 'Welcome to DigitalJanSeva!',
    body: registerAsOperator
      ? `Namaste ${fullName}, your Jan Seva Kendra (${operator.registrationCode}) registration is received and awaiting admin approval.`
      : `Namaste ${fullName}, your DigitalJanSeva account is ready. Access 171+ government services and store documents securely.`,
    linkPath: registerAsOperator ? '/operator' : '/dashboard',
    sendEmail: false, // OTP email already sent immediately above
  });
  if (registerAsOperator && operator) {
    await notifyAdminAlert({
      subject: `New Operator Approval Request (${operator.registrationCode})`,
      body: `Business: ${operator.businessName}\nOwner: ${fullName} (${email}${phone ? `, ${phone}` : ''})\nLocation: ${operator.district}, ${operator.state}\n\nPlease review and approve/reject in Admin Panel.`,
      replyTo: email,
    });
  }

  const tokens = await issueTokens(req, res, user);
  await recordAuditLog({ actorId: user._id, actorEmail: user.email, action: 'AUTH_REGISTER', resourceType: 'user', resourceId: user._id, req });
  sendSuccess(res, { user: serializeUser(user, operator), ...tokens }, { statusCode: 201, message: 'Account created successfully.' });
}));

router.post('/login', authRateLimiter, validateBody(loginSchema), asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email, deletedAt: null }).select('+passwordHash');
  if (!user) throw AppError.unauthorized('Invalid email or password');
  if (user.status === 'SUSPENDED') throw AppError.forbidden('Account suspended');

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) throw AppError.unauthorized('Invalid email or password');

  user.lastLoginAt = new Date();
  await user.save();

  const operator = user.roles.includes('OPERATOR') ? await Operator.findOne({ userId: user._id }) : null;
  const tokens = await issueTokens(req, res, user);
  await recordAuditLog({ actorId: user._id, actorEmail: user.email, action: 'AUTH_LOGIN', resourceType: 'user', resourceId: user._id, req });
  sendSuccess(res, { user: serializeUser(user, operator), ...tokens });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const raw = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!raw) throw AppError.unauthorized('Refresh token missing');
  const stored = await RefreshToken.findOne({ tokenHash: sha256(String(raw)) });
  if (!stored || stored.expiresAt < new Date()) throw AppError.unauthorized('Invalid or expired refresh token');

  if (stored.revokedAt) {
    await RefreshToken.updateMany({ familyId: stored.familyId, revokedAt: null }, { revokedAt: new Date() });
    throw AppError.unauthorized('Token reuse detected. Please log in again.');
  }

  stored.revokedAt = new Date();
  await stored.save();

  const user = await User.findOne({ _id: stored.userId, deletedAt: null, status: 'ACTIVE' });
  if (!user) throw AppError.unauthorized('Account unavailable');
  const tokens = await issueTokens(req, res, user, stored.familyId);
  sendSuccess(res, tokens);
}));

router.post('/logout', asyncHandler(async (req, res) => {
  const raw = req.cookies?.refreshToken || req.body?.refreshToken;
  if (raw) {
    await RefreshToken.updateMany({ tokenHash: sha256(String(raw)), revokedAt: null }, { revokedAt: new Date() });
  }
  res.clearCookie('refreshToken', { path: `${env.apiPrefix}/auth` });
  sendSuccess(res, { loggedOut: true });
}));

router.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email, deletedAt: null });
  if (user) {
    const otp = generateNumericOtp(6);
    await OtpCode.create({
      userId: user._id,
      target: email,
      purpose: 'PASSWORD_RESET',
      codeHash: sha256(otp),
      expiresAt: new Date(Date.now() + env.otpExpiresMinutes * 60 * 1000),
    });
    await emailService.sendOtpEmail(email, otp, 'Password Reset');
  }
  sendSuccess(res, { requested: true }, { message: 'If an account exists, a 6-digit OTP has been sent.' });
}));

router.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), asyncHandler(async (req, res) => {
  const { email, code, newPassword } = req.body;
  const otpDoc = await OtpCode.findOne({
    target: String(email || '').toLowerCase(),
    purpose: 'PASSWORD_RESET',
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
  if (!otpDoc || otpDoc.attempts >= otpDoc.maxAttempts) throw AppError.badRequest('OTP expired or invalid');
  if (otpDoc.codeHash !== sha256(String(code || ''))) {
    otpDoc.attempts += 1;
    await otpDoc.save();
    throw AppError.badRequest('Incorrect OTP code');
  }
  otpDoc.consumedAt = new Date();
  await otpDoc.save();
  const passwordHash = await bcrypt.hash(String(newPassword), env.bcryptRounds);
  await User.updateOne({ email: otpDoc.target }, { passwordHash });
  if (otpDoc.userId) {
    await notifyUserEvent({
      userId: otpDoc.userId,
      email: otpDoc.target,
      type: 'SECURITY_ALERT',
      title: 'Password Changed Successfully',
      body: 'Your DigitalJanSeva password was just reset. If you did not do this, contact support immediately at +91 7505640600.',
      linkPath: '/login',
    });
  }
  sendSuccess(res, { reset: true }, { message: 'Password reset successfully.' });
}));

router.post('/verify-otp', authRateLimiter, authenticate, asyncHandler(async (req, res) => {
  const code = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(code)) throw AppError.badRequest('Enter a valid 6-digit OTP code');

  const otpDoc = await OtpCode.findOne({
    target: req.user.email,
    purpose: 'EMAIL_VERIFICATION',
    consumedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
  if (!otpDoc || otpDoc.attempts >= otpDoc.maxAttempts) {
    throw AppError.badRequest('OTP expired or invalid. Request a new code.');
  }
  if (otpDoc.codeHash !== sha256(code)) {
    otpDoc.attempts += 1;
    await otpDoc.save();
    throw AppError.badRequest('Incorrect OTP code');
  }
  otpDoc.consumedAt = new Date();
  await otpDoc.save();
  await User.updateOne({ _id: req.user.id }, { emailVerified: true });
  await notifyUserEvent({
    userId: req.user.id,
    email: req.user.email,
    type: 'SYSTEM_ANNOUNCEMENT',
    title: 'Email Verified Successfully',
    body: 'Your DigitalJanSeva email address is now verified. You will receive all OTPs, PDF-ready alerts, and application updates here.',
    linkPath: '/dashboard',
    ctaLabel: 'Open Dashboard',
  });
  sendSuccess(res, { emailVerified: true }, { message: 'Email verified successfully!' });
}));

router.post('/resend-otp', authRateLimiter, authenticate, asyncHandler(async (req, res) => {
  const otp = generateNumericOtp(6);
  await OtpCode.create({
    userId: req.user.id,
    target: req.user.email,
    purpose: 'EMAIL_VERIFICATION',
    codeHash: sha256(otp),
    expiresAt: new Date(Date.now() + env.otpExpiresMinutes * 60 * 1000),
  });
  const delivery = await emailService.sendOtpEmail(req.user.email, otp, 'Email Verification');
  sendSuccess(res, { sent: true, mode: delivery.mode }, { message: `Verification OTP sent to ${req.user.email}` });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  const operator = user?.roles.includes('OPERATOR') ? await Operator.findOne({ userId: user._id }) : null;
  sendSuccess(res, serializeUser(user, operator));
}));

export default router;
