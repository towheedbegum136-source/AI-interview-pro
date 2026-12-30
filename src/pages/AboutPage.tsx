import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { WhatsAppInlineLink } from '../components/WhatsAppButton';
import { useSettings } from '../context/SettingsContext';

export function AboutPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { publicSettings, siteContent } = useSettings();
  const brandName = publicSettings.appName || 'AI Interview Pro';

  return (
    <PublicLayout currentPath="/about" onNavigate={onNavigate}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-16">
        <section className="space-y-4">
          <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
            About {brandName}
          </p>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
            Fair, practical interview preparation built for every career path.
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
            {siteContent.aboutWhatIs}
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Our Mission</h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {siteContent.aboutMission}
            </p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Our Vision</h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {siteContent.aboutVision}
            </p>
          </div>
        </section>

        <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            How Our AI Technology Works
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-3xl">
            {siteContent.aboutHowAiWorks}
          </p>
        </section>

        <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-6">
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
            Why Candidates Choose {brandName}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {siteContent.aboutWhyChoose.map((reason, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              >
                <Check className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-1" />
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{reason}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-7 space-y-3">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Our Commitment to Job Seekers
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {siteContent.aboutGoals}
            </p>
          </div>
          <div className="md:col-span-5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Contact Information</h3>
            {siteContent.contactEmail ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Email:{' '}
                <a href={`mailto:${siteContent.contactEmail}`} className="text-blue-700 dark:text-blue-400 underline">
                  {siteContent.contactEmail}
                </a>
              </p>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Use our Support Center or WhatsApp link for direct inquiries.
              </p>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-400">{siteContent.contactLocation}</p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <WhatsAppInlineLink
                label="Message on WhatsApp"
                variant="outline"
                fallbackAction={() => onNavigate('/support')}
              />
              <button
                type="button"
                onClick={() => onNavigate('/start-interview')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                <span>Start AI Interview</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
