import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Landmark } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { INDIAN_STATES } from '../utils/constants.js';
import { apiRequest } from '../services/api.js';

function getRegistrationError({ fullName, email, phone, password, accept }) {
  if (fullName.trim().length < 2) return 'Full name must contain at least 2 characters.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (phone.trim() && !/^(?:\+91[-\s]?|0)?[6-9]\d{9}$/.test(phone.trim())) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }
  if (password.length < 8) return 'Password must contain at least 8 characters.';
  if (!/[A-Z]/.test(password)) return 'Password must contain an uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must contain a lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must contain a number.';
  if (!accept) return 'Please accept the Terms & Privacy Policy.';
  return '';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const validationError = getRegistrationError({ fullName, email, phone, password, accept });
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true); setError('');
    try {
      const u = await login(email, password);
      if (u.roles.includes('ADMIN') || u.roles.includes('SUPER_ADMIN')) navigate('/admin');
      else if (u.roles.includes('OPERATOR')) navigate('/operator');
      else navigate(location.state?.from || '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally { setLoading(false); }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="card p-7">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white"><Landmark className="h-6 w-6" /></div>
          <h1 className="text-2xl font-bold">Sign in to DigitalJanSeva</h1>
        </div>
        {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="input-field" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="input-field" />
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Signing in...' : 'Sign In'}</button>
        </form>
        <div className="mt-5 flex justify-between text-xs text-ink-muted">
          <Link to="/forgot-password" className="text-brand hover:underline">Forgot password?</Link>
          <Link to="/register" className="text-brand hover:underline">Create account</Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [isOp, setIsOp] = useState(params.get('role') === 'operator');
  const [businessName, setBusinessName] = useState('');
  const [state, setState] = useState('Uttar Pradesh');
  const [district, setDistrict] = useState('');
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const u = await register({ fullName, email, phone, password, acceptPrivacyPolicy: accept, registerAsOperator: isOp, businessName, state, district });
      navigate(u.roles.includes('OPERATOR') ? '/operator' : '/dashboard');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="card p-7">
        <h1 className="text-2xl font-bold">Create Account</h1>
        {error && <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setIsOp(false)} className={`rounded-lg border py-2 text-sm font-medium ${!isOp ? 'border-brand bg-brand-light text-brand' : 'border-line text-ink-muted'}`}>Citizen</button>
            <button type="button" onClick={() => setIsOp(true)} className={`rounded-lg border py-2 text-sm font-medium ${isOp ? 'border-brand bg-brand-light text-brand' : 'border-line text-ink-muted'}`}>Jan Seva Operator</button>
          </div>
          <input required minLength={2} maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="input-field" />
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="input-field" />
          <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile (10 digits, optional)" className="input-field" />
          {isOp && (
            <div className="space-y-3 rounded-lg border border-brand/20 bg-brand-subtle p-4">
              <input required value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Jan Seva Kendra Name" className="input-field" />
              <div className="grid grid-cols-2 gap-2">
                <select value={state} onChange={(e) => setState(e.target.value)} className="input-field">{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
                <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="input-field" />
              </div>
            </div>
          )}
          <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 8, A-Z, a-z, 0-9)" className="input-field" />
          <label className="flex items-start gap-2 text-xs text-ink-muted">
            <input type="checkbox" required checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 accent-brand" />
            I accept the Terms & Privacy Policy.
          </label>
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Creating...' : 'Create Account'}</button>
        </form>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card space-y-4 p-7">
        <h1 className="text-xl font-bold">Reset Password</h1>
        {msg && <p className="rounded-lg bg-brand-light p-3 text-sm text-brand">{msg}</p>}
        {step === 1 && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const r = await apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }); setMsg(r.message); setStep(2); }}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Registered email" className="input-field" />
            <button className="btn-primary w-full">Send OTP</button>
          </form>
        )}
        {step === 2 && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); await apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, code, newPassword }) }); setMsg('Password updated! You can now log in.'); setStep(3); }}>
            <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit OTP" className="input-field" />
            <input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className="input-field" />
            <button className="btn-primary w-full">Update Password</button>
          </form>
        )}
        {step === 3 && <Link to="/login" className="btn-primary w-full">Go to Login</Link>}
      </div>
    </div>
  );
}
