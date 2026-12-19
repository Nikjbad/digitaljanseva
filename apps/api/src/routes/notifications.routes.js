import { Router } from 'express';
import { Application, GovernmentForm, Notification, SupportTicket, UserDocument } from '../database/models.js';
import { authenticate, optionalAuth, aiRateLimiter } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { generateReferenceCode } from '../utils/crypto.js';
import { notifyAdminAlert, notifyUserEvent } from '../services/notification.service.js';
import { isAIConfigured } from '../services/ai.service.js';
import { env } from '../config/env.js';

const router = Router();

// Public contact info endpoint (so frontend stays synced with .env)
router.get('/contact-info', (_req, res) => {
  sendSuccess(res, {
    phone: env.supportPhone,
    email: env.supportEmail,
    whatsappUrl: `https://wa.me/91${env.supportPhone.replace(/\D/g, '')}`,
  });
});

// Intelligent Contact Assistant: classifies issue, answers quick questions, finds matching service & suggests WhatsApp/ticket draft
router.post('/smart-contact', optionalAuth, aiRateLimiter, asyncHandler(async (req, res) => {
  const query = String(req.body?.message || '').trim();
  if (query.length < 3) throw AppError.badRequest('Please describe your question or issue.');

  // Match up to 3 relevant services from MongoDB
  const tokens = query
    .toLowerCase()
    .replace(/[^\w\s\u0900-\u097F]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2)
    .slice(0, 4);

  let matchedServices = [];
  if (tokens.length > 0) {
    const rx = new RegExp(tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
    const docs = await GovernmentForm.find({
      status: 'PUBLISHED',
      deletedAt: null,
      $or: [{ title: rx }, { titleHi: rx }, { department: rx }],
    })
      .select('title slug officialUrl serviceCharge')
      .limit(3)
      .lean();
    matchedServices = docs.map((d) => ({
      title: d.title,
      slug: d.slug,
      officialUrl: d.officialUrl,
      serviceCharge: d.serviceCharge,
    }));
  }

  // Deterministic smart classification fallback
  const lq = query.toLowerCase();
  let category = 'GENERAL';
  let priority = 'MEDIUM';
  if (/payment|refund|paid|razorpay|paisa|fee|charge/.test(lq)) { category = 'PAYMENT'; priority = 'HIGH'; }
  else if (/otp|login|password|account|error|bug|upload/.test(lq)) { category = 'TECHNICAL'; priority = 'HIGH'; }
  else if (/operator|kendra|center|branch|commission/.test(lq)) { category = 'OPERATOR'; priority = 'MEDIUM'; }
  else if (/kamal|pan|aadhaar|ayushman|scholarship|ssc|pm-kisan|certificate|ration/.test(lq)) { category = 'SCHEME_HELP'; priority = 'LOW'; }

  let aiReply = `We understand your query belongs to ${category}. You can submit a support ticket below (sent straight to ${env.supportEmail}) or reach us directly on WhatsApp/Call at +91 ${env.supportPhone}.`;
  let suggestedSubject = `${category}: ${query.slice(0, 60)}`;
  let recommendedChannel = priority === 'HIGH' ? 'WHATSAPP_OR_CALL' : 'TICKET_OR_EMAIL';
  let usedAI = false;

  if (isAIConfigured()) {
    try {
      const endpoint = `${env.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 15000);
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.aiApiKey}` },
        body: JSON.stringify({
          model: env.aiModel,
          temperature: 0.2,
          max_tokens: 400,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: `You are DigitalJanSeva Smart Contact Assistant (India). Respond ONLY in JSON with keys: {"reply": string (helpful 2-3 sentence answer in same language as user: English/Hindi/Hinglish; never invent fees/deadlines; remind user support phone is +91 ${env.supportPhone} and email is ${env.supportEmail}), "category": "GENERAL"|"PAYMENT"|"TECHNICAL"|"OPERATOR"|"SCHEME_HELP", "priority": "LOW"|"MEDIUM"|"HIGH", "suggestedSubject": string (max 70 chars), "recommendedChannel": "WHATSAPP_OR_CALL"|"TICKET_OR_EMAIL"}.`,
            },
            { role: 'user', content: query },
          ],
        }),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        const raw = j.choices?.[0]?.message?.content;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.reply) aiReply = parsed.reply;
          if (parsed.category) category = parsed.category;
          if (parsed.priority) priority = parsed.priority;
          if (parsed.suggestedSubject) suggestedSubject = parsed.suggestedSubject;
          if (parsed.recommendedChannel) recommendedChannel = parsed.recommendedChannel;
          usedAI = true;
        }
      }
    } catch {
      // Fall back cleanly to deterministic triage
    }
  }

  const whatsappText = encodeURIComponent(`Namaste DigitalJanSeva Team, [${category} - ${priority}] ${query}`);
  sendSuccess(res, {
    reply: aiReply,
    category,
    priority,
    suggestedSubject,
    recommendedChannel,
    usedAI,
    matchedServices,
    contact: {
      phone: env.supportPhone,
      email: env.supportEmail,
      whatsappLink: `https://wa.me/91${env.supportPhone.replace(/\D/g, '')}?text=${whatsappText}`,
    },
  });
}));

