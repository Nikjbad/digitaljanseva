import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, CheckCircle2, Mail, MessageCircle, Phone, Send, Sparkles } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatINR } from '../utils/constants.js';

const SUPPORT_PHONE = '7505640600';
const SUPPORT_EMAIL = 'ng318833@gmail.com';

export function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-14">
      <h1 className="text-3xl font-bold text-ink">Help Center</h1>
      {[
        ['How does ImageKit secure my files?', 'Uploaded PDFs and IDs are stored as private ImageKit files and served only via short-lived signed URLs.'],
        ['Do I get automatic updates & OTP messages?', 'Yes! DigitalJanSeva automatically sends OTPs, draft confirmations, PDF-ready alerts, operator approvals, and support receipts via in-app + Email (and WhatsApp Cloud API when connected).'],
        ['Does DigitalJanSeva submit forms automatically?', 'No. It builds a clean, print-ready A4 PDF summary that you submit on the official government portal.'],
        ['Need direct help?', `Call or WhatsApp us at +91 ${SUPPORT_PHONE} or email ${SUPPORT_EMAIL}.`],
      ].map(([q, a]) => (
        <div key={q} className="card p-5"><h3 className="font-semibold text-ink">{q}</h3><p className="mt-1 text-sm text-ink-muted">{a}</p></div>
      ))}
    </div>
  );
}

