import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../lib/firebase';
import type { InterviewSession, PerformanceReport } from '../types';

export function InterviewHistoryPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const [iSnap, rSnap] = await Promise.all([
          getDocs(query(collection(db, 'interviews'), where('userId', '==', uid), limit(60))),
          getDocs(query(collection(db, 'reports'), where('userId', '==', uid), limit(60))),
        ]);
        if (!active) return;
        setInterviews(
          iSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewSession, 'id'>) }))
            .sort((a, b) => timestampToMillis(b.startedAt) - timestampToMillis(a.startedAt)),
        );
        setReports(
          rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) })),
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'interviews');
        } catch {
          if (active) setError('Unable to load interview history.');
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

  const reportByInterviewId = useMemo(() => {
    const map = new Map<string, PerformanceReport>();
    for (const r of reports) map.set(r.interviewId, r);
    return map;
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return interviews.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.jobTitle.toLowerCase().includes(q) ||
        item.industry.toLowerCase().includes(q) ||
        item.interviewType.toLowerCase().includes(q)
      );
    });
  }, [interviews, search, statusFilter]);

  const handleDelete = async (interviewId: string) => {
    try {
      await deleteDoc(doc(db, 'interviews', interviewId));
      const report = reportByInterviewId.get(interviewId);
      if (report) {
        await deleteDoc(doc(db, 'reports', report.id));
        setReports((prev) => prev.filter((r) => r.id !== report.id));
      }
      setInterviews((prev) => prev.filter((i) => i.id !== interviewId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `interviews/${interviewId}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Interview History
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Resume in-progress sessions or open finalized performance reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/start-interview')}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          New Interview
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by role, industry, or type..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
            {(['all', 'completed', 'in_progress'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {status === 'all' ? 'All' : status === 'completed' ? 'Completed' : 'In progress'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading history...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No matching interviews found
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Start an interview session to build your history and performance archive.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Role & Industry</th>
                  <th className="py-2.5 pr-4">Format</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4 text-right">Score</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const rep = reportByInterviewId.get(item.id);
                  return (
                    <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.jobTitle}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.industry} · {item.experienceLevel}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {item.interviewType}
                      </td>
                      <td className="py-3 pr-4 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums text-xs">
                        {formatFirestoreTimestamp(item.startedAt)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap text-xs font-medium">
                        {item.status === 'completed' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Completed</span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-400">In progress</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {typeof item.overallScore === 'number' ? `${item.overallScore}/100` : '—'}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {rep ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/reports/${rep.id}`)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>Report</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/interview/${item.id}`)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>Resume</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            aria-label="Delete interview"
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
