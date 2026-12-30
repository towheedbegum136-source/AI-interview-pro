import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';

export const DEFAULT_INSTAGRAM_URL = 'https://www.instagram.com/AI_interview_pro/';
export const DEFAULT_FACEBOOK_URL = 'https://www.facebook.com/share/1FduStAPaK/';
export const DEFAULT_LINKEDIN_URL = 'https://www.linkedin.com/in/ahadkhan-mohb-176030392';
export const INSTAGRAM_HANDLE = '@AI_interview_pro';

function isSafeHttpUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function InstagramLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2.25" y="2.25" width="19.5" height="19.5" rx="5.5" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="4.35" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="17.6" cy="6.4" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function FacebookLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M13.6 21v-8.1h2.72l.41-3.16H13.6V7.72c0-.91.26-1.54 1.56-1.54h1.67V3.36A22.5 22.5 0 0 0 14.4 3.2c-2.41 0-4.06 1.47-4.06 4.17v2.37H7.62v3.16h2.72V21h3.26Z" />
    </svg>
  );
}

export function LinkedInLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.07 8.22C14.27 8.22 13.34 9.21 12.88 9.94V8.5H9.5C9.55 9.48 9.5 19.5 9.5 19.5H12.88V13.36C12.88 13.02 12.91 12.69 13.01 12.45C13.28 11.78 13.9 11.09 14.94 11.09C16.29 11.09 17.06 12.12 17.06 13.63V19.5H20.44V13.02Z" />
    </svg>
  );
}