export function ContactPage() {
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [smart, setSmart] = useState(null);

  const [f, setF] = useState({ name: '', email: '', phone: '', category: 'GENERAL', subject: '', message: '' });
  const [ticket, setTicket] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const askSmartAssistant = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/notifications/smart-contact', {
        method: 'POST',
        body: JSON.stringify({ message: aiQuery.trim() }),
      });
      setSmart(res.data);
      // Intelligently pre-fill the ticket form for zero extra typing!
      setF((prev) => ({
        ...prev,
        category: res.data.category || prev.category,
        subject: res.data.suggestedSubject || prev.subject,
        message: aiQuery.trim(),
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const submitTicket = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      const res = await apiRequest('/notifications/support-ticket', {
        method: 'POST',
        body: JSON.stringify(f),
      });
      setTicket(res.data.ticketNo);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-ink">Contact DigitalJanSeva</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Get instant AI-guided help or reach our support desk directly on Call, WhatsApp, or Email.
        </p>
      </div>

      {/* Direct Contact Cards */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <a
          href={`tel:+91${SUPPORT_PHONE}`}
          className="card flex items-center gap-3.5 p-5 transition-colors hover:border-brand"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-ink-muted">Call Support</p>
            <p className="text-base font-bold text-ink">+91 {SUPPORT_PHONE}</p>
          </div>
        </a>

        <a
          href={`https://wa.me/91${SUPPORT_PHONE}?text=${encodeURIComponent('Namaste DigitalJanSeva Team, mujhe service ke baare mein help chahiye.')}`}
          target="_blank"
          rel="noreferrer"
          className="card flex items-center gap-3.5 p-5 transition-colors hover:border-brand"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-ink-muted">WhatsApp Chat</p>
            <p className="text-base font-bold text-ink">+91 {SUPPORT_PHONE}</p>
          </div>
        </a>

        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="card flex items-center gap-3.5 p-5 transition-colors hover:border-brand"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-light text-brand">
            <Mail className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-ink-muted">Email Support</p>
            <p className="truncate text-sm font-bold text-ink">{SUPPORT_EMAIL}</p>
          </div>
        </a>
      </div>

      {error && <div className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* AI Smart Contact Triage */}
        <div className="card h-fit space-y-4 border-brand/30 bg-brand-subtle p-6">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Smart AI Contact Assistant</h2>
              <p className="text-xs text-ink-muted">Ask in Hindi, English, or Hinglish for instant guidance.</p>
            </div>
          </div>

          <form onSubmit={askSmartAssistant} className="space-y-3">
            <textarea
              rows={3}
              required
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder="Example: Mujhe UP CM Kamal Yojana ke liye kya documents chahiye? ya Mera OTP nahi aa raha."
              className="input-field bg-white"
            />
            <button disabled={aiLoading} className="btn-primary w-full">
              <Bot className="h-4 w-4" /> {aiLoading ? 'Analyzing...' : 'Get Instant Smart Help'}
            </button>
          </form>

          {smart && (
            <div className="space-y-3 rounded-xl border border-line bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge bg-brand-light text-brand">{smart.category}</span>
                <span className={`badge ${smart.priority === 'HIGH' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
                  {smart.priority} Priority
                </span>
                <span className="text-[11px] text-ink-muted">
                  Best channel: <strong>{smart.recommendedChannel === 'WHATSAPP_OR_CALL' ? 'WhatsApp / Call' : 'Ticket / Email'}</strong>
                </span>
              </div>
              <p className="leading-relaxed text-ink">{smart.reply}</p>

              {smart.matchedServices?.length > 0 && (
                <div className="border-t border-line pt-2.5">
                  <p className="mb-1.5 text-xs font-semibold text-ink-muted">Matching Services Found:</p>
                  <div className="space-y-1.5">
                    {smart.matchedServices.map((s) => (
                      <Link
                        key={s.slug}
                        to={`/services/${s.slug}`}
                        className="flex items-center justify-between rounded-lg bg-surface-secondary px-3 py-1.5 text-xs hover:bg-brand-light"
                      >
                        <span className="font-medium text-ink">{s.title}</span>
                        <span className="font-semibold text-brand">{formatINR(s.serviceCharge)} →</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <a
                href={smart.contact?.whatsappLink}
                target="_blank"
                rel="noreferrer"
                className="btn-soft w-full py-2 text-xs"
              >
                <MessageCircle className="h-4 w-4" /> Send This Query on WhatsApp (Pre-filled)
              </a>
              <p className="text-[11px] text-ink-muted">
                We also pre-filled the support ticket form on the right for you →
              </p>
            </div>
          )}
        </div>

        {/* Support Ticket Form (Auto-sends email to user AND ng318833@gmail.com) */}
        <div className="card p-6">
          <h2 className="mb-1 text-base font-bold text-ink">Send a Support Ticket</h2>
          <p className="mb-4 text-xs text-ink-muted">
            Instant auto-confirmation sent to your email & alerted to {SUPPORT_EMAIL}.
          </p>

          {ticket ? (
            <div className="rounded-xl bg-brand-subtle p-8 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-brand" />
              <h3 className="mt-2 text-lg font-bold text-ink">Request Received!</h3>
              <p className="mt-1 text-sm text-ink-muted">
                Ticket ID: <strong className="text-ink">{ticket}</strong>
              </p>
              <p className="mt-2 text-xs text-ink-muted">
                For faster help, call or WhatsApp <strong>+91 {SUPPORT_PHONE}</strong>.
              </p>
            </div>
          ) : (
            <form onSubmit={submitTicket} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required placeholder="Your Full Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="input-field" />
                <input type="email" required placeholder="Your Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="input-field" />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input placeholder="Mobile / WhatsApp (10 digits)" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="input-field" />
                <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="input-field">
                  <option value="GENERAL">General Help</option>
                  <option value="SCHEME_HELP">Scheme / Form Help</option>
                  <option value="PAYMENT">Payment Issue</option>
                  <option value="TECHNICAL">OTP / Login / Technical</option>
                  <option value="OPERATOR">Jan Seva Operator</option>
                </select>
              </div>
              <input required placeholder="Subject" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} className="input-field" />
              <textarea required rows={4} placeholder="Describe your problem..." value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className="input-field" />
              <button disabled={sending} className="btn-primary w-full">
                <Send className="h-4 w-4" /> {sending ? 'Sending...' : 'Submit Ticket & Auto-Notify'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-14 text-sm text-ink-muted">
      <h1 className="text-3xl font-bold text-ink">Privacy Policy</h1>
      <p>DigitalJanSeva follows DPDP Act principles: data minimization, private document storage (ImageKit signed private URLs or AES-256-GCM encrypted local storage), and one-click data export & permanent deletion.</p>
      <p>We never store Aadhaar OTPs or bank PINs. For privacy requests, contact <strong>{SUPPORT_EMAIL}</strong> or call <strong>+91 {SUPPORT_PHONE}</strong>.</p>
    </div>
  );
}
