import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { INDIAN_STATES } from '../utils/constants.js';

export function ProfilePage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['profile'], queryFn: () => apiRequest('/profile') });
  const [f, setF] = useState({ fullName: '', phone: '', fatherName: '', motherName: '', dateOfBirth: '', gender: '', category: '', addressLine1: '', state: '', district: '', pinCode: '', occupation: '' });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const u = data?.data;
    if (u) setF({ fullName: u.fullName || '', phone: u.phone || '', fatherName: u.profile?.fatherName || '', motherName: u.profile?.motherName || '', dateOfBirth: u.profile?.dateOfBirth || '', gender: u.profile?.gender || '', category: u.profile?.category || '', addressLine1: u.profile?.addressLine1 || '', state: u.profile?.state || '', district: u.profile?.district || '', pinCode: u.profile?.pinCode || '', occupation: u.profile?.occupation || '' });
  }, [data]);

  const save = async (e) => {
    e.preventDefault();
    await apiRequest('/profile', { method: 'PUT', body: JSON.stringify(f) });
    setMsg('Profile saved! Used to auto-suggest fields on new applications.');
    qc.invalidateQueries({ queryKey: ['profile'] });
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-ink">My Profile</h1>
      {msg && <div className="rounded-lg bg-brand-light p-3 text-sm text-brand">{msg}</div>}
      <form onSubmit={save} className="card grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
        <input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} placeholder="Full Name" className="input-field" required />
        <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Mobile Number" className="input-field" />
        <input value={f.fatherName} onChange={(e) => setF({ ...f, fatherName: e.target.value })} placeholder="Father's Name" className="input-field" />
        <input value={f.motherName} onChange={(e) => setF({ ...f, motherName: e.target.value })} placeholder="Mother's Name" className="input-field" />
        <input type="date" value={f.dateOfBirth} onChange={(e) => setF({ ...f, dateOfBirth: e.target.value })} className="input-field" />
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className="input-field">
          <option value="">Category</option><option value="GENERAL">General</option><option value="OBC">OBC</option><option value="SC">SC</option><option value="ST">ST</option><option value="EWS">EWS</option>
        </select>
        <input value={f.addressLine1} onChange={(e) => setF({ ...f, addressLine1: e.target.value })} placeholder="Address" className="input-field sm:col-span-2" />
        <select value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} className="input-field"><option value="">State</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
        <input value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} placeholder="District" className="input-field" />
        <input value={f.pinCode} onChange={(e) => setF({ ...f, pinCode: e.target.value })} placeholder="PIN Code" className="input-field" />
        <input value={f.occupation} onChange={(e) => setF({ ...f, occupation: e.target.value })} placeholder="Occupation" className="input-field" />
        <button className="btn-primary sm:col-span-2 sm:w-fit"><Save className="h-4 w-4" /> Save Profile</button>
      </form>
    </div>
  );
}
