import { Router } from 'express';
import {
  Application,
  AuditLog,
  Coupon,
  FormCategory,
  GovernmentForm,
  KnowledgeDocument,
  Notification,
  Operator,
  Payment,
  SupportTicket,
  User,
} from '../database/models.js';
import { checkDatabaseHealth } from '../database/mongoose.js';
import { authenticate, recordAuditLog, requireRoles } from '../middleware/auth.js';
import { AppError, assertObjectId, asyncHandler, sendSuccess } from '../utils/errors.js';
import { storageService } from '../services/storage.service.js';
import { chunkTextForRag, isAIConfigured } from '../services/ai.service.js';
import { paymentService } from '../services/payment.service.js';
import { emailService } from '../services/email.service.js';
import { slugify } from '../utils/constants.js';
import { env } from '../config/env.js';
import { notifyUserEvent } from '../services/notification.service.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/metrics', asyncHandler(async (_req, res) => {
  const [users, operators, pendingOperators, forms, apps, completedApps, openTickets, revenueAgg, db] =
    await Promise.all([
      User.countDocuments({ deletedAt: null }),
      Operator.countDocuments({}),
      Operator.countDocuments({ status: 'PENDING' }),
      GovernmentForm.countDocuments({ deletedAt: null }),
      Application.countDocuments({ deletedAt: null }),
      Application.countDocuments({ status: 'COMPLETED', deletedAt: null }),
      SupportTicket.countDocuments({ status: 'OPEN' }),
      Payment.aggregate([
        { $match: { status: 'SUCCEEDED', isSandbox: false } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      checkDatabaseHealth(),
    ]);

  sendSuccess(res, {
    users: { total: users },
    operators: { total: operators, pendingApprovals: pendingOperators },
    forms: { total: forms },
    applications: { total: apps, completed: completedApps },
    support: { openTickets },
    revenue: { confirmedINR: revenueAgg[0]?.total || 0 },
    ai: { configured: isAIConfigured(), provider: env.aiProvider, model: env.aiModel || null },
    health: {
      database: db,
      storageDriver: storageService.activeDriver,
      paymentDriver: paymentService.activeDriver,
      emailConfigured: emailService.isConfigured,
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
}));

// Operators
router.get('/operators', asyncHandler(async (_req, res) => {
  const list = await Operator.find().populate('userId', 'fullName email phone').sort({ createdAt: -1 }).lean();
  sendSuccess(res, list.map((o) => ({ ...o, id: o._id.toString(), user: o.userId })));
}));

router.patch('/operators/:id/status', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'operator ID');
  const { status } = req.body;
  if (!['APPROVED', 'REJECTED', 'SUSPENDED'].includes(status)) throw AppError.badRequest('Invalid status');
  const op = await Operator.findByIdAndUpdate(
    req.params.id,
    { status, ...(status === 'APPROVED' ? { approvedAt: new Date(), approvedBy: req.user.id } : {}) },
    { new: true },
  );
  if (!op) throw AppError.notFound('Operator not found');
  const opUser = await User.findById(op.userId).lean();
  await notifyUserEvent({
    userId: op.userId,
    email: opUser?.email,
    phone: opUser?.phone,
    type: 'OPERATOR_NOTICE',
    title: `Operator Account ${status}`,
    body: `Your DigitalJanSeva Kendra (${op.registrationCode}) is now ${status}.`,
    linkPath: '/operator',
    ctaLabel: 'Open Operator Panel',
  });
  await recordAuditLog({ action: 'ADMIN_OPERATOR_STATUS', resourceType: 'operator', resourceId: op._id, req, metadata: { status } });
  sendSuccess(res, op);
}));

// Users
router.get('/users', asyncHandler(async (_req, res) => {
  const users = await User.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(100).lean();
  sendSuccess(res, users.map((u) => ({ ...u, id: u._id.toString() })));
}));

router.patch('/users/:id/status', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'user ID');
  const { status } = req.body;
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw AppError.badRequest('Status must be ACTIVE or SUSPENDED');
  const updated = await User.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!updated) throw AppError.notFound('User not found');
  await recordAuditLog({ action: 'ADMIN_USER_STATUS', resourceType: 'user', resourceId: req.params.id, req, metadata: { status } });
  await notifyUserEvent({
    userId: updated._id,
    email: updated.email,
    type: 'SECURITY_ALERT',
    title: `Account Status: ${status}`,
    body: status === 'SUSPENDED'
      ? 'Your DigitalJanSeva account has been temporarily suspended. Contact support at +91 7505640600 or ng318833@gmail.com.'
      : 'Your DigitalJanSeva account is active again. You may sign in and continue your work.',
    linkPath: '/login',
    ctaLabel: 'Open DigitalJanSeva',
  });
  sendSuccess(res, updated);
}));

