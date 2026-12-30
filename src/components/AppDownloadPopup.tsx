import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Sparkles, X } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

const POPUP_LOGO_SRC = '/assets/aistudio/file_00000000364491fabc179713b1c19111_ee091587.png';
const STORAGE_KEY = 'ai_interview_pro_app_popup_date';
const POPUP_DELAY_MS = 1400;
const OPEN_DOWNLOAD_EVENT = 'ai-interview-pro:open-download-popup';

export function openAppDownloadPopup(): void {
  window.dispatchEvent(new CustomEvent(OPEN_DOWNLOAD_EVENT));
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hasShownToday(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === getTodayKey();
  } catch {
    return false;
  }
}

function markShownToday(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, getTodayKey());
  } catch {
    // Ignore storage restriction errors (private browsing)
  }
}

function isSafeHttpUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function AppDownloadPopup({ suppressed = false }: { suppressed?: boolean }) {
  const { publicSettings } = useSettings();
  const [open, setOpen] = useState(false);
  const [installTip, setInstallTip] = useState('');
  const [installed, setInstalled] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  const brandName = publicSettings.appName || 'AI Interview Pro';
  const downloadUrl = isSafeHttpUrl(publicSettings.appDownloadUrl);

  // Capture real native PWA install prompt when supported by the browser
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
    };
    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  // Open once per visitor per day after a short delay
  useEffect(() => {
    if (suppressed) return;
    if (hasShownToday()) return;

    const timer = window.setTimeout(() => {
      if (!hasShownToday()) {
        markShownToday();
        setOpen(true);
      }
    }, POPUP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [suppressed]);

  // Allow any Download button on the site to open the modal on demand
  useEffect(() => {
    const onManualOpen = () => {
      setInstallTip('');
      setOpen(true);
    };
    window.addEventListener(OPEN_DOWNLOAD_EVENT, onManualOpen);
    return () => window.removeEventListener(OPEN_DOWNLOAD_EVENT, onManualOpen);
  }, []);

  // Dismiss on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || suppressed) return null;

  const handleClose = () => {
    markShownToday();
    setOpen(false);
  };

  const handleInstallClick = async () => {
    markShownToday();
    if (deferredPromptRef.current) {
      try {
        await deferredPromptRef.current.prompt();
        const choice = await deferredPromptRef.current.userChoice;
        deferredPromptRef.current = null;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
          window.setTimeout(() => setOpen(false), 900);
          return;
        }
      } catch {
        // Fall through to inline browser guidance
      }
    }

    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    if (isIos) {
      setInstallTip('Tap the Share button in Safari, then choose "Add to Home Screen" to install the app.');
    } else {
      setInstallTip(
        'Open your browser menu and choose "Install AI Interview Pro" or "Add to Home screen" to get instant app access.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-popup-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-download-popup-title"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-popup-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top accent stripe */}
        <div className="h-1.5 w-full bg-gradient-to-r from-slate-900 via-blue-700 to-sky-500" />

        {/* Close (X) button */}
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close app download popup"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 text-center">
          {/* Uploaded AI Interview Pro Logo */}
          <div className="mx-auto mb-5 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 border border-slate-200/90 shadow-sm">
            <img
              src={POPUP_LOGO_SRC}
              alt={`${brandName} logo`}
              className="h-12 sm:h-14 w-auto object-contain"
            />
          </div>

          <h2
            id="app-download-popup-title"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Get {brandName}
          </h2>

          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            Practice realistic mock interviews with female AI voice coaching, build ATS-friendly CVs, and get instant feedback right from your device.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Voice & text practice
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              10 free interviews / mo
            </span>
          </div>

          {installed && (
            <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {brandName} is installed on your device!
            </div>
          )}

          {installTip && !installed && (
            <div className="mt-4 p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200 leading-relaxed text-left">
              {installTip}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            {downloadUrl ? (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleClose}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-md shadow-blue-900/20 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Now</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-md shadow-blue-900/20 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Now</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            >
              Maybe later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DownloadAppButton({
  className = '',
  label = 'Download App',
  iconOnly = false,
}: {
  className?: string;
  label?: string;
  iconOnly?: boolean;
}) {
  const { publicSettings } = useSettings();
  const downloadUrl = isSafeHttpUrl(publicSettings.appDownloadUrl);
  const brandName = publicSettings.appName || 'AI Interview Pro';

  if (downloadUrl) {
    return (
      <a
        href={downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Download ${brandName}`}
        title={`Download ${brandName}`}
        className={className}
      >
        <Download className="w-4 h-4 shrink-0" />
        {!iconOnly && <span>{label}</span>}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={openAppDownloadPopup}
      aria-label={`Download ${brandName}`}
      title={`Download ${brandName}`}
      className={className}
    >
      <Download className="w-4 h-4 shrink-0" />
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}

