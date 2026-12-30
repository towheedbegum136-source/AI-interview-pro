import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, Loader2, RotateCcw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import { downloadPerformanceReportPdf } from '../lib/pdfReport';
import { SCORE_DISCLAIMER, type InterviewTurn, type InterviewType, type PerformanceReport } from '../types';
import type { InterviewRetakePreset } from './StartInterviewPage';

export function PerformanceReportPage({
  reportId,
  onNavigate,
  onRetakeInterview,
}: {
  reportId: string;
  onNavigate: (path: string) => void;
  onRetakeInterview?: (preset: InterviewRetakePreset) => void;
}) {
  const { user, profile } = useAuth();
  const { publicSettings } = useSettings();
  const [report, setReport] = useState<PerformanceReport | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadSuccess, setDownloadSuccess] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const snap = await getDoc(doc(db, 'reports', reportId));
        if (!snap.exists()) {
          if (active) setError('Performance report not found.');
          return;
        }
        const data = { id: snap.id, ...(snap.data() as Omit<PerformanceReport, 'id'>) };
        if (active) setReport(data);

        try {
          const tSnap = await getDocs(
            query(
              collection(db, 'interviews', data.interviewId, 'turns'),
              orderBy('turnNumber', 'asc'),
              limit(40),
            ),
          );
          if (active) {
            setTurns(
              tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewTurn, 'id'>) })),
            );
          }
        } catch {
          // Turns optional if interview was removed
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, `reports/${reportId}`);
        } catch {
          if (active) setError('Unable to load performance report.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [reportId]);

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading performance report...</span>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <p className="text-sm text-rose-700 dark:text-rose-300">{error || 'Report not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/history')}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
        >
          Back to History
        </button>
      </div>
    );
  }

  const competencyData = [
    { name: 'Technical', score: report.technicalKnowledge ?? 0 },
    { name: 'Communication', score: report.communication ?? 0 },
    ...(typeof report.confidenceRating === 'number'
      ? [{ name: 'Confidence*', score: report.confidenceRating }]
      : []),
    { name: 'Problem Solving', score: report.problemSolving ?? 0 },
    { name: 'Answer Quality', score: report.answerQuality ?? 0 },
    { name: 'Role Fit', score: report.roleSuitability ?? 0 },
  ];

  const handleDownloadPdf = () => {
    try {
      downloadPerformanceReportPdf(
        report,
        profile?.displayName || user?.displayName || 'Candidate',
        turns.filter((t) => t.answer),
        publicSettings.appName || 'AI Interview Pro',
      );
      setDownloadSuccess('Performance report PDF downloaded successfully.');
      window.setTimeout(() => setDownloadSuccess(''), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/results')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Interview Results</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Performance Report: {report.jobTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {report.industry} · {report.interviewType || 'Mock'} · {report.experienceLevel || '—'} · {formatFirestoreTimestamp(report.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              if (onRetakeInterview) {
                onRetakeInterview({
                  jobTitle: report.jobTitle,
                  industry: report.industry,
                  experienceLevel: report.experienceLevel,
                  interviewType: (report.interviewType as InterviewType) || 'Complete Mock',
                });
              }
              onNavigate('/start-interview');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retake Interview</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 rounded-lg shadow-[0_6px_20px_rgba(37,99,235,0.32)] hover:shadow-[0_10px_26px_rgba(109,40,217,0.4)] transition-all duration-300 hover:-translate-y-0.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {downloadSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {/* Explicit AI score disclaimer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
        {report.scoreDisclaimer || SCORE_DISCLAIMER}
      </div>

      {/* Summary & Score */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overall Score</p>
          <p className="mt-2 text-5xl font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-400">
            {report.overallScore}
            <span className="text-xl text-slate-400 font-normal">/100</span>
          </p>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {report.summary}
          </p>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Competency Breakdown
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={competencyData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#1e293b',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" name="Score" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Qualitative Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Strengths</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
            {(report.strengths || []).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Weaknesses</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
            {(report.weaknesses || []).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Questions Requiring Improvement
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
            {(report.questionsToImprove || []).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Personalized Recommendations
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
            {(report.recommendations || []).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>
      </div>

      {/* Grammar & Language Feedback + Suggested Practice Questions */}
      {(report.grammarFeedback || report.languageNotes || (report.suggestedPracticeQuestions && report.suggestedPracticeQuestions.length > 0)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(report.grammarFeedback || report.languageNotes) && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Grammar & Language Feedback
              </h2>
              {report.grammarFeedback && (
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {report.grammarFeedback}
                </p>
              )}
              {report.languageNotes && (
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Language notes:</span>{' '}
                  {report.languageNotes}
                </p>
              )}
            </section>
          )}

          {report.suggestedPracticeQuestions && report.suggestedPracticeQuestions.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Suggested Practice Questions
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400 list-disc pl-5">
                {report.suggestedPracticeQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Turn-by-Turn Transcript */}
      {turns.filter((t) => t.answer).length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Complete Transcript & Model Answers
          </h2>
          <div className="space-y-6">
            {turns
              .filter((t) => t.answer)
              .map((t) => (
                <div key={t.id} className="pb-5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Question {t.turnNumber} · {t.questionCategory || 'Question'}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {t.scoreOverall ?? '—'}/10
                    </span>
                  </div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{t.question}</p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">Your answer:</span> {t.answer}
                  </p>
                  {t.feedback && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">Feedback:</span> {t.feedback}
                    </p>
                  )}
                  {t.exampleAnswer && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-800 dark:text-slate-200">Example improved answer:</span>{' '}
                      {t.exampleAnswer}
                    </p>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