// Support ticket creation -> auto emails BOTH the user (receipt) AND admin (ng318833@gmail.com)
router.post('/support-ticket', optionalAuth, asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message, category = 'GENERAL' } = req.body;
  if (!name || !email || !subject || !message) {
    throw AppError.badRequest('Name, email, subject, and message are required.');
  }
  const ticket = await SupportTicket.create({
    ticketNo: generateReferenceCode('TKT'),
    userId: req.user?.id || null,
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    phone: phone ? String(phone).trim() : null,
    category,
    subject: String(subject).trim(),
    message: String(message).trim(),
  });

  // 1. Auto-confirmation to Citizen
  await notifyUserEvent({
    userId: req.user?.id || null,
    email: ticket.email,
    phone: ticket.phone,
    type: 'SYSTEM_ANNOUNCEMENT',
    title: `Support Request Received (${ticket.ticketNo})`,
    body: `Namaste ${ticket.name},\nWe received your request regarding "${ticket.subject}". Our team will get back to you shortly.\nFor urgent help, call/WhatsApp +91 ${env.supportPhone}.`,
    linkPath: '/contact',
    ctaLabel: 'Contact DigitalJanSeva',
  });

  // 2. Instant alert to Admin (ng318833@gmail.com)
  await notifyAdminAlert({
    subject: `New Support Ticket ${ticket.ticketNo} (${category})`,
    body: `From: ${ticket.name} (${ticket.email}${ticket.phone ? `, ${ticket.phone}` : ''})\nSubject: ${ticket.subject}\n\nMessage:\n${ticket.message}`,
    replyTo: ticket.email,
  });

  sendSuccess(res, { ticketNo: ticket.ticketNo }, { statusCode: 201, message: 'Ticket submitted! Confirmation sent automatically.' });
}));

router.use(authenticate);

router.get('/overview', asyncHandler(async (req, res) => {
  const [totalApps, completedApps, pendingApps, docCount, recentApps] = await Promise.all([
    Application.countDocuments({ userId: req.user.id, deletedAt: null }),
    Application.countDocuments({ userId: req.user.id, status: 'COMPLETED', deletedAt: null }),
    Application.countDocuments({
      userId: req.user.id,
      status: { $in: ['DRAFT', 'DOCUMENTS_PENDING', 'READY_FOR_REVIEW', 'PREPARED'] },
      deletedAt: null,
    }),
    UserDocument.countDocuments({ userId: req.user.id, deletedAt: null }),
    Application.find({ userId: req.user.id, deletedAt: null })
      .populate('formId', 'title slug')
      .sort({ updatedAt: -1 })
      .limit(5)
      .lean(),
  ]);
  sendSuccess(res, {
    totalApps,
    completedApps,
    pendingApps,
    docCount,
    recentApps: recentApps.map((a) => ({ ...a, id: a._id.toString(), form: a.formId })),
  });
}));

router.get('/', asyncHandler(async (req, res) => {
  const items = await Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(40).lean();
  const unreadCount = items.filter((n) => !n.readAt).length;
  sendSuccess(res, { items: items.map((n) => ({ ...n, id: n._id.toString() })), unreadCount });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, readAt: null }, { readAt: new Date() });
  sendSuccess(res, { readAll: true });
}));

export default router;
