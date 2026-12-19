import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Bell, Bot, FileText, FolderLock, LayoutDashboard, ShieldAlert, UserCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const items = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/applications', label: 'My Applications', icon: FileText },
  { to: '/dashboard/documents', label: 'My Documents', icon: FolderLock },
  { to: '/dashboard/profile', label: 'My Profile', icon: UserCircle },
  { to: '/dashboard/ai', label: 'AI Assistant', icon: Bot },
  { to: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { to: '/dashboard/privacy', label: 'Privacy & Data', icon: ShieldAlert },
];

export function DashboardLayout() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <div className="card sticky top-24 p-4">
            <div className="mb-3 border-b border-line pb-3">
              <p className="text-sm font-bold text-ink">{user?.fullName}</p>
              <p className="truncate text-xs text-ink-muted">{user?.email}</p>
            </div>
            <nav className="flex gap-1 overflow-x-auto lg:flex-col">
              {items.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-light text-brand' : 'text-ink-muted hover:bg-surface-secondary'}`
                  }
                >
                  <it.icon className="h-4 w-4" /> {it.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </aside>
        <main className="min-w-0 lg:col-span-9"><Outlet /></main>
      </div>
    </div>
  );
}
