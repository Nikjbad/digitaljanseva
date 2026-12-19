import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Download, Plus, ShieldAlert, Store, Trash2, Users } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatDateIN, formatINR } from '../utils/constants.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function NotificationsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifs'], queryFn: () => apiRequest('/notifications') });
  const items = data?.data?.items || [];
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">Notifications</h1>{items.length > 0 && <button onClick={async () => { await apiRequest('/notifications/read-all', { method: 'POST' }); qc.invalidateQueries({ queryKey: ['notifs'] }); }} className="btn-secondary py-1.5 text-xs">Mark all read</button>}</div>
      {items.length === 0 ? <div className="card p-10 text-center text-sm text-ink-muted"><Bell className="mx-auto mb-2 h-7 w-7 text-neutral-300" />No notifications.</div> : items.map((n) => (
        <div key={n.id} className="card p-4"><div className="flex justify-between"><h3 className="text-sm font-semibold">{n.title}</h3><span className="text-xs text-ink-muted">{formatDateIN(n.createdAt)}</span></div><p className="mt-1 text-sm text-ink-muted">{n.body}</p></div>
      ))}
    </div>
  );
}

export function PrivacySettingsPage() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const exportData = async () => {
    const res = await apiRequest('/profile/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'jansathi-data.json'; a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Privacy & Data Controls</h1>
      <div className="card space-y-2 p-6"><h2 className="font-semibold">Export Personal Data</h2><p className="text-sm text-ink-muted">Download a JSON copy of your profile, applications, and document metadata.</p><button onClick={exportData} className="btn-secondary"><Download className="h-4 w-4" /> Export JSON</button></div>
      <div className="card space-y-2 border-red-200 bg-red-50/40 p-6">
        <h2 className="flex items-center gap-2 font-semibold text-red-700"><ShieldAlert className="h-5 w-5" /> Delete Account Permanently</h2>
        <button onClick={async () => { if (window.confirm('Delete account and all uploaded files?')) { await apiRequest('/profile/account', { method: 'DELETE' }); await logout(); navigate('/'); } }} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white"><Trash2 className="h-4 w-4" /> Delete Account</button>
      </div>
    </div>
  );
}

export function OperatorDashboardPage() {
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const [cf, setCf] = useState({ fullName: '', phone: '', email: '', consentGiven: false });
  const { data } = useQuery({ queryKey: ['op-dash'], queryFn: () => apiRequest('/operators/dashboard') });
  const op = data?.data?.operator;
  const { data: custRes } = useQuery({ queryKey: ['op-cust'], queryFn: () => apiRequest('/operators/customers'), enabled: op?.status === 'APPROVED' });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="flex items-center gap-2"><Store className="h-6 w-6 text-brand" /><h1 className="text-2xl font-bold">{op?.businessName || 'Operator Panel'}</h1>{op?.status && <StatusBadge status={op.status} />}</div><p className="text-xs text-ink-muted">Code: {op?.registrationCode}</p></div>
        {op?.status === 'APPROVED' && <button onClick={() => setShow(!show)} className="btn-primary"><Plus className="h-4 w-4" /> Register Customer</button>}
      </div>
      {op?.status === 'PENDING' && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Your operator account is pending admin approval.</div>}
      {show && (
        <form onSubmit={async (e) => { e.preventDefault(); await apiRequest('/operators/customers', { method: 'POST', body: JSON.stringify(cf) }); setShow(false); setCf({ fullName: '', phone: '', email: '', consentGiven: false }); qc.invalidateQueries({ queryKey: ['op-cust'] }); }} className="card space-y-3 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input required placeholder="Full Name" value={cf.fullName} onChange={(e) => setCf({ ...cf, fullName: e.target.value })} className="input-field" />
            <input required placeholder="10-digit Mobile" value={cf.phone} onChange={(e) => setCf({ ...cf, phone: e.target.value })} className="input-field" />
            <input placeholder="Email (optional)" value={cf.email} onChange={(e) => setCf({ ...cf, email: e.target.value })} className="input-field" />
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-muted"><input type="checkbox" required checked={cf.consentGiven} onChange={(e) => setCf({ ...cf, consentGiven: e.target.checked })} className="accent-brand" /> Customer consent confirmed.</label>
          <button className="btn-primary">Save Customer</button>
        </form>
      )}
      <div className="card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><Users className="h-4 w-4 text-brand" /> Authorized Customers ({custRes?.data?.length || 0})</h2>
        {(custRes?.data || []).map((c) => <div key={c.id} className="flex justify-between border-t border-line py-2.5 text-sm"><span>{c.fullName}</span><span className="text-ink-muted">{c.phone}</span></div>)}
      </div>
    </div>
  );
}

export function AdminDashboardPage() {
  const qc = useQueryClient();
  const { data: metrics } = useQuery({ queryKey: ['admin-m'], queryFn: () => apiRequest('/admin/metrics') });
  const { data: ops } = useQuery({ queryKey: ['admin-ops'], queryFn: () => apiRequest('/admin/operators') });
  const m = metrics?.data;
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <h1 className="text-2xl font-bold">Admin Console</h1>
      {m && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="card p-4"><p className="text-2xl font-bold">{m.users.total}</p><p className="text-xs text-ink-muted">Users</p></div>
          <div className="card p-4"><p className="text-2xl font-bold">{m.forms.total}</p><p className="text-xs text-ink-muted">Published Forms</p></div>
          <div className="card p-4"><p className="text-2xl font-bold">{m.applications.total}</p><p className="text-xs text-ink-muted">Applications</p></div>
          <div className="card p-4"><p className="text-2xl font-bold">{formatINR(m.revenue.confirmedINR)}</p><p className="text-xs text-ink-muted">Confirmed Revenue</p></div>
          <div className="card p-4 text-xs sm:col-span-4 flex flex-wrap gap-4">
            <span>MongoDB: <strong className={m.health.database.ok ? 'text-brand' : 'text-red-600'}>{m.health.database.ok ? 'Connected' : 'Disconnected'}</strong></span>
            <span>Storage: <strong className="uppercase">{m.health.storageDriver}</strong></span>
            <span>AI: <strong>{m.ai.configured ? m.ai.provider : 'Unconfigured (.env)'}</strong></span>
            <span>Payments: <strong className="uppercase">{m.health.paymentDriver}</strong></span>
          </div>
        </div>
      )}
      <div className="card p-5">
        <h2 className="mb-3 font-semibold">Operator Approvals</h2>
        {(ops?.data || []).map((o) => (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3 text-sm">
            <div><p className="font-medium">{o.businessName} ({o.registrationCode})</p><p className="text-xs text-ink-muted">{o.user?.email} • {o.district}, {o.state}</p></div>
            <div className="flex items-center gap-2">
              <StatusBadge status={o.status} />
              {o.status === 'PENDING' && (
                <button onClick={async () => { await apiRequest(`/admin/operators/${o.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) }); qc.invalidateQueries({ queryKey: ['admin-ops'] }); }} className="btn-primary py-1 text-xs"><Check className="h-3.5 w-3.5" /> Approve</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