// Forms management
router.get('/forms', asyncHandler(async (_req, res) => {
  const forms = await GovernmentForm.find({ deletedAt: null }).populate('categoryId', 'name slug').sort({ createdAt: -1 }).lean();
  sendSuccess(res, forms.map((f) => ({ ...f, id: f._id.toString(), category: f.categoryId })));
}));

router.patch('/forms/:id/status', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'form ID');
  const { status } = req.body;
  if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) throw AppError.badRequest('Invalid form status');
  const f = await GovernmentForm.findByIdAndUpdate(req.params.id, { status, lastVerifiedAt: new Date() }, { new: true });
  if (!f) throw AppError.notFound('Form not found');
  await recordAuditLog({ action: 'ADMIN_FORM_STATUS', resourceType: 'form', resourceId: f._id, req, metadata: { status } });
  sendSuccess(res, f);
}));

// Categories
router.post('/categories', asyncHandler(async (req, res) => {
  const { name, nameHi, description } = req.body;
  if (!name) throw AppError.badRequest('Category name is required');
  const cat = await FormCategory.create({ name, nameHi: nameHi || null, slug: slugify(name), description: description || null });
  sendSuccess(res, cat, { statusCode: 201 });
}));

// Knowledge Base (RAG)
router.get('/knowledge', asyncHandler(async (_req, res) => {
  const docs = await KnowledgeDocument.find().sort({ updatedAt: -1 }).lean();
  sendSuccess(res, docs.map((d) => ({ ...d, id: d._id.toString(), chunkCount: d.chunks?.length || 0 })));
}));

router.post('/knowledge', asyncHandler(async (req, res) => {
  const { title, sourceUrl, category, content } = req.body;
  if (!title || !category || !content) throw AppError.badRequest('Title, category, and content are required');
  const chunks = chunkTextForRag(content).map((c, idx) => ({ chunkIndex: idx, content: c }));
  const doc = await KnowledgeDocument.create({ title, sourceUrl: sourceUrl || null, category, content, chunks, isVerified: true, lastVerifiedAt: new Date() });
  await recordAuditLog({ action: 'ADMIN_KB_CREATE', resourceType: 'knowledge', resourceId: doc._id, req });
  sendSuccess(res, { ...doc.toJSON(), chunkCount: chunks.length }, { statusCode: 201 });
}));

router.delete('/knowledge/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'knowledge document ID');
  await KnowledgeDocument.findByIdAndDelete(req.params.id);
  await recordAuditLog({ action: 'ADMIN_KB_DELETE', resourceType: 'knowledge', resourceId: req.params.id, req });
  sendSuccess(res, { deleted: true });
}));

// Coupons
router.get('/coupons', asyncHandler(async (_req, res) => {
  const list = await Coupon.find().sort({ createdAt: -1 }).lean();
  sendSuccess(res, list.map((c) => ({ ...c, id: c._id.toString() })));
}));

router.post('/coupons', asyncHandler(async (req, res) => {
  const { code, description, discountType, discountValue, maxDiscount } = req.body;
  if (!code || !discountValue) throw AppError.badRequest('Code and discount value required');
  const coupon = await Coupon.create({
    code: String(code).toUpperCase().trim(),
    description: description || null,
    discountType: discountType === 'FLAT' ? 'FLAT' : 'PERCENT',
    discountValue: Number(discountValue),
    maxDiscount: maxDiscount ? Number(maxDiscount) : null,
  });
  sendSuccess(res, coupon, { statusCode: 201 });
}));

// Support Tickets
router.get('/tickets', asyncHandler(async (_req, res) => {
  const list = await SupportTicket.find().sort({ createdAt: -1 }).limit(100).lean();
  sendSuccess(res, list.map((t) => ({ ...t, id: t._id.toString() })));
}));

router.patch('/tickets/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id, 'ticket ID');
  const status = req.body.status;
  if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)) throw AppError.badRequest('Invalid ticket status');
  const t = await SupportTicket.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (t?.email) {
    await notifyUserEvent({
      userId: t.userId || null,
      email: t.email,
      type: 'SYSTEM_ANNOUNCEMENT',
      title: `Support Ticket ${t.ticketNo} — ${status}`,
      body: `Namaste ${t.name}, your support ticket "${t.subject}" is now marked as ${status}.`,
      linkPath: '/contact',
      ctaLabel: 'Contact Support',
    });
  }
  sendSuccess(res, t);
}));

// Audit Logs
router.get('/audit-logs', asyncHandler(async (_req, res) => {
  const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
  sendSuccess(res, logs.map((l) => ({ ...l, id: l._id.toString() })));
}));

export default router;
