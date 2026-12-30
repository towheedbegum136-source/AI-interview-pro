/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { AppDownloadPopup } from './components/AppDownloadPopup';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WhatsAppFloatingButton } from './components/WhatsAppButton';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { SubscriptionProvider } from './context/SubscriptionContext';
import { ThemeProvider } from './context/ThemeContext';
import { AboutPage } from './pages/AboutPage';
import { AuthPage } from './pages/AuthPages';
import { CandidateDashboard } from './pages/CandidateDashboard';
import { CandidateProfilePage } from './pages/CandidateProfilePage';
import { CareerAssistantPage } from './pages/CareerAssistantPage';
import { CareerImprovementPage } from './pages/CareerImprovementPage';
import { CvAnalysisPage } from './pages/CvAnalysisPage';
import { CvMakerPage } from './pages/CvMakerPage';
import { InterviewHistoryPage } from './pages/InterviewHistoryPage';
import { InterviewResultsPage } from './pages/InterviewResultsPage';
import { InterviewRoomPage } from './pages/InterviewRoomPage';
import { LandingPage } from './pages/LandingPage';
import { PerformanceReportPage } from './pages/PerformanceReportPage';
import { PricingPage } from './pages/PricingPage';
import { StartInterviewPage, type InterviewRetakePreset } from './pages/StartInterviewPage';
import { SupportPage } from './pages/SupportPage';
import { AdminContentPage } from './pages/admin/AdminContentPage';
import { AdminInterviewsPage } from './pages/admin/AdminInterviewsPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminPricingPage } from './pages/admin/AdminPricingPage';
import { AdminLogsPage, AdminReportsPage } from './pages/admin/AdminReportsAndLogsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';

