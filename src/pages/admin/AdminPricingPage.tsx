import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { useSettings } from '../../context/SettingsContext';
import { recordAdminAction } from '../../lib/adminLogs';
import { db, formatFirestoreTimestamp } from '../../lib/firebase';
import type {
  BillingCycle,
  PlanTier,
  PricingPlan,
  UserProfile,
  UserSubscription,
} from '../../types';

export function AdminPricingPage() {
  const { pricingSettings, refreshPricingSettings } = useSettings();

  const [currency, setCurrency] = useState(pricingSettings.currency);
  const [currencySymbol, setCurrencySymbol] = useState(pricingSettings.currencySymbol);
  const [enforceLimits, setEnforceLimits] = useState(pricingSettings.enforceLimits);
  const [plans, setPlans] = useState<PricingPlan[]>(pricingSettings.plans);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // User subscriptions management
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [subsByUid, setSubsByUid] = useState<Record<string, UserSubscription>>({});
  const [subsLoading, setSubsLoading] = useState(true);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  useEffect(() => {
    setCurrency(pricingSettings.currency);
    setCurrencySymbol(pricingSettings.currencySymbol);
    setEnforceLimits(pricingSettings.enforceLimits);
    setPlans(pricingSettings.plans);
  }, [pricingSettings]);

  useEffect(() => {
    let active = true;
    async function load() {
      setSubsLoading(true);
      try {
        const [uSnap, sSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), limit(100))),
          getDocs(query(collection(db, 'subscriptions'), limit(100))),
        ]);
        if (!active) return;
        setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
        const map: Record<string, UserSubscription> = {};
        for (const d of sSnap.docs) {
          map[d.id] = d.data() as UserSubscription;
        }
        setSubsByUid(map);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load subscriptions.');
      } finally {
        if (active) setSubsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const updatePlan = (index: number, patch: Partial<PricingPlan>) => {
    setPlans((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    setSaving(true);
    try {
      const sanitizedPlans = plans.map((p) => ({
        id: p.id,
        name: p.name.trim() || p.id.toUpperCase(),
        tagline: p.tagline.trim(),
        monthlyPrice: Math.max(0, Number(p.monthlyPrice) || 0),
        yearlyPrice: Math.max(0, Number(p.yearlyPrice) || 0),
        monthlyInterviewLimit: Math.max(0, Math.round(Number(p.monthlyInterviewLimit) || 0)),
        features: p.features.map((f) => f.trim()).filter(Boolean),
        highlighted: Boolean(p.highlighted),
      }));

      await setDoc(doc(db, 'settings', 'pricing'), {
        currency: (currency.trim() || 'USD').toUpperCase().slice(0, 6),
        currencySymbol: (currencySymbol.trim() || '$').slice(0, 4),
        enforceLimits: Boolean(enforceLimits),
        plans: sanitizedPlans,
        updatedAt: serverTimestamp(),
      });

      await recordAdminAction(
        'UPDATE_PRICING_SETTINGS',
        'settings',
        `Updated pricing (${currency.toUpperCase()}), limits enforcement=${enforceLimits}.`,
        'pricing',
      );
      await refreshPricingSettings();
      setNotice('Pricing plans and monthly limits saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save pricing settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignSubscription = async (
    u: UserProfile,
    planId: PlanTier,
    billingCycle: BillingCycle,
    status: UserSubscription['status'],
  ) => {
    setError('');
    setNotice('');
    setUpdatingUid(u.uid);
    try {
      await setDoc(doc(db, 'subscriptions', u.uid), {
        userId: u.uid,
        userEmail: u.email,
        planId,
        billingCycle,
        status,
        source: 'admin',
        updatedAt: serverTimestamp(),
      });
      await recordAdminAction(
        'ASSIGN_SUBSCRIPTION',
        'subscription',
        `Set ${u.email} subscription to ${planId} (${billingCycle}, ${status}).`,
        u.uid,
      );
      setSubsByUid((prev) => ({
        ...prev,
        [u.uid]: {
          userId: u.uid,
          userEmail: u.email,
          planId,
          billingCycle,
          status,
          source: 'admin',
          updatedAt: new Date(),
        },
      }));
      setNotice(`Updated subscription for ${u.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user subscription.');
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Pricing & Subscription Management
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Edit live Free, Pro, and Premium pricing, monthly interview limits, and admin-assigned subscriptions. Stripe Checkout reads prices directly from this saved configuration.
        </p>
      </div>

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSavePricing(e)} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid grid-cols-1 sm:grid-cols-3 gap-5 items-end">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Currency code
            </label>
            <input
              type="text"
              maxLength={6}
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Currency symbol
            </label>
            <input
              type="text"
              maxLength={4}
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enforceLimits}
              onChange={(e) => setEnforceLimits(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700"
            />
            <span>Enforce monthly interview limits</span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {plans.map((plan, idx) => (
            <div
              key={plan.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase text-slate-500">{plan.id}</span>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(plan.highlighted)}
                    onChange={(e) => updatePlan(idx, { highlighted: e.target.checked })}
                  />
                  <span>Highlight</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Plan name
                </label>
                <input
                  type="text"
                  value={plan.name}
                  onChange={(e) => updatePlan(idx, { name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={plan.tagline}
                  onChange={(e) => updatePlan(idx, { tagline: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Monthly ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={plan.monthlyPrice}
                    onChange={(e) => updatePlan(idx, { monthlyPrice: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Yearly ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={plan.yearlyPrice}
                    onChange={(e) => updatePlan(idx, { yearlyPrice: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Limit/mo
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={plan.monthlyInterviewLimit}
                    onChange={(e) => updatePlan(idx, { monthlyInterviewLimit: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">Set limit to 0 for unlimited (fair-use).</p>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Features (one per line)
                </label>
                <textarea
                  rows={5}
                  value={plan.features.join('\n')}
                  onChange={(e) => updatePlan(idx, { features: e.target.value.split('\n') })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Pricing Plans'}</span>
          </button>
        </div>
      </form>

      {/* Admin-Managed Subscriptions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            User Subscriptions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View or manually grant/update a candidate plan. Live Stripe subscriptions remain authoritative for card-paying accounts.
          </p>
        </div>

        {subsLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading user subscriptions...</p>
        ) : users.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No registered users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Source</th>
                  <th className="py-2.5 pr-4">Plan</th>
                  <th className="py-2.5 pr-4">Cycle</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Updated</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const sub = subsByUid[u.uid] || {
                    userId: u.uid,
                    planId: 'free' as PlanTier,
                    billingCycle: 'monthly' as BillingCycle,
                    status: 'active' as UserSubscription['status'],
                    source: 'default' as UserSubscription['source'],
                  };
                  const busy = updatingUid === u.uid;
                  return (
                    <tr key={u.uid} className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{u.displayName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs capitalize text-slate-600 dark:text-slate-400">
                        {sub.source}
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={busy}
                          value={sub.planId}
                          onChange={(e) =>
                            void handleAssignSubscription(
                              u,
                              e.target.value as PlanTier,
                              sub.billingCycle,
                              sub.status,
                            )
                          }
                          className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="free">Free</option>
                          <option value="pro">Pro</option>
                          <option value="premium">Premium</option>
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={busy}
                          value={sub.billingCycle}
                          onChange={(e) =>
                            void handleAssignSubscription(
                              u,
                              sub.planId,
                              e.target.value as BillingCycle,
                              sub.status,
                            )
                          }
                          className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={busy}
                          value={sub.status}
                          onChange={(e) =>
                            void handleAssignSubscription(
                              u,
                              sub.planId,
                              sub.billingCycle,
                              e.target.value as UserSubscription['status'],
                            )
                          }
                          className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="active">Active</option>
                          <option value="past_due">Past due</option>
                          <option value="canceled">Canceled</option>
                        </select>
                      </td>
                      <td className="py-3 text-right text-xs font-mono text-slate-500 whitespace-nowrap">
                        {sub.updatedAt ? formatFirestoreTimestamp(sub.updatedAt) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
