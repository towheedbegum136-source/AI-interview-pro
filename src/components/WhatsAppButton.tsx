import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { buildWhatsappUrl } from '../lib/whatsapp';

export function WhatsAppFloatingButton() {
  const { publicSettings } = useSettings();
  const url = buildWhatsappUrl(
    publicSettings.whatsappNumber,
    publicSettings.whatsappDefaultMessage,
  );

  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact support on WhatsApp"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-lg transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 whitespace-nowrap"
    >
      <MessageCircle className="w-4 h-4 shrink-0" />
      <span className="hidden sm:inline">WhatsApp Support</span>
    </a>
  );
}

export function WhatsAppInlineLink({
  label = 'Contact on WhatsApp',
  topic,
  variant = 'outline',
  fallbackAction,
}: {
  label?: string;
  topic?: string;
  variant?: 'outline' | 'solid' | 'quiet';
  fallbackAction?: () => void;
}) {
  const { publicSettings } = useSettings();
  const url = buildWhatsappUrl(
    publicSettings.whatsappNumber,
    publicSettings.whatsappDefaultMessage,
    topic,
  );

  const classes =
    variant === 'solid'
      ? 'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0'
      : variant === 'quiet'
        ? 'inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-700/30 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-sm font-medium transition-colors whitespace-nowrap shrink-0';

  if (!url) {
    if (fallbackAction) {
      return (
        <button type="button" onClick={fallbackAction} className={classes}>
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>{label}</span>
        </button>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
        <span>WhatsApp number can be configured in Admin Settings</span>
      </span>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={classes}>
      <MessageCircle className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </a>
  );
}
