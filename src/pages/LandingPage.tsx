import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, FileText, Mic, Shield } from 'lucide-react';
import { DownloadAppButton } from '../components/AppDownloadPopup';
import { PublicLayout } from '../components/PublicLayout';
import { SocialConnectSection } from '../components/SocialLinks';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

const HERO_VIDEO = '/assets/aistudio/218907092_1798633035933144_67b4c5bf.mp4';
const HERO_POSTER = '/assets/hero-poster.jpg';
const AVATAR_IMAGE = '/src/assets/images/ai_interviewer_avatar_1798468588386.jpg';
const CV_IMAGE = '/src/assets/images/cv_workspace_desk_1798468589974.jpg';

const INDUSTRIES = [
  'Software & Cloud Engineering',
  'Healthcare & Clinical Practice',
  'Finance & Accounting',
  'Product & Design',
  'Law & Compliance',
  'Marketing & Sales',
  'Operations & Supply Chain',
  'Education & Research',
  'Data Science & Analytics',
  'Human Resources',
  'Civil & Mechanical Engineering',
  'Executive Leadership',
];

export function LandingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, isAdmin } = useAuth();
  const { publicSettings, pricingSettings, siteContent } = useSettings();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);

  const interviewerPhoto = publicSettings.interviewerAvatarUrl || AVATAR_IMAGE;

  useEffect(() => {
    const video = heroVideoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    const playAttempt = video.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        // Retry once user interacts if a browser temporarily blocks autoplay
        const resumeOnInteract = () => {
          video.muted = true;
          video.play().catch(() => {});
          window.removeEventListener('pointerdown', resumeOnInteract);
          window.removeEventListener('keydown', resumeOnInteract);
        };
        window.addEventListener('pointerdown', resumeOnInteract, { once: true });
        window.addEventListener('keydown', resumeOnInteract, { once: true });
      });
    }
  }, []);

  const handleVideoEnded = () => {
    const video = heroVideoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.play().catch(() => {});
  };

  return (
    <PublicLayout currentPath="/" onNavigate={onNavigate}>
      {/* Full-Width Hero Banner with Brighter Autoplay Looping Video & Ambient Lighting */}
      <section className="relative w-full overflow-hidden bg-slate-900 min-h-[560px] sm:min-h-[610px] lg:min-h-[680px] flex items-center">
        <video
          ref={heroVideoRef}
          src={HERO_VIDEO}
          poster={HERO_POSTER}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          onEnded={handleVideoEnded}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center brightness-115 contrast-105 saturate-110 pointer-events-none select-none"
        />

        {/* Balanced light-tinted scrim for crisp video visibility & strong text contrast */}
        <div
          className="absolute inset-0 bg-gradient-to-r from-slate-950/74 via-slate-900/42 to-slate-900/15 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/55 via-slate-950/20 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Subtle blue & purple futuristic ambient lighting */}
        <div
          className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-blue-500/25 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 right-1/6 h-96 w-96 rounded-full bg-violet-500/25 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-1/4 right-1/3 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        {/* Hero Foreground Content */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24 lg:py-28">
          <div className="max-w-2xl">
            <p className="animate-hero-fade inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-blue-100 tracking-wide mb-5">
              <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.8)]" aria-hidden="true" />
              Universal AI Interview Platform · All industries
            </p>
            <h1
              className="animate-hero-fade font-bold tracking-tight text-white leading-[1.08] drop-shadow-[0_2px_16px_rgba(15,23,42,0.55)]"
              style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.85rem)' }}
            >
              {siteContent.heroHeadline}
            </h1>
            <p className="animate-hero-fade-delay mt-6 text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl drop-shadow-[0_1px_10px_rgba(15,23,42,0.5)]">
              {siteContent.heroSubheadline}
            </p>

            <div className="animate-hero-fade-delay mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate(user ? '/start-interview' : '/register')}
                className="group inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 rounded-xl shadow-[0_8px_28px_rgba(37,99,235,0.42)] hover:shadow-[0_12px_34px_rgba(109,40,217,0.48)] transition-all duration-300 hover:-translate-y-0.5 whitespace-nowrap"
              >
                <span>Start AI Interview</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/30 backdrop-blur-md rounded-xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.28)] whitespace-nowrap"
              >
                Explore Features
              </a>
              <DownloadAppButton
                label="Download App"
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold text-blue-50 bg-blue-600/25 hover:bg-blue-500/35 border border-sky-300/45 backdrop-blur-md rounded-xl shadow-[0_0_20px_rgba(56,189,248,0.22)] hover:shadow-[0_0_26px_rgba(56,189,248,0.42)] transition-all duration-300 hover:-translate-y-0.5 whitespace-nowrap"
              />
            </div>

            <p className="animate-hero-fade-delay mt-8 text-xs sm:text-sm text-slate-100/90 drop-shadow-[0_1px_8px_rgba(15,23,42,0.45)]">
              Adaptive questioning · Camera self-view · Voice transcription · CV Maker & PDF reports
            </p>
          </div>
        </div>
      </section>

      {/* Capability summary strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              7 formats
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              HR, Technical, Behavioral, Practical, Managerial, Expert, and Complete Mock.
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              3+ levels
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Beginner, Intermediate, Advanced, and Executive difficulty calibration.
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              10 languages
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Rehearse in the language your real interview requires.
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              PDF / DOCX
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Grounded CV analysis and job description comparison with zero invented facts.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            How It Works
          </h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: '01',
                title: 'Choose role, difficulty & optional CV',
                body: 'Select any job title, industry, seniority, difficulty level, language, and duration. Attach an analyzed CV to personalize recruiter follow-ups.',
              },
              {
                step: '02',
                title: 'Interview naturally in real time',
                body: 'Enable optional local camera self-view and microphone recording or type your responses. Track pacing with the built-in interview timer.',
              },
              {
                step: '03',
                title: 'Review reports, compare & retake',
                body: 'Receive overall /100 ratings, grammar and language feedback, PDF export, performance-over-time charts, and personalized career plans.',
              },
            ].map((item) => (
              <div key={item.step} className="pt-5 border-t border-slate-300 dark:border-slate-700">
                <span className="font-mono tabular-nums text-xs text-blue-700 dark:text-blue-400">
                  {item.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits / Features Bento */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Benefits of AI-powered interview preparation
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-400">
            Practice anytime without scheduling friction, and receive honest, itemized feedback strictly tied to your answers and resume.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                01. Virtual AI Interview Room · Local camera & voice
              </p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100">
                Realistic recruiter dialogue with optional camera and microphone
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Toggle your local browser camera on or off for private framing practice, speak with live transcription and spoken prompts, or switch effortlessly to text mode.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                <img
                  src={interviewerPhoto}
                  alt={publicSettings.interviewerName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {publicSettings.interviewerName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {publicSettings.interviewerTitle || 'Principal Interviewer'} · Reference portrait
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    Voice & text modes
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    Local-only camera preview
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
            <div className="h-48 bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <img
                src={CV_IMAGE}
                alt="Printed resume alongside laptop on clean desk"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                02. CV Analysis & Job Matching
              </p>
              <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                Interview directly from your real CV
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Upload PDF, DOCX, or TXT files to identify strengths, missing qualifications, and job-description match scores.
              </p>
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>Strictly grounded — never invents facts</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Categories */}
      <section className="bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200 dark:border-slate-800 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Supported job categories and industries
          </h2>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-4">
            {INDUSTRIES.map((industry) => (
              <div
                key={industry}
                className="py-3 border-b border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300"
              >
                {industry}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Authentic Admin-Editable Testimonials */}
      {siteContent.testimonials && siteContent.testimonials.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Candidate Stories
          </h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {siteContent.testimonials.map((t, idx) => (
              <blockquote
                key={idx}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <footer className="text-xs text-slate-500 dark:text-slate-400">
                  <strong className="text-slate-900 dark:text-slate-100">{t.name}</strong> · {t.role}
                  {t.organization ? `, ${t.organization}` : ''}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {/* Pricing Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Flexible plans for every stage
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Start free or upgrade for detailed skill reports, CV analysis, and career guidance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/pricing')}
            className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            View full pricing & yearly savings
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          {pricingSettings.plans.map((plan) => (
            <div
              key={plan.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6"
            >
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{plan.name}</h3>
                <p className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {pricingSettings.currencySymbol}
                  {plan.monthlyPrice}
                  <span className="text-sm font-normal text-slate-500"> / mo</span>
                </p>
                <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                  {plan.features.slice(0, 4).map((f, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Choose {plan.name}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ Section */}
      <section className="bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Frequently Asked Questions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/support')}
              className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Visit Help & Support
            </button>
          </div>

          <div className="space-y-3">
            {siteContent.faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Social Media Connection Section */}
      <SocialConnectSection isAdmin={isAdmin} onNavigate={onNavigate} />
    </PublicLayout>
  );
}
