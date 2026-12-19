import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { DashboardLayout } from './layouts/DashboardLayout.jsx';
import { ErrorBoundary, NotFoundPage } from './components/ErrorBoundary.jsx';

import { HomePage } from './pages/HomePage.jsx';

const ServicesListPage = lazy(() => import('./pages/ServicesListPage.jsx').then((m) => ({ default: m.ServicesListPage })));
const FormDetailPage = lazy(() => import('./pages/FormDetailPage.jsx').then((m) => ({ default: m.FormDetailPage })));
const LoginPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages.jsx').then((m) => ({ default: m.ForgotPasswordPage })));
const ContactPage = lazy(() => import('./pages/StaticPages.jsx').then((m) => ({ default: m.ContactPage })));
const HelpPage = lazy(() => import('./pages/StaticPages.jsx').then((m) => ({ default: m.HelpPage })));
const PrivacyPage = lazy(() => import('./pages/StaticPages.jsx').then((m) => ({ default: m.PrivacyPage })));
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx').then((m) => ({ default: m.OverviewPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx').then((m) => ({ default: m.ProfilePage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage.jsx').then((m) => ({ default: m.DocumentsPage })));
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPages.jsx').then((m) => ({ default: m.ApplicationsPage })));
const ApplicationEditorPage = lazy(() => import('./pages/ApplicationsPages.jsx').then((m) => ({ default: m.ApplicationEditorPage })));
const AIAssistantPage = lazy(() => import('./pages/AIAssistantPage.jsx').then((m) => ({ default: m.AIAssistantPage })));
const NotificationsPage = lazy(() => import('./pages/RoleAndUtilityPages.jsx').then((m) => ({ default: m.NotificationsPage })));
const PrivacySettingsPage = lazy(() => import('./pages/RoleAndUtilityPages.jsx').then((m) => ({ default: m.PrivacySettingsPage })));
const OperatorDashboardPage = lazy(() => import('./pages/RoleAndUtilityPages.jsx').then((m) => ({ default: m.OperatorDashboardPage })));
const AdminDashboardPage = lazy(() => import('./pages/RoleAndUtilityPages.jsx').then((m) => ({ default: m.AdminDashboardPage })));

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-surface text-ink">
          <Navbar />
          <main className="flex-1">
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/services" element={<ServicesListPage title="All Government Services" subtitle="Discover Central & State services, check eligibility, and prepare PDFs." />} />
                <Route path="/jobs" element={<ServicesListPage title="Government Job Forms" defaultCategory="government-jobs" />} />
                <Route path="/scholarships" element={<ServicesListPage title="Scholarship Forms" defaultCategory="scholarships" />} />
                <Route path="/certificates" element={<ServicesListPage title="Certificate Services" defaultCategory="certificates" />} />
                <Route path="/services/:slug" element={<FormDetailPage />} />
                <Route path="/help" element={<HelpPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/dashboard" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
                  <Route index element={<OverviewPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="applications" element={<ApplicationsPage />} />
                  <Route path="applications/:id" element={<ApplicationEditorPage />} />
                  <Route path="ai" element={<AIAssistantPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="privacy" element={<PrivacySettingsPage />} />
                </Route>
                <Route path="/operator" element={<ProtectedRoute roles={['OPERATOR', 'ADMIN', 'SUPER_ADMIN']}><OperatorDashboardPage /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute roles={['ADMIN', 'SUPER_ADMIN']}><AdminDashboardPage /></ProtectedRoute>} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
