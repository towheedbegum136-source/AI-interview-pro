import React, { useState } from 'react';
import { Check, Copy, Loader2, Save, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postJson } from '../lib/api';

interface ImprovedProfileResult {
  improvedHeadline: string;
  improvedAboutMe: string;
  improvedWorkExperience: string;
  improvedSkillsAndAchievements: string;
  improvedCareerObjectives: string;
  improvedProfessionalSummary: string;
  tips: string[];
}

export function CandidateProfilePage() {
  const { user, profile, isAdmin, updateUserProfile, sendPasswordReset } = useAuth();
  const { aiSettings } = useSettings();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [headline, setHeadline] = useState(profile?.headline || '');
  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [industry, setIndustry] = useState(profile?.industry || '');
  const [experienceLevel, setExperienceLevel] = useState(profile?.experienceLevel || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [bio, setBio] = useState(profile?.bio || '');

  // AI Profile Improver inputs
  const [workExperience, setWorkExperience] = useState('');
  const [skillsAndAchievements, setSkillsAndAchievements] = useState('');
  const [careerObjectives, setCareerObjectives] = useState('');
  const [professionalSummary, setProfessionalSummary] = useState('');
  const [improving, setImproving] = useState(false);
  const [improveError, setImproveError] = useState('');
  const [suggestions, setSuggestions] = useState<ImprovedProfileResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        displayName,
        headline,
        targetRole,
        industry,
        experienceLevel,
        phone,
        bio,
      });
      setNotice('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    setNotice('');
    setError('');
    try {
      await sendPasswordReset(user.email);
      setNotice(`A password reset link has been sent to ${user.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  const handleImproveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setImproveError('');
    setSuggestions(null);
    setImproving(true);
    try {
      const result = await postJson<ImprovedProfileResult>('/api/profile/improve', {
        targetRole: targetRole.trim() || undefined,
        industry: industry.trim() || undefined,
        experienceLevel: experienceLevel.trim() || undefined,
        headline: headline.trim() || undefined,
        aboutMe: bio.trim() || undefined,
        workExperience: workExperience.trim() || undefined,
        skillsAndAchievements: skillsAndAchievements.trim() || undefined,
        careerObjectives: careerObjectives.trim() || undefined,
        professionalSummary: professionalSummary.trim() || undefined,
        modelName: aiSettings.modelName,
      });
      setSuggestions(result);
    } catch (err) {
      setImproveError(err instanceof Error ? err.message : 'Could not generate profile improvements.');
    } finally {
      setImproving(false);
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const suggestionCards: Array<{
    key: string;
    label: string;
    text: string;
    onApply?: () => void;
    applyLabel?: string;
  }> = suggestions
    ? [
        {
          key: 'headline',
          label: 'Professional Headline',
          text: suggestions.improvedHeadline,
          onApply: () => {
            setHeadline(suggestions.improvedHeadline.slice(0, 180));
            setNotice('Applied suggested headline above. Click Save Changes to persist.');
          },
          applyLabel: 'Apply to Headline',
        },
        {
          key: 'about',
          label: 'About Me Section',
          text: suggestions.improvedAboutMe,
          onApply: () => {
            setBio(suggestions.improvedAboutMe.slice(0, 1200));
            setNotice('Applied suggested About Me to your bio above. Click Save Changes to persist.');
          },
          applyLabel: 'Apply to Bio',
        },
        {
          key: 'summary',
          label: 'Professional Summary',
          text: suggestions.improvedProfessionalSummary,
        },
        {
          key: 'experience',
          label: 'Work Experience Descriptions',
          text: suggestions.improvedWorkExperience,
        },
        {
          key: 'skills',
          label: 'Skills & Achievements',
          text: suggestions.improvedSkillsAndAchievements,
        },
        {
          key: 'objectives',
          label: 'Career Objectives',
          text: suggestions.improvedCareerObjectives,
        },
      ]
    : [];

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Profile Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {user?.email} · Account Role: {isAdmin ? 'Administrator' : 'Candidate'}
        </p>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Phone (optional)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Professional headline
          </label>
          <input
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g., Clinical Pharmacist transitioning to Regulatory Affairs"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Target role
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Industry
            </label>
            <input
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Experience level
            </label>
            <input
              type="text"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              placeholder="e.g., Senior (6–9 years)"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            About Me / short bio
          </label>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => void handleResetPassword()}
            className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            Send password reset email
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>

      {/* AI Profile Improver */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
        <div>
          <div className="inline-flex items-center gap-2 text-blue-700 dark:text-blue-400">
            <Sparkles className="w-4 h-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">AI Profile Improver</span>
          </div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            Polish Your Recruiter-Facing Profile
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Uses your headline, About Me, target role, and any optional sections below to generate clear, recruiter-friendly wording without inventing employers or fake metrics.
          </p>
        </div>

        {improveError && (
          <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
            {improveError}
          </div>
        )}

        <form onSubmit={(e) => void handleImproveProfile(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Work experience descriptions (optional)
              </label>
              <textarea
                rows={4}
                value={workExperience}
                onChange={(e) => setWorkExperience(e.target.value)}
                placeholder="Paste bullet points or role descriptions you want tightened..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Skills & achievements (optional)
              </label>
              <textarea
                rows={4}
                value={skillsAndAchievements}
                onChange={(e) => setSkillsAndAchievements(e.target.value)}
                placeholder="List core skills, tools, certifications, or notable outcomes..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Career objectives (optional)
              </label>
              <textarea
                rows={3}
                value={careerObjectives}
                onChange={(e) => setCareerObjectives(e.target.value)}
                placeholder="Describe your next role goal or transition..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Current professional summary (optional)
              </label>
              <textarea
                rows={3}
                value={professionalSummary}
                onChange={(e) => setProfessionalSummary(e.target.value)}
                placeholder="Paste your LinkedIn or CV summary draft..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={improving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-lg disabled:opacity-50"
            >
              {improving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{improving ? 'Polishing Profile...' : 'Improve My Profile'}</span>
            </button>
          </div>
        </form>

        {suggestions && (
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suggestionCards.map((card) => (
                <div
                  key={card.key}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {card.label}
                    </h3>
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {card.text}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {card.onApply && (
                      <button
                        type="button"
                        onClick={card.onApply}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                      >
                        {card.applyLabel}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText(card.key, card.text)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-900"
                    >
                      {copiedKey === card.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === card.key ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {suggestions.tips.length > 0 && (
              <div className="pt-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recruiter Optimization Tips
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
                  {suggestions.tips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
