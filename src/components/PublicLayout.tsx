import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  CreditCard,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  LineChart,
  Mic,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';
import { DownloadAppButton } from './AppDownloadPopup';
import { SocialIconsRow } from './SocialLinks';
import { WhatsAppInlineLink } from './WhatsAppButton';

export function PublicLayout({
  currentPath,
  onNavigate,
  children,
}: {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}) {
  const { user, isAdmin } = useAuth();
  const { publicSettings, siteContent } = useSettings();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const brandName = publicSettings.appName || 'AI Interview Pro';

  const navItems: Array<{
    label: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'About', path: '/about', icon: Info },
    { label: 'Pricing', path: '/pricing', icon: CreditCard },
    { label: 'Help & Support', path: '/support', icon: HelpCircle },
    { label: 'AI Interview Room', path: '/start-interview', icon: Mic },
    { label: 'Interview Results', path: '/results', icon: LineChart },
  ];

  // Lock background scroll, close on Escape, and restore focus to hamburger button on close
  useEffect(() => {
    if (!menuOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        toggleBtnRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 1280) {
        setMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [menuOpen]);

  // Close drawer when clicking outside both the drawer and hamburger button
  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (drawerRef.current?.contains(target)) return;
      if (toggleBtnRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [menuOpen]);

  const handleLink = (path: string) => {
    setMenuOpen(false);
    onNavigate(path);
  };

  const socialEntries = [
    { label: 'X / Twitter', href: siteContent.socialLinks?.twitter },
    { label: 'YouTube', href: siteContent.socialLinks?.youtube },
  ].filter((s): s is { label: string; href: string } => Boolean(s.href && /^https?:\/\//i.test(s.href)));

  const mobileDrawerItems: Array<{
    label: string;
    path: string;
    icon: React.ComponentType<{ className?: string }>;
    matchActive?: boolean;
  }> = [
    ...navItems,
    ...(isAdmin
      ? [{ label: 'Admin Panel', path: '/admin', icon: ShieldCheck }]
      : []),
    {
      label: 'Dashboard',
      path: user ? '/dashboard' : '/login',
      icon: LayoutDashboard,
      matchActive: currentPath === '/dashboard',
    },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleLink('/')}
            aria-label={brandName}
            className="inline-flex items-center shrink-0 rounded-lg bg-black px-2 py-1 ring-1 ring-slate-900/15 dark:ring-blue-500/30 shadow-sm transition-transform duration-200 hover:scale-[1.02]"
          >
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
              alt={`${brandName} logo`}
              className="h-8 sm:h-9 w-auto object-contain brightness-110 contrast-105"
            />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden xl:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleLink(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`transition-colors whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 ${
                    active ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleLink('/admin')}
                aria-current={currentPath.startsWith('/admin') ? 'page' : undefined}
                className={`transition-colors whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 ${
                  currentPath.startsWith('/admin') ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                }`}
              >
                Admin Panel
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <DownloadAppButton
              iconOnly
              className="hidden sm:inline-flex items-center justify-center p-2 rounded-lg text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 hover:shadow-[0_0_12px_rgba(59,130,246,0.35)] transition-all duration-200"
            />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark mode"
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleLink(user ? '/dashboard' : '/login')}
              className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-all duration-200 hover:shadow-[0_0_16px_rgba(59,130,246,0.45)] whitespace-nowrap shrink-0"
            >
              {user ? 'Dashboard' : 'Login / Sign Up'}
            </button>

            <button
              ref={toggleBtnRef}
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              className={`xl:hidden relative inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-all duration-200 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                menuOpen
                  ? 'border-blue-500/70 bg-blue-600/15 text-blue-600 dark:text-blue-300 shadow-[0_0_16px_rgba(59,130,246,0.45)]'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:border-blue-400/70 hover:text-blue-600 dark:hover:text-blue-300 hover:shadow-[0_0_14px_rgba(59,130,246,0.35)] active:scale-95 active:shadow-[0_0_18px_rgba(59,130,246,0.5)]'
              }`}
            >
              <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
              <span className="relative w-5 h-3.5 flex flex-col justify-between items-center" aria-hidden="true">
                <span
                  className={`block h-0.5 w-5 rounded-full bg-current origin-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    menuOpen ? 'translate-y-[6px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-0.5 w-5 rounded-full bg-current transition-all duration-200 ease-out motion-reduce:transition-none ${
                    menuOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                  }`}
                />
                <span
                  className={`block h-0.5 w-5 rounded-full bg-current origin-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                    menuOpen ? '-translate-y-[6px] -rotate-45' : ''
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Mobile & Tablet Slide-In Navigation Drawer */}
      <div
        className={`xl:hidden fixed inset-0 z-50 transition-all duration-300 motion-reduce:transition-none ${
          menuOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
        aria-hidden={!menuOpen}
      >
        {/* Backdrop */}
        <div
          className={`absolute inset-0 bg-slate-950/65 backdrop-blur-sm transition-opacity duration-300 motion-reduce:transition-none ${
            menuOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Slide-in Panel */}
        <aside
          ref={drawerRef}
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          className={`absolute top-0 right-0 h-full w-[86vw] max-w-sm flex flex-col overflow-hidden border-l border-blue-500/25 bg-gradient-to-b from-[#070d1f] via-[#0b1530] to-[#081024] text-slate-100 shadow-[-12px_0_40px_rgba(2,6,23,0.65)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
            menuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          {/* Ambient blue & purple lighting */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-blue-500/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-12 -left-16 w-52 h-52 rounded-full bg-indigo-500/20 blur-3xl"
          />

          {/* Drawer header */}
          <div className="relative flex items-center justify-between h-16 px-5 border-b border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => handleLink('/')}
              tabIndex={menuOpen ? 0 : -1}
              aria-label={brandName}
              className="inline-flex items-center shrink-0 rounded-lg bg-black px-2 py-1 ring-1 ring-blue-400/30"
            >
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
                alt={`${brandName} logo`}
                className="h-8 w-auto object-contain brightness-110 contrast-105"
              />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              tabIndex={menuOpen ? 0 : -1}
              aria-label="Close navigation menu"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-white/10 bg-white/5 text-slate-200 hover:bg-blue-500/20 hover:border-blue-400/40 hover:text-white hover:shadow-[0_0_12px_rgba(59,130,246,0.4)] transition-all duration-200 motion-reduce:transition-none"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable navigation links */}
          <nav
            aria-label="Mobile navigation"
            className="relative flex-1 overflow-y-auto drawer-scroll px-4 py-5 space-y-1.5"
          >
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-300/70">
              Navigation
            </p>
            {mobileDrawerItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.matchActive !== undefined
                  ? item.matchActive
                  : item.path === '/admin'
                    ? currentPath.startsWith('/admin')
                    : currentPath === item.path;
              return (
                <button
                  key={item.label}
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => handleLink(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`group w-full flex items-center justify-between gap-3 px-3.5 py-3 min-h-[46px] rounded-xl text-sm font-medium transition-all duration-200 motion-reduce:transition-none ${
                    active
                      ? 'bg-gradient-to-r from-blue-600/35 via-blue-500/20 to-indigo-600/20 text-white border border-blue-400/40 shadow-[0_0_18px_rgba(59,130,246,0.22)]'
                      : 'text-slate-300 border border-transparent hover:bg-white/[0.07] hover:border-blue-400/20 hover:text-white hover:translate-x-1 motion-reduce:hover:translate-x-0'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors ${
                        active
                          ? 'bg-blue-500/30 text-blue-200'
                          : 'bg-white/5 text-slate-300 group-hover:bg-blue-500/20 group-hover:text-blue-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                      active
                        ? 'text-blue-300 translate-x-0.5'
                        : 'text-slate-500 group-hover:text-blue-300 group-hover:translate-x-0.5'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Drawer footer */}
          <div className="relative px-4 pt-4 pb-6 border-t border-white/10 space-y-3 shrink-0 bg-[#070d1f]/60 backdrop-blur-sm">
            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-slate-200 transition-colors"
            >
              <span className="inline-flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-300" />
                ) : (
                  <Moon className="w-4 h-4 text-blue-300" />
                )}
                <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
              </span>
            </button>

            <DownloadAppButton
              label="Download App"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-blue-100 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/35 hover:shadow-[0_0_16px_rgba(59,130,246,0.35)] transition-all duration-200 motion-reduce:transition-none"
            />

            <button
              type="button"
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => handleLink(user ? '/dashboard' : '/login')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:via-blue-400 hover:to-indigo-500 shadow-[0_0_20px_rgba(59,130,246,0.45)] hover:shadow-[0_0_26px_rgba(96,165,250,0.65)] transition-all duration-200 motion-reduce:transition-none"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>{user ? 'Open Dashboard' : 'Login / Sign Up'}</span>
            </button>
          </div>
        </aside>
      </div>

      <main className="flex-1">{children}</main>

      <footer className="bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="inline-flex items-center rounded-xl bg-black px-2.5 py-1.5 ring-1 ring-slate-900/15 dark:ring-blue-500/30 shadow-sm">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
                alt={`${brandName} logo`}
                className="h-10 w-auto object-contain brightness-110 contrast-105"
              />
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm leading-relaxed">
              {publicSettings.tagline || 'Structured, realistic interview preparation across every profession and experience level.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <WhatsAppInlineLink
                label={
                  publicSettings.whatsappNumber
                    ? `WhatsApp Support (+${publicSettings.whatsappNumber})`
                    : 'WhatsApp Support'
                }
                variant="quiet"
                fallbackAction={() => onNavigate('/support')}
              />
              {siteContent.contactEmail && (
                <a
                  href={`mailto:${siteContent.contactEmail}`}
                  className="text-sm text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {siteContent.contactEmail}
                </a>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <DownloadAppButton
                label="Download App"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-lg shadow-[0_0_14px_rgba(59,130,246,0.35)] hover:shadow-[0_0_18px_rgba(96,165,250,0.5)] transition-all duration-200 whitespace-nowrap"
              />
              <SocialIconsRow
                onConfigureSocial={isAdmin ? () => onNavigate('/admin/content') : undefined}
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">Platform</p>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              {navItems.map((item) => (
                <li key={item.path}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">Connect & Account</p>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate(user ? '/dashboard' : '/login')}
                  className="hover:text-slate-900 dark:hover:text-slate-100"
                >
                  {user ? 'Candidate Dashboard' : 'Login / Sign Up'}
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/admin')}
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Admin Panel
                  </button>
                </li>
              )}
              {socialEntries.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <p>© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
          <p>AI scores are estimates for preparation and not guaranteed hiring predictions.</p>
        </div>
      </footer>
    </div>
  );
}
