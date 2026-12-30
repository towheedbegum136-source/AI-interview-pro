import React, { useEffect, useState } from 'react';
import { Compass, Loader2, Trash2 } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postJson } from '../lib/api';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import type { CareerPlan, CvDocument, PerformanceReport } from '../types';

export function CareerImprovementPage() {
  const { user, profile } = useAuth();
  const { aiSettings } = useSettings();

  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [industry, setIndustry] = useState(profile?.industry || '');
  const [currentLevel, setCurrentLevel] = useState(profile?.experienceLevel || 'Mid-Level');
  const [goals, setGoals] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const [plans, setPlans] = useState<CareerPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<CareerPlan | null>(null);
  const [recentReports, setRecentReports] = useState<PerformanceReport[]>([]);
  const [latestCv, setLatestCv] = useState<CvDocument | null>(null);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    Promise.all([
      getDocs(query(collection(db, 'careerPlans'), where('userId', '==', uid), limit(10))),
      getDocs(query(collection(db, 'reports'), where('userId', '==', uid), limit(5))),
      getDocs(query(collection(db, 'cvDocuments'), where('userId', '==', uid), limit(3))),
    ])
      .then(([pSnap, rSnap, cSnap]) => {
        const pList = pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CareerPlan, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setPlans(pList);
        if (pList.length > 0) setSelectedPlan(pList[0]);
        setRecentReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) })));
        const cvs = cSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CvDocument, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        if (cvs.length > 0) setLatestCv(cvs[0]);
      })
      .catch(() => {
        // Non-fatal
      });
  }, [user?.uid]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) return;
    if (!user.emailVerified) {
      setError('Please verify your email address before generating and saving a career roadmap.');
      return;
    }
    if (targetRole.trim().length < 2 || industry.trim().length < 2) {
      setError('Please enter both a target role and industry.');
      return;
    }

    const avgScore =
      recentReports.length > 0
        ? Math.round(recentReports.reduce((s, r) => s + r.overallScore, 0) / recentReports.length)
        : undefined;
    const weaknesses = recentReports.flatMap((r) => r.weaknesses || []).slice(0, 10);
    const skills = latestCv?.skills?.slice(0, 30) || [];

    setGenerating(true);
    try {
      const plan = await postJson<Omit<CareerPlan, 'id' | 'userId' | 'targetRole' | 'industry' | 'currentLevel' | 'createdAt'>>(
        '/api/career/plan',
        {
          targetRole: targetRole.trim(),
          industry: industry.trim(),
          currentLevel,
          weaknesses,
          skills,
          averageScore: avgScore,
          goals: goals.trim() || undefined,
          modelName: aiSettings.modelName,
        },
      );

      const ref = await addDoc(collection(db, 'careerPlans'), {
        userId: user.uid,
        targetRole: targetRole.trim().slice(0, 140),
        industry: industry.trim().slice(0, 100),
        currentLevel: currentLevel.slice(0, 60),
        skillGaps: plan.skillGaps || [],
        recommendedRoles: plan.recommendedRoles || [],
        learningRoadmap: plan.learningRoadmap || [],
        portfolioProjects: plan.portfolioProjects || [],
        weeklyPlan: plan.weeklyPlan || [],
        practiceRecommendations: plan.practiceRecommendations || [],
        careerSuggestions: (plan.careerSuggestions || '').slice(0, 2500),
        createdAt: serverTimestamp(),
      });

      const saved: CareerPlan = {
        id: ref.id,
        userId: user.uid,
        targetRole: targetRole.trim(),
        industry: industry.trim(),
        currentLevel,
        ...plan,
        createdAt: new Date().toISOString(),
      };
      setPlans((prev) => [saved, ...prev]);
      setSelectedPlan(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate career roadmap.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'careerPlans', id));
      setPlans((prev) => prev.filter((p) => p.id !== id));
      if (selectedPlan?.id === id) setSelectedPlan(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `careerPlans/${id}`);
    }
  };

  const section = (title: string, items?: string[]) => (
    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      {items && items.length > 0 ? (
        <ul className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-sm text-slate-500">None listed.</p>
      )}
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Career Improvement & Roadmaps
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Build personalized skill-gap analyses, learning roadmaps, portfolio project ideas, and weekly interview preparation plans grounded in your real history.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={(e) => void handleGenerate(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Generate Career Plan
            </h2>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Target role
              </label>
              <input
                type="text"
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., Data Engineering Lead"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Industry
              </label>
              <input
                type="text"
                required
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g., Enterprise SaaS, Healthcare"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Current experience level
              </label>
              <input
                type="text"
                value={currentLevel}
                onChange={(e) => setCurrentLevel(e.target.value)}
                placeholder="e.g., Mid-Level (3–5 years)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Goals & timeline (optional)
              </label>
              <textarea
                rows={3}
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="e.g., Prepare for senior interviews in 8 weeks..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
              <span>{generating ? 'Building Roadmap...' : 'Generate Roadmap'}</span>
            </button>
          </form>

          {plans.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Saved Roadmaps
              </h2>
              {plans.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedPlan(p)}
                  className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer ${
                    selectedPlan?.id === p.id
                      ? 'border-blue-700 bg-blue-50/60 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.targetRole}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.industry} · {formatFirestoreTimestamp(p.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(p.id);
                    }}
                    aria-label="Delete roadmap"
                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          {!selectedPlan ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No career roadmap selected
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Generate a plan on the left to see skill gaps, learning milestones, portfolio projects, and weekly study schedules.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedPlan.industry} · {selectedPlan.currentLevel || '—'} · {formatFirestoreTimestamp(selectedPlan.createdAt)}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {selectedPlan.targetRole}
                </h2>
              </div>

              {selectedPlan.careerSuggestions && (
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedPlan.careerSuggestions}
                </p>
              )}

              {section('Skill-Gap Analysis', selectedPlan.skillGaps)}
              {section('Recommended Job Roles', selectedPlan.recommendedRoles)}
              {section('Learning Roadmap', selectedPlan.learningRoadmap)}
              {section('Portfolio Project Ideas', selectedPlan.portfolioProjects)}
              {section('Weekly Preparation Plan', selectedPlan.weeklyPlan)}
              {section('Interview Practice Recommendations', selectedPlan.practiceRecommendations)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
