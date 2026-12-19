import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { apiRequest } from '../services/api.js';
import { formatDateIN, formatINR, INDIAN_STATES } from '../utils/constants.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export function ServicesListPage({ title, subtitle, defaultCategory = '', defaultLevel = '' }) {
  const { lang } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [category, setCategory] = useState(params.get('category') || defaultCategory);
  const [level, setLevel] = useState(params.get('level') || defaultLevel);
  const [state, setState] = useState(params.get('state') || '');
  const [page, setPage] = useState(Number(params.get('page') || 1));

  useEffect(() => {
    setCategory(params.get('category') || defaultCategory);
    setLevel(params.get('level') || defaultLevel);
    setState(params.get('state') || '');
    setSearch(params.get('search') || '');
    setPage(Number(params.get('page') || 1));
  }, [defaultCategory, defaultLevel, params]);

  const qs = new URLSearchParams({
    page: String(page),
    limit: '18',
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(category ? { category } : {}),
    ...(level ? { level } : {}),
    ...(state ? { state } : {}),
  }).toString();

  const { data: catData } = useQuery({ queryKey: ['categories'], queryFn: () => apiRequest('/forms/categories') });
  const { data, isLoading, error } = useQuery({ queryKey: ['forms', qs], queryFn: () => apiRequest(`/forms?${qs}`) });

  const pushFilter = (overrides = {}) => {
    const nextSearch = overrides.search !== undefined ? overrides.search : search;
    const nextCat = overrides.category !== undefined ? overrides.category : category;
    const nextLvl = overrides.level !== undefined ? overrides.level : level;
    const nextState = overrides.state !== undefined ? overrides.state : state;
    const nextPage = overrides.page !== undefined ? overrides.page : 1;

    const next = new URLSearchParams();
    if (nextSearch.trim()) next.set('search', nextSearch.trim());
    if (nextCat) next.set('category', nextCat);
    if (nextLvl) next.set('level', nextLvl);
    if (nextState) next.set('state', nextState);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next);
  };

  const items = data?.data || [];
  const meta = data?.meta;
  const categories = catData?.data || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {meta && (
          <span className="badge bg-brand-light px-3 py-1 text-xs font-semibold text-brand">
            {meta.total} services available
          </span>
        )}
      </div>

      {/* Simple Search + Filter bar */}
      <div className="card my-5 grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && pushFilter({ page: 1 })}
            placeholder="Search Aadhaar, PAN, Ayushman, SSC, PM-KISAN, DL..."
            className="input-field pl-9"
          />
        </div>
        <select
          value={level}
          onChange={(e) => { setLevel(e.target.value); pushFilter({ level: e.target.value, page: 1 }); }}
          className="input-field md:col-span-2"
        >
          <option value="">Central & State</option>
          <option value="CENTRAL">Central Govt</option>
          <option value="STATE">State Govt</option>
        </select>
        <select
          value={state}
          onChange={(e) => { setState(e.target.value); pushFilter({ state: e.target.value, page: 1 }); }}
          className="input-field md:col-span-3"
        >
          <option value="">All States / UTs</option>
          {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={() => pushFilter({ page: 1 })} className="btn-primary md:col-span-2">Search</button>
      </div>

      {/* One-tap Category Chips */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => { setCategory(''); pushFilter({ category: '', page: 1 }); }}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${!category ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-muted hover:border-brand hover:text-brand'}`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => { setCategory(c.slug); pushFilter({ category: c.slug, page: 1 }); }}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${category === c.slug ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-muted hover:border-brand hover:text-brand'}`}
          >
            {lang === 'hi' && c.nameHi ? c.nameHi : c.name} ({c.formCount})
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="card h-40 animate-pulse bg-surface-secondary" />)}
        </div>
      ) : error ? (
        <div className="card border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
          Could not load services. Check API server & MongoDB connection.
        </div>
      ) : items.length === 0 ? (
        <div className="card p-10 text-center text-sm text-ink-muted">
          No matching services found.{' '}
          <button onClick={() => { setSearch(''); setCategory(''); setLevel(''); setState(''); setParams(new URLSearchParams()); }} className="font-medium text-brand underline">
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => (
              <Link key={f.id} to={`/services/${f.slug}`} className="card group flex flex-col justify-between p-5 transition-colors hover:border-brand/60">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="badge bg-brand-light text-brand">
                      {f.governmentLevel === 'STATE' && f.state ? f.state : 'Central Govt'}
                    </span>
                    {f.lastDate && <span className="text-[11px] font-medium text-amber-700">Due {formatDateIN(f.lastDate)}</span>}
                  </div>
                  <h3 className="text-base font-semibold text-ink group-hover:text-brand">
                    {lang === 'hi' && f.titleHi ? f.titleHi : f.title}
                  </h3>
                  <p className="mt-1 text-xs text-ink-muted">{f.department}</p>
                </div>
                <div className="mt-4 flex justify-between border-t border-line pt-3 text-xs">
                  <span className="font-medium text-ink">
                    Service Fee: {formatINR(Number(f.serviceCharge) > 0 ? f.serviceCharge : 49)}
                  </span>
                  <span className="font-medium text-brand">Open →</span>
                </div>
              </Link>
            ))}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                disabled={meta.page <= 1}
                onClick={() => pushFilter({ page: meta.page - 1 })}
                className="btn-secondary py-2 text-xs"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="text-sm font-medium text-ink-muted">
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <button
                disabled={meta.page >= meta.totalPages}
                onClick={() => pushFilter({ page: meta.page + 1 })}
                className="btn-secondary py-2 text-xs"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
