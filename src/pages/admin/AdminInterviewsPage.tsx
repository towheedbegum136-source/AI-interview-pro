import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { recordAdminAction } from '../../lib/adminLogs';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../../lib/firebase';
import type { InterviewSession, PerformanceReport, SupportTicket } from '../../types';

export function AdminInterviewsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'interviews' | 'tickets'>('interviews');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [iSnap, rSnap, tSnap] = await Promise.all([
          getDocs(query(collection(db, 'interviews'), limit(200))),
          getDocs(query(collection(db, 'reports'), limit(200))),
          getDocs(query(collection(db, 'supportTickets'), limit(100))),
        ]);
        if (!active) return;
        setInterviews(
          iSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewSession, 'id'>) }))
            .sort((a, b) => timestampToMillis(b.startedAt) - timestampToMillis(a.startedAt)),
        );
        setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) })));
        setTickets(
          tSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
            .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)),
        );
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'admin_interviews');
        } catch {
          if (active) setError('Unable to load interview sessions or support tickets.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const reportByInterview = useMemo(() => {
    const map = new Map<string, PerformanceReport>();
    for (const r of reports) map.set(r.interviewId, r);
    return map;
  }, [reports]);

  const filteredInterviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return interviews;
    return interviews.filter(
      (i) =>
        i.jobTitle.toLowerCase().includes(q) ||
        i.industry.toLowerCase().includes(q) ||
        i.interviewType.toLowerCase().includes(q),
    );
  }, [interviews, search]);

  const updateTicketStatus = async (ticket: SupportTicket, status: SupportTicket['status']) => {
    try {
      await updateDoc(doc(db, 'supportTickets', ticket.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAction(
        'UPDATE_TICKET_STATUS',
        'supportTicket',
        `Set ticket "${ticket.subject}" status to ${status}.`,
        ticket.id,
      );
      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status } : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket status.');
    }
  };

  const saveTicketNote = async (ticket: SupportTicket) => {
    const note = (noteDrafts[ticket.id] ?? ticket.adminNote ?? '').trim().slice(0, 1000);
    setSavingNoteId(ticket.id);
    try {
      await updateDoc(doc(db, 'supportTickets', ticket.id), {
        adminNote: note,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAction(
        'UPDATE_TICKET_NOTE',
        'supportTicket',
        `Updated admin note on ticket "${ticket.subject}".`,
        ticket.id,
      );
      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, adminNote: note } : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save response note.');
    } finally {
      setSavingNoteId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Interviews & Reported Issues
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Monitor platform interview usage, inspect performance reports, and resolve support tickets.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('interviews')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'interviews'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Sessions ({interviews.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('tickets')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'tickets'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Reported Issues ({tickets.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {tab === 'interviews' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by job role, industry, or type..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-slate-500">Loading interviews...</p>
          ) : filteredInterviews.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No interview sessions recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Industry</th>
                    <th className="py-2.5 pr-4">Format</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4 text-right">Score</th>
                    <th className="py-2.5 text-right">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInterviews.map((item) => {
                    const rep = reportByInterview.get(item.id);
                    return (
                      <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{item.jobTitle}</p>
                          <p className="text-xs text-slate-500">
                            {formatFirestoreTimestamp(item.startedAt)} · {item.language}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{item.industry}</td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {item.interviewType}
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium whitespace-nowrap">
                          {item.status === 'completed' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Completed</span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">In progress</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {typeof item.overallScore === 'number' ? `${item.overallScore}/100` : '—'}
                        </td>
                        <td className="py-3 text-right">
                          {rep ? (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/reports/${rep.id}`)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
          {tickets.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No reported problems or support requests yet.</p>
          ) : (
            <div className="space-y-4">
              {tickets.map((t) => (
                <div key={t.id} className="pb-5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.subject}</p>
                      <p className="text-xs text-slate-500">
                        {t.name ? `${t.name} · ` : ''}
                        {t.userEmail} · {t.category} · {formatFirestoreTimestamp(t.createdAt)}
                      </p>
                    </div>
                    <select
                      value={t.status}
                      onChange={(e) => void updateTicketStatus(t, e.target.value as SupportTicket['status'])}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.message}</p>
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={noteDrafts[t.id] ?? t.adminNote ?? ''}
                      onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="Write a reply or internal resolution note visible to the user..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={savingNoteId === t.id}
                      onClick={() => void saveTicketNote(t)}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingNoteId === t.id ? 'Saving...' : 'Save Note'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
