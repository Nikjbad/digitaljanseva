import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

function parseSender(fromStr) {
  const match = String(fromStr || '').match(/^(.*?)<([^>]+)>$/);
  if (match) {
    return { name: match[1].replace(/"/g, '').trim() || 'DigitalJanSeva', email: match[2].trim() };
  }
  return { name: 'DigitalJanSeva', email: String(fromStr || env.supportEmail).trim() };
}

class EmailService {
  constructor() {
    this.transporter = null;
    if (env.emailDriver === 'smtp' && env.smtpHost && env.smtpUser && env.smtpPass) {
      this.transporter = nodemailer.createTransport({
        host: env.smtpHost,
        port: env.smtpPort,
        secure: env.smtpSecure,
        auth: { user: env.smtpUser, pass: env.smtpPass },
      });
    }
  }

  get activeDriver() {
    if (env.emailDriver === 'brevo' && env.brevoApiKey) return 'brevo';
    if (env.emailDriver === 'resend' && env.resendApiKey) return 'resend';
    if (this.transporter) return 'smtp';
    return 'dev_console';
  }

  get isConfigured() {
    return this.activeDriver !== 'dev_console';
  }

  async sendEmail({ to, subject, text, html, replyTo }) {
    if (!to) return { delivered: false, mode: 'missing_recipient' };

    try {
      // Production Recommended: Brevo Transactional HTTPS API (300 free emails/day, port 443 never blocked)
      if (this.activeDriver === 'brevo') {
        const recipients = (Array.isArray(to) ? to : [to]).map((email) => ({ email }));
        const sender = parseSender(env.emailFrom);
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'api-key': env.brevoApiKey,
          },
          body: JSON.stringify({
            sender,
            to: recipients,
            subject,
            textContent: text,
            ...(html ? { htmlContent: html } : {}),
            ...(replyTo ? { replyTo: { email: replyTo } } : {}),
          }),
        });
        if (!res.ok) {
          const err = await res.text().catch(() => '');
          console.warn('[Brevo API] Delivery warning:', res.status, err.slice(0, 220));
          return { delivered: false, mode: 'brevo_error', status: res.status };
        }
        return { delivered: true, mode: 'brevo' };
      }

      // Option 2: Resend HTTP API (3,000 free emails/month)
      if (this.activeDriver === 'resend') {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.resendApiKey}`,
          },
          body: JSON.stringify({
            from: env.emailFrom,
            to: Array.isArray(to) ? to : [to],
            subject,
            text,
            ...(html ? { html } : {}),
            ...(replyTo ? { reply_to: replyTo } : {}),
          }),
        });
        if (!res.ok) {
          const err = await res.text().catch(() => '');
          console.warn('[Resend] Delivery warning:', res.status, err.slice(0, 180));
          return { delivered: false, mode: 'resend_error' };
        }
        return { delivered: true, mode: 'resend' };
      }

      // Option 3: SMTP (Brevo SMTP relay or Gmail App Password)
      if (this.transporter) {
        await this.transporter.sendMail({
          from: env.emailFrom,
          to,
          subject,
          text,
          ...(html ? { html } : {}),
          ...(replyTo ? { replyTo } : {}),
        });
        return { delivered: true, mode: 'smtp' };
      }

      // Safe dev console fallback when API key isn't pasted yet
      console.log(`[DEV EMAIL] To: ${to} | Subject: ${subject} | ${String(text || '').slice(0, 200)}`);
      return { delivered: false, mode: 'dev_console' };
    } catch (err) {
      console.warn('[Email] Send error:', err?.message);
      return { delivered: false, mode: 'error' };
    }
  }

  wrapBrandHtml(title, bodyHtml, ctaLabel, ctaUrl) {
    const cta =
      ctaLabel && ctaUrl
        ? `<p style="margin:22px 0;"><a href="${ctaUrl}" style="background:#176B50;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${ctaLabel}</a></p>`
        : '';
    return `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E5E7EB;border-radius:12px;background:#ffffff;">
        <div style="border-bottom:2px solid #176B50;padding-bottom:12px;margin-bottom:18px;">
          <h2 style="color:#176B50;margin:0;font-size:20px;">DigitalJanSeva</h2>
          <p style="color:#666666;margin:2px 0 0;font-size:12px;">डिजिटल जनसेवा — Unified Citizen Services</p>
        </div>
        <h3 style="color:#171717;margin:0 0 10px;font-size:16px;">${title}</h3>
        <div style="color:#333333;font-size:14px;line-height:1.6;">${bodyHtml}</div>
        ${cta}
        <hr style="border:none;border-top:1px solid #E5E7EB;margin:22px 0 14px;" />
        <p style="color:#666666;font-size:12px;margin:0;">Need help? Call/WhatsApp <strong>+91 ${env.supportPhone}</strong> or email <strong>${env.supportEmail}</strong>.</p>
      </div>
    `;
  }

  async sendOtpEmail(to, otpCode, purposeLabel) {
    const subject = `DigitalJanSeva OTP: ${otpCode} (${purposeLabel})`;
    const text = `Your DigitalJanSeva ${purposeLabel} OTP is ${otpCode}. Valid for ${env.otpExpiresMinutes} minutes. Never share this OTP with anyone.`;
    const html = this.wrapBrandHtml(
      `${purposeLabel} Verification Code`,
      `<p>Use the 6-digit code below to complete your request:</p>
       <div style="font-size:30px;letter-spacing:8px;font-weight:700;color:#176B50;background:#DCEFE6;padding:14px;border-radius:8px;text-align:center;margin:16px 0;">${otpCode}</div>
       <p style="font-size:12px;color:#666666;">Expires in ${env.otpExpiresMinutes} minutes. Do not share this code with anyone.</p>`,
    );
    return this.sendEmail({ to, subject, text, html });
  }
}

export const emailService = new EmailService();
