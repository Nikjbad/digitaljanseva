import React from 'react';
import { Link } from 'react-router-dom';
import { Landmark, ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface-secondary">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"><Landmark className="h-4 w-4" /></div>
              <span className="font-bold text-ink">DigitalJanSeva</span>
            </div>
            <p className="mt-2 text-sm text-ink-muted">Every Government Service, One Platform. Built with MongoDB, ImageKit & free-tier AI.</p>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-brand-light px-2.5 py-1 text-xs font-medium text-brand">
              <ShieldCheck className="h-3.5 w-3.5" /> DPDP Act Ready Architecture
            </span>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink">Explore</h4>
            <ul className="space-y-1.5 text-sm text-ink-muted">
              <li><Link to="/services" className="hover:text-brand">All Services</Link></li>
              <li><Link to="/jobs" className="hover:text-brand">Govt Jobs</Link></li>
              <li><Link to="/scholarships" className="hover:text-brand">Scholarships</Link></li>
              <li><Link to="/certificates" className="hover:text-brand">Certificates</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink">Platform</h4>
            <ul className="space-y-1.5 text-sm text-ink-muted">
              <li><Link to="/help" className="hover:text-brand">Help Center</Link></li>
              <li><Link to="/contact" className="hover:text-brand">Contact Us (AI Support)</Link></li>
              <li><Link to="/privacy" className="hover:text-brand">Privacy Policy</Link></li>
              <li><Link to="/register?role=operator" className="hover:text-brand">Register as Operator</Link></li>
              <li className="pt-1 text-xs font-medium text-ink">
                <a href="tel:+917505640600" className="hover:text-brand">Call/WA: +91 7505640600</a>
              </li>
              <li className="text-xs font-medium text-ink">
                <a href="mailto:ng318833@gmail.com" className="hover:text-brand">ng318833@gmail.com</a>
              </li>
            </ul>
          </div>
        </div>
        <p className="mt-8 border-t border-line pt-5 text-center text-xs text-ink-muted">
          Disclaimer: DigitalJanSeva assists citizens with document preparation and form drafts. Always verify fees and deadlines on the official government portal.
        </p>
      </div>
    </footer>
  );
}
