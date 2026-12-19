import { Router } from 'express';
import crypto from 'crypto';
import { Application, GovernmentForm, Payment } from '../database/models.js';
import { authenticate } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { generateReferenceCode } from '../utils/crypto.js';
import { paymentService } from '../services/payment.service.js';
import { env } from '../config/env.js';
import { notifyUserEvent } from '../services/notification.service.js';
import { User } from '../database/models.js';

const router = Router();

router.post('/webhook/razorpay', asyncHandler(async (req, res) => {
  const sig = String(req.headers['x-razorpay-signature'] || '');
  if (!paymentService.verifyWebhookSignature(JSON.stringify(req.body), sig)) {
    throw AppError.unauthorized('Invalid webhook signature');
  }
  const orderId = req.body?.payload?.payment?.entity?.order_id;
  if (orderId && req.body?.event === 'payment.captured') {
    const updatedPay = await Payment.findOneAndUpdate(
      { gatewayOrderId: orderId },
      { status: 'SUCCEEDED', paidAt: new Date(), receiptNumber: generateReferenceCode('RCP') },
      { new: true },
    );
    if (updatedPay) {
      const payer = await User.findById(updatedPay.userId).lean();
      await notifyUserEvent({
        userId: updatedPay.userId,
        email: payer?.email,
        phone: payer?.phone,
        type: 'PAYMENT_CONFIRMATION',
        title: `Payment Received (${updatedPay.receiptNumber})`,
        body: `We confirmed your payment of INR ${updatedPay.totalAmount}. Receipt: ${updatedPay.receiptNumber}.`,
        linkPath: '/dashboard/payments',
        ctaLabel: 'View Receipt',
      });
    }
  }
  sendSuccess(res, { received: true });
}));

router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const list = await Payment.find({ userId: req.user.id })
    .populate({ path: 'applicationId', select: 'applicationNumber formId', populate: { path: 'formId', select: 'title' } })
    .sort({ createdAt: -1 })
    .lean();
  sendSuccess(res, list.map((p) => ({ ...p, id: p._id.toString() })));
}));

router.post('/create-order', asyncHandler(async (req, res) => {
  const app = await Application.findOne({ _id: req.body.applicationId, userId: req.user.id });
  if (!app) throw AppError.notFound('Application not found');
  const form = await GovernmentForm.findById(app.formId);
  const govtFee = form?.govtFee || 0;
  const platformFee = form?.serviceCharge > 0 ? form.serviceCharge : 49;
  const taxAmount = Math.round(((platformFee * env.defaultTaxRatePercent) / 100) * 100) / 100;
  const totalAmount = Math.round((govtFee + platformFee + taxAmount) * 100) / 100;

  const order = await paymentService.createOrder({ amountRupees: totalAmount, receipt: app.applicationNumber });
  const payment = await Payment.create({
    idempotencyKey: req.headers['idempotency-key'] || crypto.randomUUID(),
    userId: req.user.id,
    applicationId: app._id,
    gateway: order.gateway,
    gatewayOrderId: order.gatewayOrderId,
    govtFee,
    platformFee,
    taxAmount,
    totalAmount,
    isSandbox: order.isSandbox,
  });
  sendSuccess(res, { payment, ...order }, { statusCode: 201 });
}));

export default router;
