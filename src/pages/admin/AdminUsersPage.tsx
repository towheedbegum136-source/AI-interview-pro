import React, { useEffect, useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { recordAdminAction } from '../../lib/adminLogs';
import { db, formatFirestoreTimestamp, handleFirestoreError, OperationType, timestampToMillis } from '../../lib/firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, type UserProfile, type UserRole, type UserStatus } from '../../types';

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingDelete, setPendingDelete] = useState<UserProfile | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(200)));
      setUsers(
        snap.docs
          .map((d) => d.data() as UserProfile)
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt)),
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'users');
      } catch {
        setError('Unable to load user directory.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.industry || '').toLowerCase().includes(q) ||
        (u.targetRole || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const toggleStatus = async (target: UserProfile) => {
    setError('');
    setNotice('');
    if (target.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setError('Cannot suspend the primary administrator account.');
      return;
    }
    const nextStatus: UserStatus = target.status === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAction(
        nextStatus === 'suspended' ? 'SUSPEND_USER' : 'ACTIVATE_USER',
        'user',
        `Set account status for ${target.email} to ${nextStatus}.`,
        target.uid,
      );
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus } : u)));
      setNotice(`Updated status for ${target.displayName} to ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const toggleRole = async (target: UserProfile) => {
    setError('');
    setNotice('');
    if (target.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setError('Primary administrator role is protected.');
      return;
    }
    const nextRole: UserRole = target.role === 'admin' ? 'candidate' : 'admin';
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      if (nextRole === 'admin') {
        await setDoc(doc(db, 'admins', target.uid), {
          uid: target.uid,
          email: target.email,
          grantedBy: currentUser?.uid || 'admin',
          createdAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(doc(db, 'admins', target.uid));
      }
      await recordAdminAction(
        'CHANGE_USER_ROLE',
        'user',
        `Changed role for ${target.email} to ${nextRole}.`,
        target.uid,
      );
      setUsers((prev) => prev.map((u) => (u.uid === target.uid ? { ...u, role: nextRole } : u)));
      setNotice(`Updated role for ${target.displayName} to ${nextRole}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user role.');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setError('');
    setNotice('');
    try {
      await deleteDoc(doc(db, 'users', pendingDelete.uid));
      await recordAdminAction(
        'DELETE_USER_RECORD',
        'user',
        `Deleted user profile record for ${pendingDelete.email}.`,
        pendingDelete.uid,
      );
      setUsers((prev) => prev.filter((u) => u.uid !== pendingDelete.uid));
      setNotice(`Removed user profile for ${pendingDelete.displayName}.`);
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete user record.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          User Management
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Search, filter, activate, suspend, or manage roles across registered accounts.
        </p>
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

      {pendingDelete && (
        <div className="p-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-rose-900 dark:text-rose-200">
            Delete profile record for <strong>{pendingDelete.displayName}</strong> ({pendingDelete.email})?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete()}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-700 text-white hover:bg-rose-800"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role, industry..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">All roles</option>
              <option value="candidate">Candidates</option>
              <option value="admin">Administrators</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading users...</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No matching users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Target / Industry</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Joined</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isPrimaryAdmin = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                  return (
                    <tr key={u.uid} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{u.displayName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        {u.targetRole || '—'} {u.industry ? `· ${u.industry}` : ''}
                      </td>
                      <td className="py-3 pr-4 capitalize text-xs font-medium text-slate-700 dark:text-slate-300">
                        {u.role}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium">
                        {u.status === 'active' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                        ) : (
                          <span className="text-rose-700 dark:text-rose-400">Suspended</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-500">
                        {formatFirestoreTimestamp(u.createdAt)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {isPrimaryAdmin ? (
                          <span className="text-xs text-slate-400">Protected</span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void toggleRole(u)}
                              className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {u.role === 'admin' ? 'Set Candidate' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleStatus(u)}
                              className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(u)}
                              aria-label="Delete user"
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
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
    </div>
  );
}
