import React, { useEffect, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useSubscription } from '../context/SubscriptionContext';
import { postJson } from '../lib/api';
import { db, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import type { CvDocument, DifficultyLevel, InterviewType } from '../types';

export interface InterviewRetakePreset {
  jobTitle?: string;
  industry?: string;
  experienceLevel?: string;
  interviewType?: InterviewType;
  difficulty?: DifficultyLevel;
}

const INTERVIEW_TYPES: InterviewType[] = [
  'HR',
  'Technical',
  'Behavioral',
  'Practical',
  'Managerial',
  'Expert',
  'Complete Mock',
];

const EXPERIENCE_LEVELS = [
  'Intern / Graduate',
  'Junior (1–2 years)',
  'Mid-Level (3–5 years)',
  'Senior (6–9 years)',
  'Lead / Staff (10+ years)',
  'Director / Executive',
];

const DIFFICULTIES: DifficultyLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Executive'];

const DURATIONS = [10, 15, 20, 30, 45, 60];

export function StartInterviewPage({
  onNavigate,
  preselectedCvId,
  retakePreset,
}: {
  onNavigate: (path: string) => void;
  preselectedCvId?: string;
  retakePreset?: InterviewRetakePreset | null;
}) {
  const { user, profile } = useAuth();
  const { publicSettings, aiSettings } = useSettings();
  const { activePlan, interviewsThisMonth, remainingInterviews, canStartInterview, refreshSubscription } =
    useSubscription();

  const [jobTitle, setJobTitle] = useState(retakePreset?.jobTitle || profile?.targetRole || '');
  const [industry, setIndustry] = useState(retakePreset?.industry || profile?.industry || '');
  const [experienceLevel, setExperienceLevel] = useState(
    retakePreset?.experienceLevel || profile?.experienceLevel || 'Mid-Level (3–5 years)',
  );
  const [interviewType, setInterviewType] = useState<InterviewType>(retakePreset?.interviewType || 'Complete Mock');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    retakePreset?.difficulty || publicSettings.defaultDifficulty || 'Intermediate',
  );
  const [language, setLanguage] = useState(publicSettings.supportedLanguages?.[0] || 'English');
  const [durationMinutes, setDurationMinutes] = useState(publicSettings.defaultDurationMinutes || 20);
  const [selectedCvId, setSelectedCvId] = useState(preselectedCvId || '');
  const [cvs, setCvs] = useState<CvDocument[]>([]);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    getDocs(query(collection(db, 'cvDocuments'), where('userId', '==', uid), limit(15)))
      .then((snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CvDocument, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setCvs(list);
      })
      .catch(() => {
        // Non-fatal
      });
  }, [user?.uid]);

  useEffect(() => {
    if (preselectedCvId) setSelectedCvId(preselectedCvId);
  }, [preselectedCvId]);

  useEffect(() => {
    if (!retakePreset) return;
    if (retakePreset.jobTitle) setJobTitle(retakePreset.jobTitle);
    if (retakePreset.industry) setIndustry(retakePreset.industry);
    if (retakePreset.experienceLevel) setExperienceLevel(retakePreset.experienceLevel);
    if (retakePreset.interviewType) setInterviewType(retakePreset.interviewType);
    if (retakePreset.difficulty) setDifficulty(retakePreset.difficulty);
  }, [retakePreset]);

  const targetQuestionCount = Math.max(
    3,
    Math.min(
      aiSettings.maxQuestionsPerInterview || 8,
      Math.round(durationMinutes / 3.5),
    ),
  );

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!user) {
      setError('Please sign in first.');
      return;
    }
    if (!user.emailVerified) {
      setError('Please verify your email address before starting and saving an interview session.');
      return;
    }
    if (!canStartInterview) {
      setError(`You have reached your monthly limit (${activePlan?.monthlyInterviewLimit} interviews) on the ${activePlan?.name || 'current plan'}. Upgrade on Pricing to continue.`);
      return;
    }
    if (jobTitle.trim().length < 2) {
      setError('Please enter your target job title.');
      return;
    }
    if (industry.trim().length < 2) {
      setError('Please enter your industry or profession.');
      return;
    }

    const chosenCv = cvs.find((c) => c.id === selectedCvId);
    const cvContextSummary = chosenCv
      ? [
          chosenCv.summary,
          chosenCv.skills?.length ? `Skills: ${chosenCv.skills.slice(0, 20).join(', ')}` : '',
          chosenCv.experience?.length ? `Experience: ${chosenCv.experience.slice(0, 5).join('; ')}` : '',
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 1900)
      : '';

    setStarting(true);
    try {
      const opening = await postJson<{ question: string; questionCategory: string }>(
        '/api/interview/start',
        {
          jobTitle: jobTitle.trim(),
          industry: industry.trim(),
          experienceLevel,
          interviewType,
          difficulty,
          language,
          durationMinutes,
          cvContextSummary: cvContextSummary || undefined,
          customInstructions: aiSettings.systemInstructions,
          interviewerName: publicSettings.interviewerName,
          modelName: aiSettings.modelName,
        },
      );

      const sessionPayload: Record<string, unknown> = {
        userId: user.uid,
        jobTitle: jobTitle.trim().slice(0, 120),
        industry: industry.trim().slice(0, 100),
        experienceLevel,
        interviewType,
        difficulty,
        language,
        durationMinutes,
        status: 'in_progress',
        questionCount: 1,
        targetQuestionCount,
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (chosenCv) {
        sessionPayload.cvId = chosenCv.id;
        sessionPayload.cvContextSummary = cvContextSummary;
      }

      const interviewRef = await addDoc(collection(db, 'interviews'), sessionPayload);

      await addDoc(collection(db, 'interviews', interviewRef.id, 'turns'), {
        turnNumber: 1,
        userId: user.uid,
        question: opening.question.slice(0, 2000),
        questionCategory: (opening.questionCategory || interviewType).slice(0, 80),
        inputMode: 'text',
        createdAt: serverTimestamp(),
      });

      void refreshSubscription();
      onNavigate(`/interview/${interviewRef.id}`);
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, 'interviews');
      }
      setError(err instanceof Error ? err.message : 'Could not start the interview session.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Start a New Interview
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure any profession, interview style, language, and difficulty level. Questions are asked one at a time with structured evaluation after each response.
        </p>
      </div>

      {/* Active plan quota bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{activePlan?.name || 'Free Plan'}</span>
          {' · '}
          <span className="font-mono tabular-nums">
            {remainingInterviews === null
              ? `${interviewsThisMonth} interviews this month (Unlimited fair-use)`
              : `${interviewsThisMonth}/${activePlan?.monthlyInterviewLimit} used this month (${remainingInterviews} left)`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/pricing')}
          className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Manage plan
        </button>
      </div>

      {!canStartInterview && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200">
          <span>
            You have reached your monthly limit of {activePlan?.monthlyInterviewLimit} interviews on {activePlan?.name}.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('/pricing')}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-amber-900 text-white dark:bg-amber-200 dark:text-amber-950 whitespace-nowrap"
          >
            View Plans
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleStart(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Job title / target role
            </label>
            <input
              type="text"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g., Senior Nurse, Product Manager, Backend Engineer"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Industry / field
            </label>
            <input
              type="text"
              required
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g., Healthcare, FinTech, Civil Engineering"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Interview format
          </label>
          <div className="flex flex-wrap gap-2">
            {INTERVIEW_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setInterviewType(type)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  interviewType === type
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Experience level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {EXPERIENCE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {DIFFICULTIES.map((diff) => (
                <option key={diff} value={diff}>
                  {diff}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {(publicSettings.supportedLanguages || ['English']).map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Duration
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {DURATIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins} minutes
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Attach analyzed CV (optional)
          </label>
          <select
            value={selectedCvId}
            onChange={(e) => setSelectedCvId(e.target.value)}
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="">Do not attach a CV</option>
            {cvs.map((cv) => (
              <option key={cv.id} value={cv.id}>
                {cv.fileName} ({cv.fileType}){cv.targetJobTitle ? ` · ${cv.targetJobTitle}` : ''}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Session plan: approximately {targetQuestionCount} adaptive questions with immediate turn-by-turn evaluation.
          </p>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={starting || !canStartInterview}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
          >
            {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>{starting ? 'Preparing Interview Room...' : 'Begin Interview'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
