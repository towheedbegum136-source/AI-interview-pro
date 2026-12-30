import React, { useEffect, useState } from 'react';
import { Check, Download, ExternalLink, Share, Smartphone, Sparkles, X } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

const POPUP_LOGO_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg';
const APP_ICON_SRC = '/pwa-192x192.png';
const STORAGE_KEY = 'ai_interview_pro_app_popup_date';
const POPUP_DELAY_MS = 1400;
const OPEN_DOWNLOAD_EVENT = 'ai-interview-pro:open-download-popup';

export function openAppDownloadPopup(): void {
  window.dispatchEvent(new CustomEvent(OPEN_DOWNLOAD_EVENT));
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
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  const brandName = publicSettings.appName || 'AI Interview Pro';
  const downloadUrl = isSafeHttpUrl(publicSettings.appDownloadUrl);

  // Auto-open once per visitor per day (never if already installed on home screen)
  useEffect(() => {
    if (suppressed || isInstalled) return;
    if (hasShownToday()) return;

    const timer = window.setTimeout(() => {
      if (!hasShownToday() && !isInstalled) {
        markShownToday();
        setOpen(true);
      }
    }, POPUP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [suppressed, isInstalled]);

  // Allow any Download button on the site to open the modal on demand
  useEffect(() => {
    const onManualOpen = () => {
      setShowSteps(!isInstallable);
      setOpen(true);
    };
    window.addEventListener(OPEN_DOWNLOAD_EVENT, onManualOpen);
    return () => window.removeEventListener(OPEN_DOWNLOAD_EVENT, onManualOpen);
  }, [isInstallable]);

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
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        setJustInstalled(true);
        window.setTimeout(() => setOpen(false), 1200);
        return;
      }
    }
    setShowSteps(true);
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
          {/* App Icon + Brand Wordmark */}
          <div className="mx-auto mb-5 flex flex-col items-center gap-3">
            <img
              src={APP_ICON_SRC}
              alt={`${brandName} app icon`}
              className="w-16 h-16 rounded-2xl shadow-lg shadow-blue-950/40 ring-1 ring-blue-500/35"
            />
            <div className="inline-flex items-center justify-center rounded-xl bg-black px-4 py-2 border border-blue-500/30 shadow-md">
              <img
                src={POPUP_LOGO_SRC}
                alt={`${brandName} logo`}
                className="h-8 sm:h-9 w-auto object-contain brightness-110 contrast-105"
              />
            </div>
          </div>

          <h2
            id="app-download-popup-title"
            className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          >
            Add {brandName} to Home Screen
          </h2>

          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            Install the app right on your phone or desktop for one-tap access to AI interviews, voice coaching, CV Maker, and PDF reports.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Instant home screen icon
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Full-screen app experience
            </span>
          </div>

          {(justInstalled || isInstalled) && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {brandName} is installed on your device! Check your home screen or apps list.
            </div>
          )}

          {showSteps && !justInstalled && !isInstalled && (
            <div className="mt-4 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-950 dark:text-blue-100 leading-relaxed text-left space-y-2">
              <p className="font-semibold flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                {isIOS
                  ? 'Add to Home Screen on iPhone / iPad:'
                  : isAndroid
                    ? 'Add to Home Screen on Android (Chrome):'
                    : 'Install on Desktop (Chrome / Edge):'}
              </p>
              {isIOS ? (
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Tap the <strong>Share</strong> icon{' '}
                    <Share className="inline w-3 h-3 -mt-0.5 text-blue-700 dark:text-blue-300" /> at the bottom of Safari.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top-right corner.
                  </li>
                </ol>
              ) : isAndroid ? (
                <ol className="list-decimal list-inside space-y-1">
                  <li>Tap the <strong>three dots (⋮)</strong> menu in the top-right of Chrome.</li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Install</strong> to place the icon on your home screen.
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Click the <strong>Install icon</strong> in your browser&rsquo;s address bar (or open browser menu → <strong>Save and share → Install {brandName}</strong>).
                  </li>
                  <li>
                    Click <strong>Install</strong> to add it to your desktop / home screen.
                  </li>
                </ol>
              )}
              {isInIframe && (
                <p className="pt-1.5 border-t border-blue-200/70 dark:border-blue-800/70 text-[11px] text-blue-800 dark:text-blue-200">
                  Tip: Open the standalone website URL directly in Chrome or Safari (not inside a preview frame) for the one-tap Install popup.
                </p>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5">
            {downloadUrl ? (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleClose}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl shadow-md shadow-blue-900/25 transition-all"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Download App</span>
              </a>
            ) : !justInstalled && !isInstalled ? (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl shadow-md shadow-blue-900/25 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>{isInstallable ? 'Install to Home Screen' : 'Show Install Steps'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            >
              {justInstalled || isInstalled ? 'Done' : 'Maybe later'}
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
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const downloadUrl = isSafeHttpUrl(publicSettings.appDownloadUrl);
  const brandName = publicSettings.appName || 'AI Interview Pro';

  // Hide install button once the app is already running from the home screen (unless custom APK/store URL is configured)
  if (isInstalled && !downloadUrl) {
    return null;
  }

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

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted' || outcome === 'dismissed') return;
    }
    openAppDownloadPopup();
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      aria-label={`Add ${brandName} to Home Screen`}
      title={`Install ${brandName} on Home Screen`}
      className={className}
    >
      <Download className="w-4 h-4 shrink-0" />
      {!iconOnly && <span>{isInstallable ? 'Install App' : label}</span>}
    </button>
  );
}
