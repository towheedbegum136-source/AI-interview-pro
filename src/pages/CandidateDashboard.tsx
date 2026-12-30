import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  FileText,
  Play,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSubscription } from '../context/SubscriptionContext';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import type { CareerPlan, CvDocument, InterviewSession, PerformanceReport } from '../types';
import { WhatsAppInlineLink } from '../components/WhatsAppButton';

export function CandidateDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, profile } = useAuth();
  const { activePlan, interviewsThisMonth, remainingInterviews } = useSubscription();
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [cvs, setCvs] = useState<CvDocument[]>([]);
  const [plans, setPlans] = useState<CareerPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    let active = true;

    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [iSnap, rSnap, cSnap, pSnap] = await Promise.all([
          getDocs(query(collection(db, 'interviews'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'reports'), where('userId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'cvDocuments'), where('userId', '==', uid), limit(10))),
          getDocs(query(collection(db, 'careerPlans'), where('userId', '==', uid), limit(5))),
        ]);

        if (!active) return;

        const iList = iSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewSession, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.startedAt) - timestampToMillis(a.startedAt));
        const rList = rSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        const cList = cSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CvDocument, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        const pList = pSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CareerPlan, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));

        setInterviews(iList);
        setReports(rList);
        setCvs(cList);
        setPlans(pList);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'dashboard');
        } catch {
          if (active) setLoadError('Unable to load your dashboard records right now.');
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

  const completedInterviews = useMemo(
    () => interviews.filter((i) => i.status === 'completed'),
    [interviews],
  );

  const avgScore = useMemo(() => {
    if (!reports.length) return null;
    const sum = reports.reduce((acc, r) => acc + (Number(r.overallScore) || 0), 0);
    return Math.round(sum / reports.length);
  }, [reports]);

  const completionRate = useMemo(() => {
    if (!interviews.length) return null;
    return Math.round((completedInterviews.length / interviews.length) * 100);
  }, [interviews.length, completedInterviews.length]);

  const chartData = useMemo(() => {
    return [...reports]
      .reverse()
      .slice(-10)
      .map((r, idx) => ({
        session: `#${idx + 1}`,
        role: r.jobTitle,
        score: r.overallScore,
        communication: r.communication ?? 0,
        technical: r.technicalKnowledge ?? 0,
      }));
  }, [reports]);

  const latestPlan = plans[0];
  const recommendedSkills = useMemo(() => {
    if (latestPlan?.skillGaps?.length) return latestPlan.skillGaps.slice(0, 5);
    const cvGaps = cvs[0]?.missingQualifications;
    if (cvGaps?.length) return cvGaps.slice(0, 5);
    const reportWeak = reports[0]?.weaknesses;
    if (reportWeak?.length) return reportWeak.slice(0, 5);
    return [];
  }, [latestPlan, cvs, reports]);

  const greetingName = (profile?.displayName || user?.displayName || 'Candidate').split(' ')[0];

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome back, {greetingName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {profile?.targetRole
              ? `Preparing for ${profile.targetRole}${profile.industry ? ` · ${profile.industry}` : ''}`
              : 'Track your real interview scores, resume readiness, and practice history.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/cv-analysis')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>Analyze CV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/start-interview')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            <span>Start New Interview</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          Plan: <strong className="text-slate-900 dark:text-slate-100">{activePlan?.name || 'Free Plan'}</strong>
          {' · '}
          <span className="font-mono tabular-nums">
            {remainingInterviews === null
              ? `${interviewsThisMonth} sessions this month (Unlimited fair-use)`
              : `${interviewsThisMonth}/${activePlan?.monthlyInterviewLimit} monthly sessions used`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => onNavigate('/pricing')}
          className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
        >
          Manage Subscription
        </button>
      </div>

      {loadError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {loadError}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Score</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : avgScore !== null ? `${avgScore}/100` : 'No scores'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Based on {reports.length} completed {reports.length === 1 ? 'report' : 'reports'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Interviews Completed</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : completedInterviews.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {interviews.length} total sessions started
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completion Rate</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : completionRate !== null ? `${completionRate}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sessions finished with a report
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">CVs Analyzed</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {loading ? '—' : cvs.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ready for grounded interview Q&A
          </p>
        </div>
      </div>

      {/* Main Grid: Trend Chart + Focus Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Score Improvement Progress
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Overall interview scores across your completed sessions
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-64 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-6 border border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No completed interviews yet
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                Complete your first mock interview to see real score trends across technical knowledge and communication.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/start-interview')}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                Start First Interview
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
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
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Overall Score"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#scoreFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recommended Focus Areas
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pulled from your latest CV analysis, report, or career plan
            </p>

            {recommendedSkills.length > 0 ? (
              <ul className="mt-4 space-y-2.5">
                {recommendedSkills.map((item, idx) => (
                  <li
                    key={idx}
                    className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-sm text-slate-700 dark:text-slate-300"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">
                Upload a CV or generate a career improvement plan to see targeted skill gaps and recommended job roles.
              </p>
            )}

            {latestPlan?.recommendedRoles && latestPlan.recommendedRoles.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Recommended Roles</p>
                <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {latestPlan.recommendedRoles.slice(0, 3).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/career')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Compass className="w-4 h-4" />
            <span>Open Career Roadmap</span>
          </button>
        </section>
      </div>

      {/* Previous Interviews & Recent Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Previous Interviews
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/history')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {interviews.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
              No interview sessions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {interviews.slice(0, 6).map((item) => (
                    <tr
                      key={item.id}
                      onClick={() =>
                        item.status === 'in_progress'
                          ? onNavigate(`/interview/${item.id}`)
                          : onNavigate('/history')
                      }
                      className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.jobTitle}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.industry} · {formatFirestoreTimestamp(item.startedAt)}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.interviewType}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap text-xs font-medium">
                        {item.status === 'completed' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Completed</span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">In progress</span>
                        )}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {typeof item.overallScore === 'number' ? `${item.overallScore}/100` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Performance Reports
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/results')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Compare all
              </button>
            </div>
            {reports.length === 0 ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                Performance reports appear here as soon as you complete an interview session.
              </p>
            ) : (
              <div className="space-y-3">
                {reports.slice(0, 4).map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => onNavigate(`/reports/${rep.id}`)}
                    className="w-full text-left py-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 flex items-center justify-between gap-4 hover:opacity-80 transition-opacity"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {rep.jobTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {rep.interviewType || 'Mock'} · {formatFirestoreTimestamp(rep.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-semibold text-blue-700 dark:text-blue-400">
                        {rep.overallScore}/100
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Need help with preparation?
            </span>
            <WhatsAppInlineLink
              label="Message Admin"
              topic="Interview Preparation Assistance"
              variant="outline"
              fallbackAction={() => onNavigate('/support')}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
