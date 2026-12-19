import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Printer, Save } from 'lucide-react';
import { apiRequest, downloadBlob } from '../services/api.js';
import { formatDateIN } from '../utils/constants.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function ApplicationsPage() {
  const { data } = useQuery({ queryKey: ['my-apps'], queryFn: () => apiRequest('/applications') });
  const apps = data?.data || [];
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">My Applications</h1><Link to="/services" className="btn-primary">New Application</Link></div>
      {apps.length === 0 ? (
        <div className="card p-10 text-center text-sm text-ink-muted">No applications yet.</div>
      ) : (
        <div className="space-y-3">
          {apps.map((a) => (
            <Link key={a.id} to={`/dashboard/applications/${a.id}`} className="card flex items-center justify-between p-5 hover:border-brand/50">
              <div><p className="font-semibold">{a.form?.title}</p><p className="text-xs text-ink-muted">Ref: {a.applicationNumber} • {formatDateIN(a.updatedAt)}</p></div>
              <StatusBadge status={a.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function isVisible(f, vals) {
  if (!f.conditionalOn) return true;
  const { fieldKey, operator, value } = f.conditionalOn;
  const cur = vals[fieldKey]?.value ?? '';
  if (operator === 'eq') return String(cur) === String(value);
  return true;
}

export function ApplicationEditorPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['app', id], queryFn: () => apiRequest(`/applications/${id}`) });
  const app = data?.data;
  const [vals, setVals] = useState({});
  const [extRef, setExtRef] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (app) { setVals(app.fieldValues || {}); setExtRef(app.externalReference || ''); }
  }, [app]);

  if (!app) return <div className="card h-72 animate-pulse bg-surface-secondary" />;

  const save = async () => {
    await apiRequest(`/applications/${id}/values`, { method: 'PUT', body: JSON.stringify({ fieldValues: vals }) });
    setMsg('Draft saved.');
    qc.invalidateQueries({ queryKey: ['app', id] });
  };

  const genPdf = async () => {
    await save();
    const blob = await downloadBlob(`/applications/${id}/generate-pdf`, 'POST');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${app.applicationNumber}.pdf`; a.click();
    URL.revokeObjectURL(url);
    setMsg('PDF generated! Remember to submit it on the official government portal.');
    qc.invalidateQueries({ queryKey: ['app', id] });
  };

  const missing = (app.documentChecklist || []).filter((d) => d.isMandatory && !d.uploaded);
  const fields = app.pinnedSchema?.fields || [];
  const sections = [...new Set(fields.map((f) => f.section))];

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><span className="text-xs text-ink-muted">{app.applicationNumber}</span><StatusBadge status={app.status} /></div>
            <h1 className="mt-1 text-xl font-bold">{app.form?.title}</h1>
          </div>
          <div className="flex gap-2">
            <button onClick={save} className="btn-secondary"><Save className="h-4 w-4" /> Save</button>
            <button onClick={genPdf} className="btn-primary"><Download className="h-4 w-4" /> PDF</button>
            <button onClick={() => window.print()} className="btn-secondary"><Printer className="h-4 w-4" /></button>
          </div>
        </div>
        {app.form?.officialUrl && (
          <p className="mt-3 rounded-lg bg-brand-subtle p-2.5 text-xs">
            DigitalJanSeva prepares your draft PDF only. Submit on:{' '}
            <a href={app.form.officialUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand underline">{app.form.officialUrl} <ExternalLink className="h-3 w-3" /></a>
          </p>
        )}
      </div>

      {msg && <div className="rounded-lg bg-brand-light p-3 text-sm text-brand">{msg}</div>}
      {missing.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <div className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4" /> Missing Documents: {missing.map((m) => m.name).join(', ')}</div>
          <Link to="/dashboard/documents" className="mt-1 inline-block underline">Upload them in My Documents</Link>
        </div>
      )}

      {sections.map((sec) => {
        const list = fields.filter((f) => f.section === sec && isVisible(f, vals));
        if (!list.length) return null;
        return (
          <div key={sec} className="card space-y-4 p-5">
            <h2 className="font-bold text-ink">{sec}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {list.map((f) => (
                <div key={f.fieldKey} className={f.fieldType === 'ADDRESS' ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 flex items-center justify-between text-xs font-medium">
                    <span>{f.label}{f.required ? ' *' : ''}</span>
                    <label className="inline-flex items-center gap-1 font-normal text-ink-muted">
                      <input type="checkbox" checked={Boolean(vals[f.fieldKey]?.userConfirmed)} onChange={(e) => setVals({ ...vals, [f.fieldKey]: { value: vals[f.fieldKey]?.value ?? '', userConfirmed: e.target.checked } })} className="accent-brand" /> Confirmed
                    </label>
                  </label>
                  {f.fieldType === 'SELECT' && Array.isArray(f.options) ? (
                    <select value={vals[f.fieldKey]?.value ?? ''} onChange={(e) => setVals({ ...vals, [f.fieldKey]: { ...vals[f.fieldKey], value: e.target.value } })} className="input-field">
                      <option value="">Select...</option>
                      {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.fieldType === 'ADDRESS' ? (
                    <textarea rows={2} value={vals[f.fieldKey]?.value ?? ''} onChange={(e) => setVals({ ...vals, [f.fieldKey]: { ...vals[f.fieldKey], value: e.target.value } })} className="input-field" />
                  ) : (
                    <input type={f.fieldType === 'DATE' ? 'date' : f.fieldType === 'NUMBER' ? 'number' : 'text'} value={vals[f.fieldKey]?.value ?? ''} onChange={(e) => setVals({ ...vals, [f.fieldKey]: { ...vals[f.fieldKey], value: e.target.value } })} className="input-field" />
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="card p-5">
        <h3 className="text-sm font-bold">Record Official Portal Reference</h3>
        <div className="mt-2 flex gap-2">
          <input value={extRef} onChange={(e) => setExtRef(e.target.value)} placeholder="Official Acknowledgement No." className="input-field flex-1" />
          <button onClick={async () => { await apiRequest(`/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'SUBMITTED_EXTERNALLY', externalReference: extRef }) }); setMsg('Marked Submitted Externally.'); qc.invalidateQueries({ queryKey: ['app', id] }); }} className="btn-soft">
            <CheckCircle2 className="h-4 w-4" /> Save Ref
          </button>
        </div>
      </div>
    </div>
  );
}
