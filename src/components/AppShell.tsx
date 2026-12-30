import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  ClipboardList,
  Compass,
  CreditCard,
  FileEdit,
  FilePlus2,
  FileText,
  HelpCircle,
  Home,
  LayoutDashboard,
  LineChart,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CANDIDATE_NAV: NavItem[] = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'AI Interview Room', path: '/start-interview', icon: Plus },
  { label: 'Interview Results', path: '/results', icon: LineChart },
  { label: 'CV Analysis', path: '/cv-analysis', icon: FileText },
  { label: 'CV Maker', path: '/cv-maker', icon: FilePlus2 },
  { label: 'Interview History', path: '/history', icon: ClipboardList },
  { label: 'Career Improvement', path: '/career', icon: Compass },
  { label: 'AI Career Assistant', path: '/assistant', icon: MessageSquare },
  { label: 'Pricing & Plans', path: '/pricing', icon: CreditCard },
  { label: 'Profile', path: '/profile', icon: User },
  { label: 'Help & Support', path: '/support', icon: HelpCircle },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Overview', path: '/admin', icon: ShieldCheck },
  { label: 'Users', path: '/admin/users', icon: Users },
  { label: 'Interviews & Issues', path: '/admin/interviews', icon: Briefcase },
  { label: 'Pricing & Subs', path: '/admin/pricing', icon: CreditCard },
  { label: 'Website Content', path: '/admin/content', icon: FileEdit },
  { label: 'Reports', path: '/admin/reports', icon: BarChart3 },
  { label: 'Settings', path: '/admin/settings', icon: Settings },
  { label: 'Activity Logs', path: '/admin/logs', icon: ScrollText },
];

export function AppShell({
  currentPath,
  onNavigate,
  breadcrumb,
  children,
  primaryAction,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
  breadcrumb: string;
  children: React.ReactNode;
  primaryAction?: { label: string; onClick: () => void };
}) {
  const { user, profile, isAdmin, logout, resendVerificationEmail, refreshUserState } = useAuth();
  const { publicSettings } = useSettings();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState('');
  const [checkingVerify, setCheckingVerify] = useState(false);

  const isAdminRoute = currentPath.startsWith('/admin');
  const needsVerification = Boolean(user && !user.emailVerified);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileOpen]);

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const handleLogout = async () => {
    await logout();
    onNavigate('/');
  };

  const handleResend = async () => {
    setVerificationMsg('');
    try {
      await resendVerificationEmail();
      setVerificationMsg('Verification email sent. Check your inbox and spam folder.');
    } catch {
      setVerificationMsg('Could not send verification email right now. Please wait a minute.');
    }
  };

  const handleRefreshVerify = async () => {
    setCheckingVerify(true);
    setVerificationMsg('');
    try {
      await refreshUserState();
    } finally {
      setCheckingVerify(false);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleNav(isAdminRoute ? '/admin' : '/dashboard')}
          aria-label={publicSettings.appName || 'AI Interview Pro'}
          className="inline-flex items-center shrink-0 rounded-lg bg-black px-2 py-1 ring-1 ring-slate-900/15 dark:ring-blue-500/30 shadow-sm"
        >
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
            alt={`${publicSettings.appName || 'AI Interview Pro'} logo`}
            className="h-8 w-auto max-w-[175px] object-contain brightness-110 contrast-105"
          />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            Candidate Workspace
          </p>
          <div className="space-y-0.5">
            {CANDIDATE_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                currentPath === item.path ||
                (item.path === '/results' && currentPath.startsWith('/reports/')) ||
                (item.path === '/start-interview' && currentPath.startsWith('/interview/'));
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200 font-medium'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {isAdmin && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <p className="px-3 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Administration
            </p>
            <div className="space-y-0.5">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active = currentPath === item.path;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleNav(item.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </span>
        </button>

        <div className="px-3 py-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
            {profile?.displayName || user?.displayName || 'Candidate'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {user?.email || ''} · {isAdmin ? 'Administrator' : 'Candidate'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg text-slate-600 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden flex transition-all duration-300 motion-reduce:transition-none ${
          mobileOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
        aria-hidden={!mobileOpen}
      >
        <div
          className={`fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity duration-300 motion-reduce:transition-none ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
        <aside
          id="workspace-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          className={`relative w-72 max-w-[85vw] bg-white dark:bg-[#091124] border-r border-slate-200 dark:border-blue-500/20 h-full z-10 shadow-[12px_0_36px_rgba(2,6,23,0.45)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarContent()}
        </aside>
      </div>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              aria-controls="workspace-nav-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className={`lg:hidden relative inline-flex items-center justify-center w-9 h-9 -ml-1 rounded-xl border transition-all duration-200 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                mobileOpen
                  ? 'border-blue-500/70 bg-blue-600/15 text-blue-600 dark:text-blue-300 shadow-[0_0_14px_rgba(59,130,246,0.4)]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:border-blue-400/70 hover:text-blue-600 dark:hover:text-blue-300 hover:shadow-[0_0_12px_rgba(59,130,246,0.3)]'
              }`}
            >
              <span className="relative w-4 h-3 flex flex-col justify-between items-center" aria-hidden="true">
                <span
                  className={`block h-0.5 w-4 rounded-full bg-current origin-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    mobileOpen ? 'translate-y-[5px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-0.5 w-4 rounded-full bg-current transition-all duration-200 motion-reduce:transition-none ${
                    mobileOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                  }`}
                />
                <span
                  className={`block h-0.5 w-4 rounded-full bg-current origin-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    mobileOpen ? '-translate-y-[5px] -rotate-45' : ''
                  }`}
                />
              </span>
            </button>
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
              {breadcrumb}
            </span>
          </div>

          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {primaryAction.label}
            </button>
          )}
        </header>

        {needsVerification && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 sm:px-6 lg:px-8 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-amber-900 dark:text-amber-200">
                Verify your email address to save interviews, CV analyses, and reports securely.
                {verificationMsg ? ` ${verificationMsg}` : ''}
              </p>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  className="text-amber-900 dark:text-amber-200 font-medium underline hover:no-underline whitespace-nowrap"
                >
                  Resend email
                </button>
                <button
                  type="button"
                  disabled={checkingVerify}
                  onClick={() => void handleRefreshVerify()}
                  className="px-3 py-1.5 rounded-md bg-amber-900 text-white dark:bg-amber-200 dark:text-amber-950 text-xs font-medium hover:opacity-90 whitespace-nowrap disabled:opacity-50"
                >
                  {checkingVerify ? 'Checking...' : "I've verified"}
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
