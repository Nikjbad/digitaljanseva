import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, FileText, FolderLock, MailCheck } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function OverviewPage() {
  const { user, refreshUser } = useAuth();
  const { data } = useQuery({ queryKey: ['overview'], queryFn: () => apiRequest('/analytics/overview') });
  const s = data?.data;

  const [otp, setOtp] = useState('');
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [busy, setBusy] = useState(false);

  const sendOtp = async () => {
    setBusy(true); setOtpErr(''); setOtpMsg('');
    try {
      const r = await apiRequest('/auth/resend-otp', { method: 'POST' });
      setOtpMsg(r.message || `OTP sent to ${user?.email}`);
    } catch (e) { setOtpErr(e.message); }
    finally { setBusy(false); }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setBusy(true); setOtpErr(''); setOtpMsg('');
    try {
      await apiRequest('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ code: otp.trim() }) });
      setOtpMsg('Email verified! You will receive all OTP & status emails here.');
      setOtp('');
      await refreshUser();
    } catch (e) { setOtpErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Dashboard Overview</h1>
          <p className="text-sm text-ink-muted">Your documents, drafts, and prepared PDFs in one place.</p>
        </div>
        <Link to="/services" className="btn-primary">New Application</Link>
      </div>

      {user && !user.emailVerified && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <MailCheck className="h-5 w-5" /> Verify your email ({user.email}) for instant OTP & PDF alerts
            </div>
            <button onClick={sendOtp} disabled={busy} className="btn-secondary py-1.5 text-xs">
              {busy ? 'Sending...' : 'Send / Resend OTP'}
            </button>
          </div>
          <form onSubmit={verifyOtp} className="mt-3 flex flex-wrap gap-2">
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              className="input-field w-48 bg-white py-1.5 text-xs"
              required
            />
            <button disabled={busy} className="btn-primary py-1.5 text-xs">Verify Email</button>
          </form>
          {otpMsg && <p className="mt-2 text-xs font-medium text-brand">{otpMsg}</p>}
          {otpErr && <p className="mt-2 text-xs font-medium text-red-700">{otpErr}</p>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ['Total Apps', s?.totalApps ?? 0, FileText],
          ['Completed', s?.completedApps ?? 0, CheckCircle2],
          ['In Progress', s?.pendingApps ?? 0, Clock],
          ['Documents', s?.docCount ?? 0, FolderLock],
        ].map(([label, val, Icon]) => (
          <div key={label} className="card p-5"><Icon className="mb-2 h-5 w-5 text-brand" /><p className="text-2xl font-bold">{val}</p><p className="text-xs text-ink-muted">{label}</p></div>
        ))}
      </div>
      <div className="card overflow-hidden">
        <div className="border-b border-line px-5 py-3.5 font-semibold text-ink">Recent Applications</div>
        {(s?.recentApps || []).length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">No applications yet. <Link to="/services" className="text-brand underline">Start one now</Link>.</div>
        ) : (
          <div className="divide-y divide-line">
            {s.recentApps.map((a) => (
              <Link key={a.id} to={`/dashboard/applications/${a.id}`} className="flex items-center justify-between px-5 py-4 hover:bg-surface-secondary">
                <div><p className="text-sm font-semibold">{a.form?.title}</p><p className="text-xs text-ink-muted">Ref: {a.applicationNumber}</p></div>
                <StatusBadge status={a.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