function AppRouter() {
  const { user, profile, isAdmin, authReady, logout } = useAuth();
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [preselectedCvId, setPreselectedCvId] = useState<string>('');
  const [retakePreset, setRetakePreset] = useState<InterviewRetakePreset | null>(null);

  const navigate = useCallback((nextPath: string) => {
    const clean = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    const pathnameOnly = clean.split('?')[0] || '/';
    setPath(pathnameOnly);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const renderContent = () => {
    // Public pages
    if (path === '/' || path === '') {
      return <LandingPage onNavigate={navigate} />;
    }
    if (path === '/about') {
      return <AboutPage onNavigate={navigate} />;
    }
    if (path === '/pricing') {
      return <PricingPage onNavigate={navigate} />;
    }

    // Auth routes
    if (path === '/login') {
      return <AuthPage mode="login" onNavigate={navigate} />;
    }
    if (path === '/register') {
      return <AuthPage mode="register" onNavigate={navigate} />;
    }
    if (path === '/forgot-password') {
      return <AuthPage mode="forgot" onNavigate={navigate} />;
    }

    // Public standalone views when logged out
    if (path === '/support' && !user) {
      return <SupportPage onNavigate={navigate} standalone />;
    }
    if (path === '/results' && !user) {
      return <InterviewResultsPage onNavigate={navigate} standalone />;
    }

    // Loading auth state for protected routes
    if (!authReady) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 gap-3 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading workspace...</span>
        </div>
      );
    }

    // Admin routes require verified administrator privileges
    if (path.startsWith('/admin')) {
      if (!user) {
        return <AuthPage mode="login" onNavigate={navigate} adminIntent />;
      }
      if (!isAdmin) {
        return (
          <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
            <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
              <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto mb-3" />
              <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                Administrator access required
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Your account ({user.email}) does not have verified administrator privileges. Access is enforced by database security rules and server checks.
              </p>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="mt-6 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                Return to Candidate Dashboard
              </button>
            </div>
          </div>
        );
      }

      let adminBreadcrumb = 'Administration / Overview';
      let adminView: React.ReactNode = <AdminOverviewPage onNavigate={navigate} />;

      if (path === '/admin/users') {
        adminBreadcrumb = 'Administration / User Management';
        adminView = <AdminUsersPage />;
      } else if (path === '/admin/interviews') {
        adminBreadcrumb = 'Administration / Interviews & Issues';
        adminView = <AdminInterviewsPage onNavigate={navigate} />;
      } else if (path === '/admin/pricing') {
        adminBreadcrumb = 'Administration / Pricing & Subscriptions';
        adminView = <AdminPricingPage />;
      } else if (path === '/admin/content') {
        adminBreadcrumb = 'Administration / Website Content';
        adminView = <AdminContentPage />;
      } else if (path === '/admin/settings') {
        adminBreadcrumb = 'Administration / Settings';
        adminView = <AdminSettingsPage />;
      } else if (path === '/admin/reports') {
        adminBreadcrumb = 'Administration / Reports';
        adminView = <AdminReportsPage />;
      } else if (path === '/admin/logs') {
        adminBreadcrumb = 'Administration / Activity Logs';
        adminView = <AdminLogsPage />;
      }

      return (
        <AppShell currentPath={path} onNavigate={navigate} breadcrumb={adminBreadcrumb}>
          {adminView}
        </AppShell>
      );
    }

    // All candidate workspace routes require authentication
    if (!user) {
      return <AuthPage mode="login" onNavigate={navigate} />;
    }

    // Enforce account suspension status
    if (profile?.status === 'suspended' && !isAdmin) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
            <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              Account suspended
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Your account is currently deactivated. Please contact the administrator via Support or WhatsApp for assistance.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
              >
                Open Support
              </button>
              <button
                type="button"
                onClick={() => void logout().then(() => navigate('/'))}
                className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Route matching for authenticated candidate workspace
    const interviewMatch = path.match(/^\/interview\/([^/]+)$/);
    if (interviewMatch) {
      return (
        <AppShell currentPath={path} onNavigate={navigate} breadcrumb="Workspace / AI Interview Room">
          <InterviewRoomPage interviewId={interviewMatch[1]} onNavigate={navigate} />
        </AppShell>
      );
    }

    const reportMatch = path.match(/^\/reports\/([^/]+)$/);
    if (reportMatch) {
      return (
        <AppShell currentPath={path} onNavigate={navigate} breadcrumb="Workspace / Performance Report">
          <PerformanceReportPage
            reportId={reportMatch[1]}
            onNavigate={navigate}
            onRetakeInterview={(preset) => setRetakePreset(preset)}
          />
        </AppShell>
      );
    }

    let breadcrumb = 'Workspace / Dashboard';
    let view: React.ReactNode = <CandidateDashboard onNavigate={navigate} />;
    let primaryAction: { label: string; onClick: () => void } | undefined = {
      label: 'New Interview',
      onClick: () => {
        setRetakePreset(null);
        navigate('/start-interview');
      },
    };

    if (path === '/start-interview') {
      breadcrumb = 'Workspace / AI Interview Room';
      view = (
        <StartInterviewPage
          onNavigate={navigate}
          preselectedCvId={preselectedCvId}
          retakePreset={retakePreset}
        />
      );
      primaryAction = undefined;
    } else if (path === '/results') {
      breadcrumb = 'Workspace / Interview Results';
      view = (
        <InterviewResultsPage
          onNavigate={navigate}
          onRetakeInterview={(preset) => setRetakePreset(preset)}
        />
      );
    } else if (path === '/cv-analysis') {
      breadcrumb = 'Workspace / CV Analysis';
      view = (
        <CvAnalysisPage
          onNavigate={navigate}
          onUseCvForInterview={(cvId) => setPreselectedCvId(cvId)}
        />
      );
    } else if (path === '/cv-maker') {
      breadcrumb = 'Workspace / CV Maker';
      view = <CvMakerPage />;
    } else if (path === '/history') {
      breadcrumb = 'Workspace / Interview History';
      view = <InterviewHistoryPage onNavigate={navigate} />;
    } else if (path === '/career') {
      breadcrumb = 'Workspace / Career Improvement';
      view = <CareerImprovementPage />;
    } else if (path === '/assistant') {
      breadcrumb = 'Workspace / AI Career Assistant';
      view = <CareerAssistantPage />;
    } else if (path === '/profile') {
      breadcrumb = 'Workspace / Profile';
      view = <CandidateProfilePage />;
    } else if (path === '/support') {
      breadcrumb = 'Workspace / Help & Support';
      view = <SupportPage onNavigate={navigate} />;
    }

    return (
      <AppShell
        currentPath={path}
        onNavigate={navigate}
        breadcrumb={breadcrumb}
        primaryAction={primaryAction}
      >
        {view}
      </AppShell>
    );
  };

  return (
    <SettingsProvider isSignedIn={Boolean(user)}>
      <SubscriptionProvider userId={user?.uid || null}>
        {renderContent()}
        <WhatsAppFloatingButton />
        <OfflineIndicator />
        <AppDownloadPopup suppressed={path.startsWith('/interview/')} />
      </SubscriptionProvider>
    </SettingsProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
