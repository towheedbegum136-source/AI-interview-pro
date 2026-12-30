import React, { useState } from 'react';
import { Loader2, Save, Upload } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { recordAdminAction } from '../../lib/adminLogs';
import { postFormData } from '../../lib/api';
import { db } from '../../lib/firebase';
import { buildWhatsappUrl, sanitizeWhatsappNumber } from '../../lib/whatsapp';
import type { AiSettings, DifficultyLevel } from '../../types';

export function AdminSettingsPage() {
  const { user } = useAuth();
  const { publicSettings, aiSettings, refreshPublicSettings, refreshAiSettings } = useSettings();

  // Branding & Avatar
  const [appName, setAppName] = useState(publicSettings.appName);
  const [tagline, setTagline] = useState(publicSettings.tagline || '');
  const [interviewerName, setInterviewerName] = useState(publicSettings.interviewerName);
  const [interviewerTitle, setInterviewerTitle] = useState(publicSettings.interviewerTitle || '');
  const [interviewerAvatarUrl, setInterviewerAvatarUrl] = useState(publicSettings.interviewerAvatarUrl || '');
  const [interviewerVoiceStyle, setInterviewerVoiceStyle] = useState(publicSettings.interviewerVoiceStyle || '');
  const [interviewerAppearance, setInterviewerAppearance] = useState<'studio' | 'minimal' | 'classic'>(
    publicSettings.interviewerAppearance || 'studio',
  );
  const [supportedLanguagesText, setSupportedLanguagesText] = useState(
    (publicSettings.supportedLanguages || []).join(', '),
  );
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState(publicSettings.defaultDurationMinutes || 20);
  const [defaultDifficulty, setDefaultDifficulty] = useState<DifficultyLevel>(
    publicSettings.defaultDifficulty || 'Intermediate',
  );

  // WhatsApp & App Download
  const [whatsappNumber, setWhatsappNumber] = useState(publicSettings.whatsappNumber || '');
  const [whatsappDefaultMessage, setWhatsappDefaultMessage] = useState(publicSettings.whatsappDefaultMessage);
  const [appDownloadUrl, setAppDownloadUrl] = useState(publicSettings.appDownloadUrl || '');

  // AI config
  const [modelName, setModelName] = useState<AiSettings['modelName']>(aiSettings.modelName);
  const [systemInstructions, setSystemInstructions] = useState(aiSettings.systemInstructions);
  const [maxQuestionsPerInterview, setMaxQuestionsPerInterview] = useState(aiSettings.maxQuestionsPerInterview || 8);
  const [evaluationCriteriaText, setEvaluationCriteriaText] = useState(
    (aiSettings.evaluationCriteria || []).join(', '),
  );

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const cleanedWhatsapp = sanitizeWhatsappNumber(whatsappNumber);
  const whatsappPreviewUrl = buildWhatsappUrl(cleanedWhatsapp, whatsappDefaultMessage);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setNotice('');
    if (file.size > 3 * 1024 * 1024) {
      setError('Avatar image must be 3 MB or smaller.');
      return;
    }
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const res = await postFormData<{ url: string }>('/api/admin/upload-avatar', formData);
      setInterviewerAvatarUrl(res.url);
      await recordAdminAction('UPLOAD_AVATAR', 'settings', 'Uploaded new interviewer reference photograph.');
      setNotice('Avatar image uploaded. Click Save Settings below to publish it across the application.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (!user) return;

    const supportedLanguages = supportedLanguagesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);

    const evaluationCriteria = evaluationCriteriaText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'public'), {
        appName: appName.trim().slice(0, 80) || 'AI Interview Pro',
        tagline: tagline.trim().slice(0, 180),
        interviewerName: interviewerName.trim().slice(0, 80) || 'Clara Vance',
        interviewerTitle: interviewerTitle.trim().slice(0, 120),
        interviewerAvatarUrl: interviewerAvatarUrl.trim().slice(0, 600),
        interviewerVoiceStyle: interviewerVoiceStyle.trim().slice(0, 80),
        interviewerAppearance,
        whatsappNumber: cleanedWhatsapp.slice(0, 20),
        whatsappDefaultMessage: whatsappDefaultMessage.trim().slice(0, 400),
        appDownloadUrl: /^https?:\/\//i.test(appDownloadUrl.trim())
          ? appDownloadUrl.trim().slice(0, 600)
          : '',
        supportedLanguages,
        defaultDurationMinutes: Math.max(5, Math.min(120, Number(defaultDurationMinutes) || 20)),
        defaultDifficulty,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'settings', 'ai'), {
        modelName,
        systemInstructions: systemInstructions.trim().slice(0, 4000),
        evaluationCriteria,
        maxQuestionsPerInterview: Math.max(2, Math.min(30, Number(maxQuestionsPerInterview) || 8)),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      await Promise.all([refreshPublicSettings(), refreshAiSettings()]);
      await recordAdminAction(
        'UPDATE_SETTINGS',
        'settings',
        `Updated branding, AI model (${modelName}), avatar (${interviewerName}), and WhatsApp settings.`,
      );
      setNotice('All platform settings saved and applied.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="max-w-4xl space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Platform, AI, Avatar & WhatsApp Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            API keys are stored securely on the server and never edited or exposed in browser settings.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50 whitespace-nowrap self-start"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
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

      {/* WhatsApp Settings */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          WhatsApp Support Integration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Official WhatsApp number (with country code, digits only)
            </label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g., 447700900123"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
            <p className="mt-1 text-xs text-slate-500">
              Non-digit characters (+, spaces, brackets) are automatically stripped.
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default pre-filled message
            </label>
            <input
              type="text"
              value={whatsappDefaultMessage}
              onChange={(e) => setWhatsappDefaultMessage(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
        {whatsappPreviewUrl && (
          <p className="text-xs text-slate-600 dark:text-slate-400 break-all">
            Active link preview:{' '}
            <a href={whatsappPreviewUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-700 dark:text-emerald-400 underline">
              {whatsappPreviewUrl}
            </a>
          </p>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            App Download URL (optional — Play Store, App Store, or direct APK link)
          </label>
          <input
            type="url"
            value={appDownloadUrl}
            onChange={(e) => setAppDownloadUrl(e.target.value)}
            placeholder="https://play.google.com/store/apps/details?id=..."
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <p className="mt-1 text-xs text-slate-500">
            Used by the daily App Download Popup &ldquo;Download Now&rdquo; button. If left blank, visitors get an instant browser app install option.
          </p>
        </div>
      </section>

      {/* Avatar Management */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          AI Interviewer Avatar Management
        </h2>
        <div className="flex flex-col sm:flex-row items-start gap-6">
          <div className="w-28 h-28 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
            <img
              src={interviewerAvatarUrl || '/src/assets/images/ai_interviewer_avatar_1798468588386.jpg'}
              alt={interviewerName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="flex-1 space-y-3 w-full">
            <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
              {uploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{uploadingAvatar ? 'Uploading...' : 'Upload Approved Reference Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
              />
            </label>
            <p className="text-xs text-slate-500">
              JPEG, PNG, or WebP (max 3 MB). Use only approved photographs with the person&apos;s permission.
            </p>
            <input
              type="text"
              value={interviewerAvatarUrl}
              onChange={(e) => setInterviewerAvatarUrl(e.target.value)}
              placeholder="Or paste an approved HTTPS image URL"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Display name</label>
            <input
              type="text"
              value={interviewerName}
              onChange={(e) => setInterviewerName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Role title</label>
            <input
              type="text"
              value={interviewerTitle}
              onChange={(e) => setInterviewerTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Appearance preset</label>
            <select
              value={interviewerAppearance}
              onChange={(e) => setInterviewerAppearance(e.target.value as typeof interviewerAppearance)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="studio">Studio</option>
              <option value="minimal">Minimal</option>
              <option value="classic">Classic</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Voice style note</label>
            <input
              type="text"
              value={interviewerVoiceStyle}
              onChange={(e) => setInterviewerVoiceStyle(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </section>

      {/* AI Configuration */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Gemini AI Configuration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Model
            </label>
            <select
              value={modelName}
              onChange={(e) => setModelName(e.target.value as AiSettings['modelName'])}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="gemini-helium">Gemini Helium (Recommended)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fast)</option>
              <option value="gemini-4-neon">Gemini 4 Neon (Deep reasoning)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Max questions per session
            </label>
            <input
              type="number"
              min={2}
              max={30}
              value={maxQuestionsPerInterview}
              onChange={(e) => setMaxQuestionsPerInterview(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default difficulty
            </label>
            <select
              value={defaultDifficulty}
              onChange={(e) => setDefaultDifficulty(e.target.value as DifficultyLevel)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
              <option value="Executive">Executive</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            AI interviewer instructions
          </label>
          <textarea
            rows={4}
            value={systemInstructions}
            onChange={(e) => setSystemInstructions(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Evaluation criteria (comma-separated)
            </label>
            <input
              type="text"
              value={evaluationCriteriaText}
              onChange={(e) => setEvaluationCriteriaText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Supported languages (comma-separated)
            </label>
            <input
              type="text"
              value={supportedLanguagesText}
              onChange={(e) => setSupportedLanguagesText(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </section>

      {/* Branding */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Application Branding & Defaults
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Application name
            </label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default duration (minutes)
            </label>
            <input
              type="number"
              min={5}
              max={120}
              value={defaultDurationMinutes}
              onChange={(e) => setDefaultDurationMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Hero tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
