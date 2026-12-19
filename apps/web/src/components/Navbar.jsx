import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Globe, Landmark, LogOut, Menu, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

export function Navbar() {
  const { user, isAuthenticated, hasRole, logout } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const links = [
    { to: '/services', label: t('navServices') },
    { to: '/jobs', label: t('navJobs') },
    { to: '/scholarships', label: t('navScholarships') },
    { to: '/certificates', label: t('navCertificates') },
    { to: '/help', label: t('navHelp') },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white"><Landmark className="h-5 w-5" /></div>
          <div className="leading-tight">
            <span className="block text-base font-bold text-ink">{t('brand')}</span>
            <span className="hidden text-[11px] text-ink-muted sm:block">{lang === 'hi' ? 'डिजिटल नागरिक सेवा मंच' : 'Unified Citizen Services'}</span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-secondary hover:text-ink">{l.label}</Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <button onClick={toggleLang} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-secondary">
            <Globe className="h-3.5 w-3.5" /> {lang === 'en' ? 'हिंदी' : 'EN'}
          </button>
          {isAuthenticated ? (
            <>
              {hasRole('ADMIN', 'SUPER_ADMIN') && <Link to="/admin" className="btn-soft py-2 text-xs">Admin</Link>}
              {hasRole('OPERATOR') && <Link to="/operator" className="btn-soft py-2 text-xs">Operator</Link>}
              <Link to="/dashboard" className="btn-primary py-2 text-xs"><User className="h-3.5 w-3.5" /> {user?.fullName?.split(' ')[0]}</Link>
              <button onClick={async () => { await logout(); navigate('/'); }} className="rounded-lg p-2 text-ink-muted hover:bg-surface-secondary"><LogOut className="h-4 w-4" /></button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-secondary py-2">{t('navLogin')}</Link>
              <Link to="/register" className="btn-primary py-2">{t('navRegister')}</Link>
            </>
          )}
        </div>

        <button className="rounded-lg p-2 md:hidden" onClick={() => setOpen(!open)}>{open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
      </div>

      {open && (
        <div className="border-t border-line bg-white px-4 pb-4 pt-2 md:hidden">
          {links.map((l) => <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface-secondary">{l.label}</Link>)}
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            <button onClick={toggleLang} className="btn-secondary flex-1 py-2 text-xs">{lang === 'en' ? 'हिंदी' : 'EN'}</button>
            {isAuthenticated ? (
              <Link to="/dashboard" onClick={() => setOpen(false)} className="btn-primary flex-1 py-2 text-xs">Dashboard</Link>
            ) : (
              <Link to="/login" onClick={() => setOpen(false)} className="btn-primary flex-1 py-2 text-xs">{t('navLogin')}</Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
