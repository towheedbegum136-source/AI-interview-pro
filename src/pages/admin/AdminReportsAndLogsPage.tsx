import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { downloadCsv, recordAdminAction } from '../../lib/adminLogs';
import { db, formatFirestoreTimestamp, timestampToMillis } from '../../lib/firebase';
import type { AdminLog, InterviewSession, PerformanceReport, UserProfile } from '../../types';

export function AdminReportsPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [reports, setReports] = useState<PerformanceReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getDocs(query(collection(db, 'users'), limit(500))),
      getDocs(query(collection(db, 'interviews'), limit(500))),
      getDocs(query(collection(db, 'reports'), limit(500))),
    ])
      .then(([uSnap, iSnap, rSnap]) => {
        setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
        setInterviews(iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InterviewSession, 'id'>) })));
        setReports(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PerformanceReport, 'id'>) })));
      })
      .finally(() => setLoading(false));
  }, []);

  const exportUsers = async () => {
    downloadCsv(
      'ai-interview-pro-users.csv',
      ['UID', 'Name', 'Email', 'Role', 'Status', 'Industry', 'Target Role', 'Joined'],
      users.map((u) => [
        u.uid,
        u.displayName,
        u.email,
        u.role,
        u.status,
        u.industry || '',
        u.targetRole || '',
        formatFirestoreTimestamp(u.createdAt),
      ]),
    );
    await recordAdminAction('EXPORT_USERS_CSV', 'report', `Exported ${users.length} user records to CSV.`);
  };

  const exportInterviews = async () => {
    downloadCsv(
      'ai-interview-pro-interviews.csv',
      ['ID', 'Role', 'Industry', 'Type', 'Level', 'Language', 'Status', 'Score', 'Started'],
      interviews.map((i) => [
        i.id,
        i.jobTitle,
        i.industry,
        i.interviewType,
        i.experienceLevel,
        i.language,
        i.status,
        i.overallScore ?? '',
        formatFirestoreTimestamp(i.startedAt),
      ]),
    );
    await recordAdminAction(
      'EXPORT_INTERVIEWS_CSV',
      'report',
      `Exported ${interviews.length} interview sessions to CSV.`,
    );
  };

  const exportPerformance = async () => {
    downloadCsv(
      'ai-interview-pro-performance.csv',
      ['Report ID', 'Role', 'Industry', 'Overall', 'Technical', 'Communication', 'Problem Solving', 'Role Fit', 'Date'],
      reports.map((r) => [
        r.id,
        r.jobTitle,
        r.industry,
        r.overallScore,
        r.technicalKnowledge ?? '',
        r.communication ?? '',
        r.problemSolving ?? '',
        r.roleSuitability ?? '',
        formatFirestoreTimestamp(r.createdAt),
      ]),
    );
    await recordAdminAction(
      'EXPORT_PERFORMANCE_CSV',
      'report',
      `Exported ${reports.length} performance reports to CSV.`,
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Administrative Reports & Exports
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Every export is recorded in the immutable administrator activity log.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            title: 'User Registration Report',
            count: `${users.length} accounts`,
            desc: 'Account directory with roles, statuses, industries, and registration dates.',
            onExport: exportUsers,
          },
          {
            title: 'Interview Statistics Report',
            count: `${interviews.length} sessions`,
            desc: 'All mock interview sessions segmented by role, industry, format, and language.',
            onExport: exportInterviews,
          },
          {
            title: 'Performance Analytics Report',
            count: `${reports.length} reports`,
            desc: 'Aggregated competency scores across technical, communication, and role suitability.',
            onExport: exportPerformance,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
          >
            <div>
              <p className="text-xs font-mono tabular-nums text-blue-700 dark:text-blue-400">
                {loading ? '—' : card.count}
              </p>
              <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                {card.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{card.desc}</p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void card.onExport()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminLogsPage() {
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDocs(query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(150)))
      .then((snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLog, 'id'>) }))
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setLogs(list);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Administrator Activity Logs
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Append-only audit trail recording configuration changes, user management, and exports.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading audit logs...</p>
        ) : logs.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No administrator activity logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Administrator</th>
                  <th className="py-2.5 pr-4">Details</th>
                  <th className="py-2.5 text-right">Date</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                    <td className="py-3 pr-4 font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {log.adminEmail}
                    </td>
                    <td className="py-3 pr-4 text-sm text-slate-700 dark:text-slate-300">
                      {log.details}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                      {formatFirestoreTimestamp(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
