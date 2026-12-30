import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useSettings } from '../../context/SettingsContext';
import { recordAdminAction } from '../../lib/adminLogs';
import { db } from '../../lib/firebase';
import type { FaqItem, TestimonialItem } from '../../types';

export function AdminContentPage() {
  const { siteContent, refreshSiteContent } = useSettings();

  const [heroHeadline, setHeroHeadline] = useState(siteContent.heroHeadline);
  const [heroSubheadline, setHeroSubheadline] = useState(siteContent.heroSubheadline);
  const [aboutMission, setAboutMission] = useState(siteContent.aboutMission);
  const [aboutVision, setAboutVision] = useState(siteContent.aboutVision);
  const [aboutWhatIs, setAboutWhatIs] = useState(siteContent.aboutWhatIs);
  const [aboutHowAiWorks, setAboutHowAiWorks] = useState(siteContent.aboutHowAiWorks);
  const [aboutWhyChooseText, setAboutWhyChooseText] = useState(siteContent.aboutWhyChoose.join('\n'));
  const [aboutGoals, setAboutGoals] = useState(siteContent.aboutGoals);
  const [contactEmail, setContactEmail] = useState(siteContent.contactEmail);
  const [contactLocation, setContactLocation] = useState(siteContent.contactLocation);
  const [socialLinks, setSocialLinks] = useState(siteContent.socialLinks);
  const [faqs, setFaqs] = useState<FaqItem[]>(siteContent.faqs);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>(siteContent.testimonials);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setHeroHeadline(siteContent.heroHeadline);
    setHeroSubheadline(siteContent.heroSubheadline);
    setAboutMission(siteContent.aboutMission);
    setAboutVision(siteContent.aboutVision);
    setAboutWhatIs(siteContent.aboutWhatIs);
    setAboutHowAiWorks(siteContent.aboutHowAiWorks);
    setAboutWhyChooseText(siteContent.aboutWhyChoose.join('\n'));
    setAboutGoals(siteContent.aboutGoals);
    setContactEmail(siteContent.contactEmail);
    setContactLocation(siteContent.contactLocation);
    setSocialLinks(siteContent.socialLinks);
    setFaqs(siteContent.faqs);
    setTestimonials(siteContent.testimonials);
  }, [siteContent]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (heroHeadline.trim().length < 3) {
      setError('Hero headline must be at least 3 characters.');
      return;
    }
    setSaving(true);
    try {
      const cleanFaqs = faqs
        .filter((f) => f.question.trim() && f.answer.trim())
        .slice(0, 40)
        .map((f) => ({
          category: (f.category.trim() || 'General').slice(0, 40),
          question: f.question.trim().slice(0, 240),
          answer: f.answer.trim().slice(0, 1200),
        }));
      const cleanTestimonials = testimonials
        .filter((t) => t.name.trim() && t.quote.trim())
        .slice(0, 30)
        .map((t) => ({
          name: t.name.trim().slice(0, 100),
          role: t.role.trim().slice(0, 100),
          organization: t.organization.trim().slice(0, 100),
          quote: t.quote.trim().slice(0, 800),
        }));

      await setDoc(doc(db, 'settings', 'content'), {
        heroHeadline: heroHeadline.trim().slice(0, 200),
        heroSubheadline: heroSubheadline.trim().slice(0, 600),
        aboutMission: aboutMission.trim().slice(0, 2000),
        aboutVision: aboutVision.trim().slice(0, 2000),
        aboutWhatIs: aboutWhatIs.trim().slice(0, 2500),
        aboutHowAiWorks: aboutHowAiWorks.trim().slice(0, 2500),
        aboutWhyChoose: aboutWhyChooseText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        aboutGoals: aboutGoals.trim().slice(0, 2000),
        contactEmail: contactEmail.trim().slice(0, 254),
        contactLocation: contactLocation.trim().slice(0, 160),
        socialLinks: {
          linkedin: (socialLinks.linkedin || '').trim().slice(0, 300),
          twitter: (socialLinks.twitter || '').trim().slice(0, 300),
          youtube: (socialLinks.youtube || '').trim().slice(0, 300),
          instagram: (socialLinks.instagram || '').trim().slice(0, 300),
          facebook: (socialLinks.facebook || '').trim().slice(0, 300),
        },
        faqs: cleanFaqs,
        testimonials: cleanTestimonials,
        updatedAt: serverTimestamp(),
      });

      await recordAdminAction(
        'UPDATE_SITE_CONTENT',
        'settings',
        `Updated website copy, ${cleanFaqs.length} FAQs, and ${cleanTestimonials.length} testimonials.`,
        'content',
      );
      await refreshSiteContent();
      setNotice('Website content saved and published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website content.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Website Content Manager
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Edit Home hero copy, About Us content, social links, Help Center FAQs, and authentic user testimonials.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50 self-start"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </div>

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Home Hero */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Home Hero</h2>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Headline
          </label>
          <input
            type="text"
            value={heroHeadline}
            onChange={(e) => setHeroHeadline(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Subheadline
          </label>
          <textarea
            rows={3}
            value={heroSubheadline}
            onChange={(e) => setHeroSubheadline(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </section>

      {/* About Page */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">About Us Content</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Mission
            </label>
            <textarea
              rows={3}
              value={aboutMission}
              onChange={(e) => setAboutMission(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Vision
            </label>
            <textarea
              rows={3}
              value={aboutVision}
              onChange={(e) => setAboutVision(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            What is our AI Interview Agent?
          </label>
          <textarea
            rows={3}
            value={aboutWhatIs}
            onChange={(e) => setAboutWhatIs(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            How our AI technology works
          </label>
          <textarea
            rows={3}
            value={aboutHowAiWorks}
            onChange={(e) => setAboutHowAiWorks(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Why candidates choose us (one point per line)
          </label>
          <textarea
            rows={4}
            value={aboutWhyChooseText}
            onChange={(e) => setAboutWhyChooseText(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Goals & commitment
          </label>
          <textarea
            rows={2}
            value={aboutGoals}
            onChange={(e) => setAboutGoals(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </section>

      {/* Contact & Social Links */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Contact & Social Links
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Public contact email
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="support@yourdomain.com"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Location / availability
            </label>
            <input
              type="text"
              value={contactLocation}
              onChange={(e) => setContactLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          {(['linkedin', 'twitter', 'youtube', 'instagram', 'facebook'] as const).map((key) => (
            <div key={key}>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1 capitalize">
                {key} URL
              </label>
              <input
                type="url"
                value={socialLinks[key] || ''}
                onChange={(e) => setSocialLinks((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={`https://${key}.com/...`}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          ))}
        </div>
      </section>

      {/* FAQs */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Help Center FAQs ({faqs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Used on the Home page, searchable Help Center, and as context for the AI support assistant.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFaqs((prev) => [...prev, { category: 'General', question: '', answer: '' }])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add FAQ</span>
          </button>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={faq.category}
                  onChange={(e) =>
                    setFaqs((prev) => prev.map((f, i) => (i === idx ? { ...f, category: e.target.value } : f)))
                  }
                  placeholder="Category"
                  className="sm:w-40 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) =>
                    setFaqs((prev) => prev.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f)))
                  }
                  placeholder="Question"
                  className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg self-start"
                  aria-label="Remove FAQ"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <textarea
                rows={2}
                value={faq.answer}
                onChange={(e) =>
                  setFaqs((prev) => prev.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f)))
                }
                placeholder="Answer"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Authentic Testimonials */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Verified User Testimonials ({testimonials.length})
            </h2>
            <p className="text-xs text-slate-500">
              Starts empty until you add genuine candidate feedback. The Home page hides the section automatically when empty.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setTestimonials((prev) => [...prev, { name: '', role: '', organization: '', quote: '' }])
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Testimonial</span>
          </button>
        </div>

        {testimonials.length === 0 ? (
          <p className="text-sm text-slate-500 py-2">
            No testimonials published yet. Only add quotes submitted with candidate permission.
          </p>
        ) : (
          <div className="space-y-4">
            {testimonials.map((t, idx) => (
              <div key={idx} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={t.name}
                    onChange={(e) =>
                      setTestimonials((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                    }
                    placeholder="Full name"
                    className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    value={t.role}
                    onChange={(e) =>
                      setTestimonials((prev) => prev.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x)))
                    }
                    placeholder="Job title / role"
                    className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={t.organization}
                      onChange={(e) =>
                        setTestimonials((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, organization: e.target.value } : x)),
                        )
                      }
                      placeholder="Organization"
                      className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => setTestimonials((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      aria-label="Remove testimonial"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={t.quote}
                  onChange={(e) =>
                    setTestimonials((prev) => prev.map((x, i) => (i === idx ? { ...x, quote: e.target.value } : x)))
                  }
                  placeholder="Verbatim quote from the candidate..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </form>
  );
}
