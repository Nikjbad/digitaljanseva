import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, FileCheck2, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatDateIN, formatINR } from '../utils/constants.js';
import { useAuth } from '../context/AuthContext.jsx';

export function FormDetailPage() {
  const { slug } = useParams();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const { data, isLoading } = useQuery({ queryKey: ['form', slug], queryFn: () => apiRequest(`/forms/${slug}`) });
  const form = data?.data;

  const start = async () => {
    if (!isAuthenticated) return navigate('/login', { state: { from: `/services/${slug}` } });
    setBusy(true);
    setErr('');
    try {
      const res = await apiRequest('/applications', { method: 'POST', body: JSON.stringify({ formId: form.id }) });
      navigate(`/dashboard/applications/${res.data.id}`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-5xl px-4 py-12"><div className="card h-80 animate-pulse bg-surface-secondary" /></div>;
  if (!form) return <div className="mx-auto max-w-lg px-4 py-20 text-center">Form not found. <Link to="/services" className="text-brand underline">Go back</Link></div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <Link to="/services" className="mb-5 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-brand"><ArrowLeft className="h-4 w-4" /> Back to Services</Link>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="card p-6">
            <span className="badge bg-brand-light text-brand">{form.governmentLevel === 'STATE' && form.state ? form.state : 'Central Govt'}</span>
            <h1 className="mt-2 text-2xl font-bold text-ink">{form.title}</h1>
            <p className="mt-1 text-sm text-ink-muted">{form.department}</p>
            <p className="mt-4 text-sm leading-relaxed text-ink">{form.description}</p>
            {form.officialUrl && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-brand/20 bg-brand-subtle p-3 text-xs">
                <ShieldCheck className="h-4 w-4 text-brand" />
                <a href={form.officialUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand underline">{form.officialUrl} <ExternalLink className="h-3 w-3" /></a>
              </div>
            )}
          </div>
          <div className="card p-6">
            <h2 className="mb-2 font-bold text-ink">Eligibility Rules</h2>
            <p className="whitespace-pre-line text-sm text-ink-muted">{form.eligibilityRules}</p>
          </div>
          <div className="card p-6">
            <h2 className="mb-3 font-bold text-ink">Required Documents</h2>
            <ul className="space-y-2">
              {(form.activeVersion?.requiredDocuments || []).map((rd, i) => (
                <li key={i} className="flex items-center justify-between rounded-lg border border-line bg-surface-secondary px-4 py-2.5 text-sm">
                  <span className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-brand" /> {rd.documentType?.name}</span>
                  <span className="badge bg-red-50 text-red-700">{rd.isMandatory ? 'Required' : 'Optional'}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-6">
            <h2 className="mb-2 font-bold text-ink">How to Apply</h2>
            <p className="whitespace-pre-line text-sm text-ink-muted">{form.instructions}</p>
          </div>
        </div>

        <div className="card sticky top-24 h-fit space-y-4 p-6">
          <h3 className="font-bold text-ink">Fee Summary</h3>
          <div className="space-y-2 border-y border-line py-3 text-sm">
            <div className="flex justify-between"><span className="text-ink-muted">Official Govt Fee</span><span>{Number(form.govtFee) === 0 ? 'Nil (per portal)' : formatINR(form.govtFee)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">DigitalJanSeva Service Fee</span><span className="font-medium text-ink">{formatINR(Number(form.serviceCharge) > 0 ? form.serviceCharge : 49)}</span></div>
            <div className="flex justify-between font-bold"><span>Total Estimate</span><span>{formatINR(Number(form.govtFee) + (Number(form.serviceCharge) > 0 ? Number(form.serviceCharge) : 49))}</span></div>
          </div>
          {form.lastDate && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">Last Date: {formatDateIN(form.lastDate)}</p>}
          {err && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{err}</p>}
          <button onClick={start} disabled={busy} className="btn-primary w-full py-3">{busy ? 'Preparing...' : 'Prepare Application Now'}</button>
          <p className="text-[11px] text-ink-muted">Generates a print-ready PDF checklist. Does not auto-submit to the external government portal.</p>
        </div>
      </div>
    </div>
  );
}
