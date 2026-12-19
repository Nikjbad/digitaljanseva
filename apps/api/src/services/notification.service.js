import { Notification } from '../database/models.js';
import { emailService } from './email.service.js';
import { env } from '../config/env.js';

/**
 * 100% FREE Forever Telegram Bot API sender (zero approval, zero monthly fee).
 * Setup: Message @BotFather on Telegram -> /newbot -> paste token & your chat ID in .env.
 */
async function sendTelegramMessage(chatId, text) {
  if (!env.telegramBotToken || !chatId) return { delivered: false, mode: 'disabled' };
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: String(text).slice(0, 4000),
          disable_web_page_preview: true,
        }),
      },
    );
    return { delivered: res.ok, mode: res.ok ? 'telegram' : 'telegram_error' };
  } catch {
    return { delivered: false, mode: 'telegram_error' };
  }
}

/**
 * Optional Fast2SMS sender (Indian mobile SMS, pay-as-you-go / free trial credits).
 * Silently skipped when SMS_API_KEY is empty.
 */
async function sendSmsMessage(phone, message) {
  if (!env.smsApiKey || !phone) return { delivered: false, mode: 'disabled' };
  const digits = String(phone).replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return { delivered: false, mode: 'invalid_phone' };
  try {
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: env.smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'q',
        message: String(message).slice(0, 160),
        language: 'english',
        numbers: digits,
      }),
    });
    return { delivered: res.ok, mode: res.ok ? 'fast2sms' : 'sms_error' };
  } catch {
    return { delivered: false, mode: 'sms_error' };
  }
}

/**
 * Optional official Meta WhatsApp Cloud API sender.
 */
async function sendWhatsAppText(toPhone, text) {
  if (!env.whatsappAccessToken || !env.whatsappPhoneNumberId || !toPhone) {
    return { delivered: false, mode: 'disabled' };
  }
  const digits = String(toPhone).replace(/\D/g, '');
  const formatted = digits.length === 10 ? `91${digits}` : digits;
  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${env.whatsappPhoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.whatsappAccessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: formatted,
          type: 'text',
          text: { body: String(text).slice(0, 1000) },
        }),
      },
    );
    return { delivered: res.ok, mode: res.ok ? 'whatsapp_cloud' : 'whatsapp_error' };
  } catch {
    return { delivered: false, mode: 'whatsapp_error' };
  }
}

/**
 * Centralized event-driven notification dispatcher:
 * 1. In-App Notification (always saved in MongoDB)
 * 2. Email (Gmail SMTP / Brevo 300/day free / Resend 3000/mo free)
 * 3. Telegram Bot (100% free instant alerts when configured)
 * 4. SMS (Fast2SMS optional)
 * 5. WhatsApp Cloud API (optional)
 */
export async function notifyUserEvent({
  userId,
  email,
  phone,
  telegramChatId,
  type = 'APPLICATION_UPDATE',
  title,
  body,
  linkPath = '/dashboard',
  ctaLabel = 'Open Dashboard',
  sendEmail = true,
  sendSms = false,
  sendWhatsApp = false,
}) {
  try {
    if (userId) {
      await Notification.create({
        userId,
        type,
        title,
        body,
        linkUrl: linkPath,
      });
    }
  } catch (err) {
    console.warn('[Notify] In-app save warning:', err?.message);
  }

  const fullLink = linkPath.startsWith('http') ? linkPath : `${env.appUrl}${linkPath}`;

  setImmediate(async () => {
    if (sendEmail && email) {
      await emailService.sendEmail({
        to: email,
        subject: `DigitalJanSeva: ${title}`,
        text: `${title}\n\n${body}\n\nOpen: ${fullLink}`,
        html: emailService.wrapBrandHtml(title, `<p>${body.replace(/\n/g, '<br/>')}</p>`, ctaLabel, fullLink),
      });
    }
    if (telegramChatId) {
      await sendTelegramMessage(telegramChatId, `DigitalJanSeva\n${title}\n${body}\n${fullLink}`);
    }
    if (sendSms && phone) {
      await sendSmsMessage(phone, `DigitalJanSeva: ${title} - ${body}`);
    }
    if (sendWhatsApp && phone) {
      await sendWhatsAppText(phone, `*DigitalJanSeva*\n${title}\n${body}\n${fullLink}`);
    }
  });
}

/**
 * Instant Admin Alerts via BOTH Email (ng318833@gmail.com) AND free Telegram Bot!
 */
export async function notifyAdminAlert({ subject, body, replyTo }) {
  setImmediate(async () => {
    await Promise.all([
      emailService.sendEmail({
        to: env.adminNotifyEmail,
        subject: `[DigitalJanSeva Admin] ${subject}`,
        text: body,
        html: emailService.wrapBrandHtml(subject, `<p>${body.replace(/\n/g, '<br/>')}</p>`),
        replyTo,
      }),
      sendTelegramMessage(env.telegramAdminChatId, `🔔 DigitalJanSeva Alert\n${subject}\n\n${body}`),
    ]);
  });
}
