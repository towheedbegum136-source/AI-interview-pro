import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Download, Loader2, Play, RotateCcw } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import { downloadPerformanceReportPdf, downloadResultsSummaryPdf } from '../lib/pdfReport';
import { SCORE_DISCLAIMER, type InterviewType, type PerformanceReport } from '../types';
import type { InterviewRetakePreset } from './StartInterviewPage';

export function InterviewResultsPage({
  onNavigate,
  onRetakeInterview,
  standalone = false,
}: {
  onNavigate: (path: string) => void;
  onRetakeInterview?: (preset: InterviewRetakePreset) => void;
  standalone?: boolean;
}) {
  const { user, profile } = useAuth();
  const { publicSettings } = useSettings();
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloadMsg, setDownloadMsg] = useState('');

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) {
      setReports([]);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const snap = await getDocs(
          query(collection(db, 'reports'), where('userId', '==', uid), limit(50)),
        );
        if (!active) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setReports(list);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'reports');
        } catch {
          if (active) setError('Unable to load your interview results right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const averages = useMemo(() => {
    if (!reports.length) return null;
    const avg = (fn: (r: PerformanceReport) => number | undefined) => {
      const vals = reports.map(fn).filter((v): v is number => typeof v === 'number');
      if (!vals.length) return null;
      return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    };
    return {
      overall: avg((r) => r.overallScore),
      communication: avg((r) => r.communication),
      technical: avg((r) => r.technicalKnowledge),
      problemSolving: avg((r) => r.problemSolving),
      confidence: avg((r) => r.confidenceRating),
      answerQuality: avg((r) => r.answerQuality),
    };
  }, [reports]);

  const comparisonData = useMemo(() => {
    return [...reports]
      .reverse()
      .slice(-12)
      .map((r, idx) => ({
        session: `#${idx + 1}`,
        role: r.jobTitle,
        overall: r.overallScore ?? 0,
        communication: r.communication ?? 0,
        technical: r.technicalKnowledge ?? 0,
        problemSolving: r.problemSolving ?? 0,
      }));
  }, [reports]);

  const handleRetake = (r: PerformanceReport) => {
    if (onRetakeInterview) {
      onRetakeInterview({
        jobTitle: r.jobTitle,
        industry: r.industry,
        experienceLevel: r.experienceLevel,
        interviewType: (r.interviewType as InterviewType) || 'Complete Mock',
      });
    }
    onNavigate('/start-interview');
  };

  const showDownloadSuccess = (msg: string) => {
    setDownloadMsg(msg);
    window.setTimeout(() => setDownloadMsg(''), 3500);
  };

  const handleDownloadSummaryPdf = () => {
    setError('');
    try {
      downloadResultsSummaryPdf(
        reports,
        averages,
        profile?.displayName || user?.displayName || 'Candidate',
        publicSettings.appName || 'AI Interview Pro',
      );
      showDownloadSuccess('Interview results summary PDF downloaded successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary PDF.');
    }
  };

  const handleDownloadSinglePdf = (r: PerformanceReport) => {
    setError('');
    try {
      downloadPerformanceReportPdf(
        r,
        profile?.displayName || user?.displayName || 'Candidate',
        [],
        publicSettings.appName || 'AI Interview Pro',
      );
      showDownloadSuccess(`Downloaded PDF report for ${r.jobTitle}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate report PDF.');
    }
  };

  if (standalone && !user) {
    return (
      <PublicLayout currentPath="/results" onNavigate={onNavigate}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Interview Results</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Track your progress across every mock interview
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Sign in to view detailed scorecards out of 100, grammar and language notes, competency comparisons over time, suggested practice questions, and downloadable PDF reports.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              Sign in to View Results
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="px-5 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Create Free Account
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto pt-4">
            {SCORE_DISCLAIMER}
          </p>
        </div>
      </PublicLayout>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Interview Results & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review detailed reports, compare competency scores over time, and retake interviews to measure progress.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start">
          {reports.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadSummaryPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 rounded-lg shadow-[0_6px_20px_rgba(37,99,235,0.3)] hover:shadow-[0_10px_26px_rgba(109,40,217,0.38)] transition-all duration-300 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download Summary PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('/start-interview')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>New Interview</span>
          </button>
        </div>
      </div>

      {downloadMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{downloadMsg}</span>
        </div>
      )}

      {/* Transparent disclaimer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
        {SCORE_DISCLAIMER}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading your results...</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-medium text-slate-900 dark:text-slate-100">
            No completed interview reports yet
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Complete a mock interview in the AI Interview Room to generate your first scorecard, grammar review, and PDF report.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/start-interview')}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
          >
            <Play className="w-4 h-4" />
            <span>Start AI Interview</span>
          </button>
        </div>
      ) : (
        <>
          {/* Average Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Overall Avg', val: averages?.overall },
              { label: 'Communication', val: averages?.communication },
              { label: 'Technical', val: averages?.technical },
              { label: 'Problem Solving', val: averages?.problemSolving },
              { label: 'Answer Quality', val: averages?.answerQuality },
              { label: 'Confidence*', val: averages?.confidence },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {item.val !== null && item.val !== undefined ? `${item.val}` : '—'}
                  <span className="text-xs font-normal text-slate-400">/100</span>
                </p>
              </div>
            ))}
          </div>

          {/* Performance Over Time Comparison Chart */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Performance Over Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compare overall scores and core competencies across your last {comparisonData.length} sessions
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comparisonData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="overall" name="Overall" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="communication" name="Communication" stroke="#0f766e" strokeWidth={1.75} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="technical" name="Technical" stroke="#475569" strokeWidth={1.75} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="problemSolving" name="Problem Solving" stroke="#b45309" strokeWidth={1.75} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Report List Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Completed Reports ({reports.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4 text-right">Overall</th>
                    <th className="py-2.5 pr-4 text-right">Comm.</th>
                    <th className="py-2.5 pr-4 text-right">Tech.</th>
                    <th className="py-2.5 pr-4 text-right">Conf.*</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{r.jobTitle}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {r.industry} · {formatFirestoreTimestamp(r.createdAt)}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {r.interviewType || 'Mock'}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400">
                        {r.overallScore}/100
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {r.communication ?? '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {r.technicalKnowledge ?? '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {r.confidenceRating ?? '—'}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDownloadSinglePdf(r)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                            title="Download PDF report"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRetake(r)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retake</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/reports/${r.id}`)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            <span>View Report</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              * Confidence is an AI estimate based strictly on wording, assertiveness, and structure in your written answers or transcripts—not live vocal tone.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