export function SocialIconsRow({
  onConfigureSocial,
}: {
  onConfigureSocial?: () => void;
}) {
  const { siteContent } = useSettings();
  const [hint, setHint] = useState<'facebook' | 'linkedin' | null>(null);

  const instagramUrl = isSafeHttpUrl(siteContent.socialLinks?.instagram) || DEFAULT_INSTAGRAM_URL;
  const facebookUrl = isSafeHttpUrl(siteContent.socialLinks?.facebook) || DEFAULT_FACEBOOK_URL;
  const linkedinUrl = isSafeHttpUrl(siteContent.socialLinks?.linkedin) || DEFAULT_LINKEDIN_URL;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3">
        <a
          href={instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Follow ${INSTAGRAM_HANDLE} on Instagram`}
          aria-label={`Follow AI Interview Pro (${INSTAGRAM_HANDLE}) on Instagram (opens in a new tab)`}
          className="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:text-white hover:bg-gradient-to-tr hover:from-amber-500 hover:via-pink-600 hover:to-violet-600 hover:shadow-[0_0_20px_rgba(236,72,153,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-500"
        >
          <InstagramLogo className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />
        </a>

        {facebookUrl ? (
          <a
            href={facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Follow AI Interview Pro on Facebook"
            aria-label="Follow AI Interview Pro on Facebook (opens in a new tab)"
            className="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:text-white hover:bg-[#1877F2] hover:shadow-[0_0_20px_rgba(24,119,242,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <FacebookLogo className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />
          </a>
        ) : (
          <button
            type="button"
            title="Facebook page URL can be set in Admin → Website Content"
            aria-label="Facebook page link (not yet configured in Admin Settings)"
            onClick={() => {
              if (onConfigureSocial) {
                onConfigureSocial();
              } else {
                setHint((v) => (v === 'facebook' ? null : 'facebook'));
              }
            }}
            className="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:text-white hover:bg-[#1877F2] hover:shadow-[0_0_20px_rgba(24,119,242,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <FacebookLogo className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />
          </button>
        )}

        {linkedinUrl ? (
          <a
            href={linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Connect with AI Interview Pro on LinkedIn"
            aria-label="Connect with AI Interview Pro on LinkedIn (opens in a new tab)"
            className="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:text-white hover:bg-[#0A66C2] hover:shadow-[0_0_20px_rgba(10,102,194,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A66C2]"
          >
            <LinkedInLogo className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />
          </a>
        ) : (
          <button
            type="button"
            title="LinkedIn page URL can be set in Admin → Website Content"
            aria-label="LinkedIn page link (not yet configured in Admin Settings)"
            onClick={() => {
              if (onConfigureSocial) {
                onConfigureSocial();
              } else {
                setHint((v) => (v === 'linkedin' ? null : 'linkedin'));
              }
            }}
            className="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 transition-all duration-300 hover:-translate-y-0.5 hover:border-transparent hover:text-white hover:bg-[#0A66C2] hover:shadow-[0_0_20px_rgba(10,102,194,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A66C2]"
          >
            <LinkedInLogo className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />
          </button>
        )}
      </div>

      {hint === 'facebook' && !facebookUrl && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Add your Facebook Page URL under Admin → Website Content.
        </p>
      )}
      {hint === 'linkedin' && !linkedinUrl && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Add your LinkedIn Page URL under Admin → Website Content.
        </p>
      )}
    </div>
  );
}

export function SocialConnectSection({
  isAdmin,
  onNavigate,
}: {
  isAdmin?: boolean;
  onNavigate: (path: string) => void;
}) {
  const { siteContent } = useSettings();
  const [hint, setHint] = useState<'facebook' | 'linkedin' | null>(null);

  const instagramUrl = isSafeHttpUrl(siteContent.socialLinks?.instagram) || DEFAULT_INSTAGRAM_URL;
  const facebookUrl = isSafeHttpUrl(siteContent.socialLinks?.facebook) || DEFAULT_FACEBOOK_URL;
  const linkedinUrl = isSafeHttpUrl(siteContent.socialLinks?.linkedin) || DEFAULT_LINKEDIN_URL;

  return (
    <section
      id="connect"
      className="relative overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-16 sm:py-20"
    >
      {/* Subtle blue & purple ambient lighting */}
      <div
        className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-blue-500/15 dark:bg-blue-600/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-violet-500/15 dark:bg-violet-600/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Connect With AI Interview Pro
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Stay connected with us for AI interview tips, career guidance, updates and professional growth.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-5xl mx-auto">
          {/* Instagram Card */}
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={`Follow ${INSTAGRAM_HANDLE} on Instagram`}
            aria-label={`Connect with AI Interview Pro on Instagram at ${INSTAGRAM_HANDLE} (opens in a new tab)`}
            className="group relative flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-sm p-5 transition-all duration-300 hover:-translate-y-1 hover:border-pink-400/60 dark:hover:border-pink-500/50 hover:shadow-[0_12px_32px_-8px_rgba(236,72,153,0.3)]"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-500 via-pink-600 to-violet-600 text-white shadow-md shadow-pink-500/25 transition-transform duration-300 group-hover:scale-105">
                <InstagramLogo className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">Instagram</p>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                  {INSTAGRAM_HANDLE}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-5 h-5 shrink-0 text-slate-400 transition-all duration-300 group-hover:text-pink-600 dark:group-hover:text-pink-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>

          {/* Facebook Card */}
          {facebookUrl ? (
            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Follow AI Interview Pro on Facebook"
              aria-label="Connect with AI Interview Pro on Facebook (opens in a new tab)"
              className="group relative flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-sm p-5 transition-all duration-300 hover:-translate-y-1 hover:border-blue-400/70 dark:hover:border-blue-500/50 hover:shadow-[0_12px_32px_-8px_rgba(24,119,242,0.32)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1877F2] text-white shadow-md shadow-blue-500/25 transition-transform duration-300 group-hover:scale-105">
                  <FacebookLogo className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">Facebook</p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                    AI Interview Pro Page
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-5 h-5 shrink-0 text-slate-400 transition-all duration-300 group-hover:text-[#1877F2] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          ) : (
            <button
              type="button"
              title="Facebook page URL can be configured in Admin → Website Content"
              aria-label="Facebook page link (add URL in Admin Website Content)"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('/admin/content');
                } else {
                  setHint((v) => (v === 'facebook' ? null : 'facebook'));
                }
              }}
              className="group relative flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-sm p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-blue-400/70 dark:hover:border-blue-500/50 hover:shadow-[0_12px_32px_-8px_rgba(24,119,242,0.28)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1877F2] text-white shadow-md shadow-blue-500/25 transition-transform duration-300 group-hover:scale-105">
                  <FacebookLogo className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">Facebook</p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                    {isAdmin ? 'Click to add Facebook URL' : 'Coming soon on Facebook'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-5 h-5 shrink-0 text-slate-400 transition-all duration-300 group-hover:text-[#1877F2]" />
            </button>
          )}

          {/* LinkedIn Card */}
          {linkedinUrl ? (
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Connect with AI Interview Pro on LinkedIn"
              aria-label="Connect with AI Interview Pro on LinkedIn (opens in a new tab)"
              className="group relative flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-sm p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#0A66C2]/70 dark:hover:border-[#0A66C2]/70 hover:shadow-[0_12px_32px_-8px_rgba(10,102,194,0.34)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0A66C2] text-white shadow-md shadow-blue-700/25 transition-transform duration-300 group-hover:scale-105">
                  <LinkedInLogo className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">LinkedIn</p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                    AI Interview Pro
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-5 h-5 shrink-0 text-slate-400 transition-all duration-300 group-hover:text-[#0A66C2] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          ) : (
            <button
              type="button"
              title="LinkedIn page URL can be configured in Admin → Website Content"
              aria-label="LinkedIn page link (add URL in Admin Website Content)"
              onClick={() => {
                if (isAdmin) {
                  onNavigate('/admin/content');
                } else {
                  setHint((v) => (v === 'linkedin' ? null : 'linkedin'));
                }
              }}
              className="group relative flex items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 backdrop-blur-sm p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-[#0A66C2]/70 dark:hover:border-[#0A66C2]/70 hover:shadow-[0_12px_32px_-8px_rgba(10,102,194,0.3)]"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0A66C2] text-white shadow-md shadow-blue-700/25 transition-transform duration-300 group-hover:scale-105">
                  <LinkedInLogo className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">LinkedIn</p>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                    {isAdmin ? 'Click to add LinkedIn URL' : 'Coming soon on LinkedIn'}
                  </p>
                </div>
              </div>
              <ArrowUpRight className="w-5 h-5 shrink-0 text-slate-400 transition-all duration-300 group-hover:text-[#0A66C2]" />
            </button>
          )}
        </div>

        {hint === 'facebook' && !facebookUrl && (
          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Our official Facebook page link will be live here soon.
          </p>
        )}
        {hint === 'linkedin' && !linkedinUrl && (
          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
            Our official LinkedIn page link will be live here soon.
          </p>
        )}
      </div>
    </section>
  );
}
