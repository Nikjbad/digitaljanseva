import React from 'react';

export function StatusBadge({ status }) {
  const map = {
    DRAFT: 'bg-neutral-100 text-neutral-700',
    PREPARED: 'bg-brand-light text-brand',
    SUBMITTED_EXTERNALLY: 'bg-indigo-50 text-indigo-700',
    COMPLETED: 'bg-emerald-50 text-emerald-800',
    APPROVED: 'bg-emerald-50 text-emerald-800',
    PENDING: 'bg-amber-50 text-amber-800',
    REJECTED: 'bg-red-50 text-red-700',
    ACTIVE: 'bg-emerald-50 text-emerald-800',
    UPLOADED: 'bg-neutral-100 text-neutral-700',
    USER_CONFIRMED: 'bg-brand-light text-brand',
  };
  return <span className={`badge ${map[status] || 'bg-neutral-100 text-neutral-700'}`}>{String(status || '').replace(/_/g, ' ')}</span>;
}
