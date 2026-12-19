import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, FileLock2, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatDateIN } from '../utils/constants.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function DocumentsPage() {
  const qc = useQueryClient();
  const [docTypeId, setDocTypeId] = useState('');
  const [label, setLabel] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const { data: types } = useQuery({ queryKey: ['doc-types'], queryFn: () => apiRequest('/documents/types') });
  const { data: docsRes } = useQuery({ queryKey: ['my-docs'], queryFn: () => apiRequest('/documents') });

  const upload = async (e) => {
    e.preventDefault();
    if (!file || !docTypeId) return;
    setBusy(true); setErr(''); setMsg('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('documentTypeId', docTypeId);
      if (label.trim()) fd.append('displayName', label.trim());
      const res = await apiRequest('/documents/upload', { method: 'POST', body: fd });
      setMsg(res.message || 'Uploaded securely!');
      setFile(null); setLabel('');
      qc.invalidateQueries({ queryKey: ['my-docs'] });
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  };

  const view = async (id) => {
    const res = await apiRequest(`/documents/${id}/signed-url`);
    if (res.data?.url) window.open(res.data.url, '_blank', 'noopener,noreferrer');
  };

  const docs = docsRes?.data || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">My Document Vault</h1>
        <p className="text-sm text-ink-muted">Private uploads via ImageKit signed URLs (or AES-256-GCM local storage in dev).</p>
      </div>
      {msg && <div className="rounded-lg bg-brand-light p-3 text-sm text-brand">{msg}</div>}
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <form onSubmit={upload} className="card grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
        <select required value={docTypeId} onChange={(e) => setDocTypeId(e.target.value)} className="input-field">
          <option value="">Document Type</option>
          {(types?.data || []).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}
        </select>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label (optional)" className="input-field" />
        <input type="file" required accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="input-field py-1.5" />
        <button disabled={busy} className="btn-primary sm:col-span-3 sm:w-fit"><Upload className="h-4 w-4" /> {busy ? 'Uploading...' : 'Upload Document'}</button>
      </form>
      <div className="space-y-3">
        {docs.length === 0 ? (
          <div className="card p-10 text-center text-sm text-ink-muted">No documents uploaded yet.</div>
        ) : docs.map((d) => (
          <div key={d.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <FileLock2 className="h-4 w-4 text-brand" />
                <span className="text-sm font-semibold">{d.displayName}</span>
                <StatusBadge status={d.verificationStatus} />
                <span className="badge bg-neutral-100 text-neutral-600 uppercase">{d.storageDriver}</span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">{d.documentType?.name} • {(d.sizeBytes / 1024).toFixed(1)} KB • {formatDateIN(d.createdAt)}</p>
            </div>
            <div className="flex gap-2">
              {d.verificationStatus === 'UPLOADED' && (
                <button onClick={async () => { await apiRequest(`/documents/${d.id}/confirm`, { method: 'PATCH' }); qc.invalidateQueries({ queryKey: ['my-docs'] }); }} className="btn-soft py-1.5 text-xs"><Check className="h-3.5 w-3.5" /> Confirm</button>
              )}
              <button onClick={() => view(d.id)} className="btn-secondary py-1.5 text-xs"><Download className="h-3.5 w-3.5" /> View</button>
              <button onClick={async () => { if (window.confirm('Delete permanently?')) { await apiRequest(`/documents/${d.id}`, { method: 'DELETE' }); qc.invalidateQueries({ queryKey: ['my-docs'] }); } }} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
