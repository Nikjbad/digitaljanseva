import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bot, FileText, FolderLock, Search, ShieldCheck, Store } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatINR } from '../utils/constants.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export function HomePage() {
  const { lang, t } = useLanguage();
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const { data: catRes } = useQuery({ queryKey: ['categories'], queryFn: () => apiRequest('/forms/categories') });
  const { data: popRes, isLoading } = useQuery({ queryKey: ['forms', 'popular'], queryFn: () => apiRequest('/forms?popular=true&limit=9') });

  const categories = catRes?.data || [];
  const totalServices = categories.reduce((sum, c) => sum + (c.formCount || 0), 0);

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(q.trim() ? `/services?search=${encodeURIComponent(q.trim())}` : '/services');
  };

  return (
    <div>
      {/* Simple, Clear Hero */}
      <section className="border-b border-line bg-surface-secondary">
        <div className="mx-auto max-w-5xl px-4 py-14 text-center sm:py-20">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-light px-3.5 py-1 text-xs font-semibold text-brand">
            <ShieldCheck className="h-3.5 w-3.5" />
            {totalServices > 0 ? `${totalServices}+ Government Services` : '165+ Government Services'} • Simple & Assisted Filing
          </div>
          <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-ink sm:text-5xl">
            {lang === 'hi' ? 'डिजिटल जनसेवा — सभी सरकारी सेवाएँ एक जगह' : 'DigitalJanSeva — All Government Services, One Simple Place.'}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-ink-muted sm:text-lg">
            {t('heroSubheading')}
          </p>

          <form onSubmit={handleSearch} className="mx-auto mt-8 flex max-w-2xl flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={lang === 'hi' ? 'आधार, पैन, आयुष्मान, राशन, नौकरी, छात्रवृत्ति खोजें...' : 'Search Aadhaar, PAN, Ayushman, Ration, SSC, PM-KISAN, DL...'}
                className="input-field h-12 pl-11 text-base shadow-sm"
              />
            </div>
            <button type="submit" className="btn-primary h-12 px-7 text-base shadow-sm">{t('searchBtn')}</button>
          </form>

          {/* One-tap quick searches */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
            {['UP CM Kamal Yojana', 'PAN Card', 'Aadhaar', 'Ayushman', 'PM-KISAN', 'SSC', 'Scholarship', 'Ration Card', 'Udyam'].map((term) => (
              <Link
                key={term}
                to={`/services?search=${encodeURIComponent(term)}`}
                className="rounded-full border border-line bg-white px-3 py-1.5 font-medium text-ink hover:border-brand hover:text-brand"
              >
                {term}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Browse 12 Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-bold text-ink">{t('browseCategory')}</h2>
            <p className="mt-1 text-sm text-ink-muted">Tap any category to see all forms and official portal links.</p>
          </div>
          <Link to="/services" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
            View all {totalServices || ''} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => (
            <Link key={c.id} to={`/services?category=${c.slug}`} className="card flex items-start gap-3 p-4 transition-colors hover:border-brand/60 hover:bg-brand-subtle">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-light text-brand">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-ink">{lang === 'hi' && c.nameHi ? c.nameHi : c.name}</h3>
                <p className="mt-0.5 text-xs font-medium text-brand">{c.formCount} services</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular Services */}
      <section className="border-y border-line bg-surface-secondary">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="text-2xl font-bold text-ink">{t('popularServices')}</h2>
            <Link to="/services" className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
              Explore all services <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{[1, 2, 3].map((i) => <div key={i} className="card h-40 animate-pulse bg-white" />)}</div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(popRes?.data || []).map((f) => (
                <Link key={f.id} to={`/services/${f.slug}`} className="card group flex flex-col justify-between p-5 hover:border-brand/60">
                  <div>
                    <span className="badge bg-brand-light text-brand">
                      {f.governmentLevel === 'STATE' && f.state ? f.state : 'Central Govt'}
                    </span>
                    <h3 className="mt-2.5 text-base font-semibold text-ink group-hover:text-brand">
                      {lang === 'hi' && f.titleHi ? f.titleHi : f.title}
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">{f.department}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
                    <span className="font-medium text-ink">
                      Service Fee: {formatINR(Number(f.serviceCharge) > 0 ? f.serviceCharge : 49)}
                    </span>
                    <span className="font-medium text-brand">{t('prepareNow')} →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Simple 3 Tools Strip */}
      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-12 sm:px-6 lg:grid-cols-3 lg:px-8">
        <div className="card p-6">
          <Bot className="mb-3 h-7 w-7 text-brand" />
          <h3 className="text-base font-bold">Ask AI in Hindi or English</h3>
          <p className="mt-1 text-sm text-ink-muted">Simple guidance on eligibility & documents powered by Gemini AI.</p>
          <Link to="/dashboard/ai" className="btn-soft mt-4 w-full">Open AI Assistant</Link>
        </div>
        <div className="card p-6">
          <FolderLock className="mb-3 h-7 w-7 text-brand" />
          <h3 className="text-base font-bold">Safe Document Locker</h3>
          <p className="mt-1 text-sm text-ink-muted">Store Aadhaar, PAN & marksheets privately via ImageKit signed links.</p>
          <Link to="/dashboard/documents" className="btn-secondary mt-4 w-full">Open My Documents</Link>
        </div>
        <div className="card border-brand/30 bg-brand-subtle p-6">
          <Store className="mb-3 h-7 w-7 text-brand" />
          <h3 className="text-base font-bold">Jan Seva Kendra Operators</h3>
          <p className="mt-1 text-sm text-ink-muted">Manage customer applications, consent records & PDFs faster.</p>
          <Link to="/register?role=operator" className="btn-primary mt-4 w-full">Register Your Center</Link>
        </div>
      </section>
    </div>
  );
}
