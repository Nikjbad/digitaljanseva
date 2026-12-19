import { Router } from 'express';
import { Application, Customer, Operator } from '../database/models.js';
import { authenticate, recordAuditLog, requireApprovedOperator, requireRoles } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { notifyUserEvent } from '../services/notification.service.js';

const router = Router();
router.use(authenticate, requireRoles('OPERATOR', 'ADMIN', 'SUPER_ADMIN'));

router.get('/dashboard', asyncHandler(async (req, res) => {
  const operator = await Operator.findOne({ userId: req.user.id }).lean();
  if (!operator) throw AppError.notFound('Operator profile not found');

  const [customerCount, totalApps, pendingApps] = await Promise.all([
    Customer.countDocuments({ operatorId: operator._id, deletedAt: null }),
    Application.countDocuments({ operatorId: operator._id, deletedAt: null }),
    Application.countDocuments({ operatorId: operator._id, status: { $in: ['DRAFT', 'PREPARED', 'DOCUMENTS_PENDING'] }, deletedAt: null }),
  ]);

  sendSuccess(res, {
    operator: { ...operator, id: operator._id.toString() },
    stats: { customerCount, totalApps, pendingApps, dailyRevenue: 0, monthlyRevenue: 0 },
  });
}));

router.get('/customers', requireApprovedOperator, asyncHandler(async (req, res) => {
  const list = await Customer.find({ operatorId: req.user.operatorId, deletedAt: null }).sort({ createdAt: -1 }).lean();
  sendSuccess(res, list.map((c) => ({ ...c, id: c._id.toString() })));
}));

router.post('/customers', requireApprovedOperator, asyncHandler(async (req, res) => {
  const { fullName, phone, email, consentGiven } = req.body;
  if (!consentGiven) throw AppError.badRequest('Customer consent is required');
  const customer = await Customer.create({
    operatorId: req.user.operatorId,
    fullName,
    phone,
    email: email || null,
    consentGiven: true,
    consentAt: new Date(),
  });
  await recordAuditLog({ action: 'OPERATOR_CUSTOMER_REGISTER', resourceType: 'customer', resourceId: customer._id, req });
  if (customer.email) {
    await notifyUserEvent({
      userId: null,
      email: customer.email,
      phone: customer.phone,
      type: 'OPERATOR_NOTICE',
      title: 'Registered at DigitalJanSeva Kendra',
      body: `Namaste ${customer.fullName}, you have been registered with your consent at an authorized DigitalJanSeva Kendra for assisted application preparation.`,
      linkPath: '/services',
      ctaLabel: 'Browse Services',
    });
  }
  sendSuccess(res, { ...customer.toJSON(), id: customer._id.toString() }, { statusCode: 201 });
}));

export default router;
