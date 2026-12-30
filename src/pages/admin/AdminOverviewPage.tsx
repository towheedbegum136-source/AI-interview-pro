import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../../lib/firebase';
import type { InterviewSession, PerformanceReport, SupportTicket, UserProfile, UserSubscription } from '../../types';

export function AdminOverviewPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subscriptions, setSubscriptions] = useState<UserSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [uSnap, iSnap, rSnap, tSnap, sSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(150))),
          getDocs(query(collection(db, 'interviews'), limit(200))),
          getDocs(query(collection(db, 'reports'), limit(200))),
          getDocs(query(collection(db, 'supportTickets'), limit(50))),
          getDocs(query(collection(db, 'subscriptions'), limit(150))),
        ]);
        if (!active) return;
        setUsers(
          uSnap.docs
            .map((d) => d.data() as UserProfile)
            .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)),
        );
        setInterviews(iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewSession, 'id'>) })));
        setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) })));
        setTickets(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })));
        setSubscriptions(sSnap.docs.map((d) => d.data() as UserSubscription));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'admin_overview');
        } catch {
          if (active) setError('Unable to load administrator analytics.');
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

  const activeUsers = useMemo(() => users.filter((u) => u.status === 'active').length, [users]);
  const completedInterviews = useMemo(() => interviews.filter((i) => i.status === 'completed').length, [interviews]);
  const avgScore = useMemo(() => {
    if (!reports.length) return null;
    return Math.round(reports.reduce((acc, r) => acc + (r.overallScore || 0), 0) / reports.length);
  }, [reports]);

  const openTickets = useMemo(() => tickets.filter((t) => t.status === 'open').length, [tickets]);
  const activePaidSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active' && s.planId !== 'free').length,
    [subscriptions],
  );

  const monthlyActivity = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const item of interviews) {
      const ms = timestampToMillis(item.startedAt);
      if (!ms) continue;
      const d = new Date(ms);
      const label = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      buckets.set(label, (buckets.get(label) || 0) + 1);
    }
    return Array.from(buckets.entries()).map(([month, sessions]) => ({ month, sessions }));
  }, [interviews]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Administrator Overview
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Live counts pulled directly from your Firestore database.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {[
          { label: 'Total Users', value: loading ? '—' : users.length, sub: `${activeUsers} active` },
          { label: 'Active Subscriptions', value: loading ? '—' : activePaidSubs, sub: 'Paid tiers' },
          { label: 'Total Interviews', value: loading ? '—' : interviews.length, sub: 'All sessions' },
          { label: 'Completed', value: loading ? '—' : completedInterviews, sub: 'With reports' },
          { label: 'Average Score', value: loading ? '—' : avgScore !== null ? `${avgScore}/100` : '—', sub: `${reports.length} reports` },
          { label: 'Open Tickets', value: loading ? '—' : openTickets, sub: `${tickets.length} total` },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Monthly Interview Activity
          </h2>
          {monthlyActivity.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Activity chart populates once candidates start interview sessions.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#1e293b',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="sessions" name="Interviews" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Registrations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/admin/users')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              Manage users
            </button>
          </div>
          {users.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">No users registered yet.</p>
          ) : (
            <div className="space-y-3">
              {users.slice(0, 6).map((u) => (
                <div
                  key={u.uid}
                  className="py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{u.displayName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">{u.role}</p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {formatFirestoreTimestamp(u.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
