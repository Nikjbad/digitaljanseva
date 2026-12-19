import { env } from '../config/env.js';
import { generateReferenceCode, hmacSha256Hex, safeEqual } from '../utils/crypto.js';

export const paymentService = {
  get isRazorpayConfigured() {
    return env.paymentDriver === 'razorpay' && Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  },

  get activeDriver() {
    return this.isRazorpayConfigured ? 'razorpay' : 'free_sandbox';
  },

  async createOrder({ amountRupees, receipt }) {
    const amountPaise = Math.round(amountRupees * 100);
    if (this.isRazorpayConfigured) {
      const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
        body: JSON.stringify({ amount: amountPaise, currency: env.currency, receipt }),
      });
      if (!res.ok) throw new Error('Razorpay order creation failed');
      const order = await res.json();
      return {
        gateway: 'razorpay',
        gatewayOrderId: order.id,
        keyId: env.razorpayKeyId,
        amountPaise: order.amount,
        isSandbox: false,
      };
    }
    return {
      gateway: 'free_sandbox',
      gatewayOrderId: generateReferenceCode('SBX'),
      amountPaise,
      isSandbox: true,
    };
  },

  verifyWebhookSignature(rawBody, signature) {
    if (!env.razorpayWebhookSecret) return false;
    return safeEqual(hmacSha256Hex(rawBody, env.razorpayWebhookSecret), signature);
  },

  verifyPaymentSignature(orderId, paymentId, signature) {
    if (!env.razorpayKeySecret) return false;
    return safeEqual(hmacSha256Hex(`${orderId}|${paymentId}`, env.razorpayKeySecret), signature);
  },
};
