import React, { useEffect, useState } from 'react';
import { Check, ExternalLink, Loader2 } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useSubscription } from '../context/SubscriptionContext';
import { postJson } from '../lib/api';
import type { BillingCycle, PricingPlan } from '../types';

export function PricingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const { pricingSettings } = useSettings();
  const { subscription, stripeConfigured, refreshSubscription } = useSubscription();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Handle return from Stripe Checkout (?checkout=success&session_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('checkout');
    const sessionId = params.get('session_id');
    if (status === 'canceled') {
      setError('Checkout was canceled. Your current plan has not changed.');
      return;
    }
    if (status === 'success' && sessionId && user) {
      postJson<{ verified: boolean; planId: string; billingCycle: string }>(
        '/api/billing/verify-session',
        { sessionId },
      )
        .then((res) => {
          if (res.verified) {
            setNotice(`Payment confirmed! Your ${res.planId.toUpperCase()} (${res.billingCycle}) subscription is now active.`);
            void refreshSubscription();
          } else {
            setError('Your payment is still processing. Refresh this page in a moment.');
          }
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Unable to verify checkout session.');
        });
    }
  }, [user, refreshSubscription]);

  const handleSelectPlan = async (plan: PricingPlan) => {
    setError('');
    setNotice('');
    if (!user) {
      onNavigate('/register');
      return;
    }
    if (plan.id === 'free') {
      onNavigate('/start-interview');
      return;
    }
    if (!stripeConfigured) {
      setError(
        'Live Stripe Checkout is not active yet. Add STRIPE_SECRET_KEY in AI Studio Settings > Secrets to enable card payments.',
      );
      return;
    }

    setBusyPlan(plan.id);
    try {
      const res = await postJson<{ url: string }>('/api/billing/create-checkout-session', {
        planId: plan.id,
        billingCycle,
      });
      if (res.url) {
        window.location.assign(res.url);
      } else {
        throw new Error('Stripe did not return a checkout URL.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Stripe Checkout.');
    } finally {
      setBusyPlan(null);
    }
  };

  const handleManageBilling = async () => {
    setError('');
    setOpeningPortal(true);
    try {
      const res = await postJson<{ url: string }>('/api/billing/portal', {});
      if (res.url) {
        window.location.assign(res.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open Stripe billing portal.');
    } finally {
      setOpeningPortal(false);
    }
  };

  return (
    <PublicLayout currentPath="/pricing" onNavigate={onNavigate}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Simple, transparent pricing
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400">
            Choose the preparation tier that matches your interview schedule. All plan prices and monthly limits are editable by administrators.
          </p>

          <div className="pt-2 inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Monthly billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors ${
                billingCycle === 'yearly'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Yearly billing
            </button>
          </div>
        </div>

        {notice && (
          <div className="max-w-3xl mx-auto p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
            {notice}
          </div>
        )}
        {error && (
          <div className="max-w-3xl mx-auto p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {!stripeConfigured && (
          <div className="max-w-3xl mx-auto p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-sm text-amber-900 dark:text-amber-200">
            Live Stripe card checkout requires setting <code className="font-mono text-xs">STRIPE_SECRET_KEY</code> in AI Studio <strong>Settings &gt; Secrets</strong>. Free accounts and admin-assigned subscriptions work right away.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {pricingSettings.plans.map((plan) => {
            const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
            const monthlyEquivalent = billingCycle === 'yearly' ? Math.round((plan.yearlyPrice / 12) * 100) / 100 : plan.monthlyPrice;
            const savings =
              billingCycle === 'yearly' && plan.monthlyPrice > 0
                ? Math.max(0, Math.round((plan.monthlyPrice * 12 - plan.yearlyPrice)))
                : 0;
            const isCurrent = Boolean(user && subscription.planId === plan.id && subscription.status === 'active');

            return (
              <div
                key={plan.id}
                className={`rounded-xl p-7 flex flex-col justify-between gap-8 border ${
                  plan.highlighted
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-900 dark:border-blue-500/70'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <p
                    className={`text-xs font-medium ${
                      plan.highlighted ? 'text-blue-300' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {plan.monthlyInterviewLimit === 0
                      ? 'Unlimited fair-use interviews'
                      : `${plan.monthlyInterviewLimit} interviews / month`}
                    {isCurrent ? ' · Current plan' : ''}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold">{plan.name}</h2>
                  <p
                    className={`mt-1.5 text-sm ${
                      plan.highlighted ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-4xl font-bold font-mono tabular-nums">
                      {pricingSettings.currencySymbol}
                      {price}
                    </span>
                    <span
                      className={`text-sm ${
                        plan.highlighted ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      / {billingCycle === 'yearly' ? 'year' : 'month'}
                    </span>
                  </div>
                  {billingCycle === 'yearly' && price > 0 && (
                    <p
                      className={`mt-1 text-xs font-mono tabular-nums ${
                        plan.highlighted ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {pricingSettings.currencySymbol}
                      {monthlyEquivalent}/mo equivalent{savings > 0 ? ` · Save ${pricingSettings.currencySymbol}${savings}` : ''}
                    </p>
                  )}

                  <ul className="mt-6 space-y-3 text-sm">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            plan.highlighted ? 'text-blue-400' : 'text-blue-700 dark:text-blue-400'
                          }`}
                        />
                        <span className={plan.highlighted ? 'text-slate-100' : 'text-slate-700 dark:text-slate-300'}>
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  {isCurrent && subscription.source === 'stripe' ? (
                    <button
                      type="button"
                      disabled={openingPortal}
                      onClick={() => void handleManageBilling()}
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                        plan.highlighted
                          ? 'bg-white text-slate-900 hover:bg-slate-100'
                          : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {openingPortal ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
                      <span>Manage Subscription</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyPlan === plan.id}
                      onClick={() => void handleSelectPlan(plan)}
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 ${
                        plan.highlighted
                          ? 'bg-blue-600 hover:bg-blue-500 text-white'
                          : 'bg-blue-700 hover:bg-blue-800 text-white'
                      }`}
                    >
                      {busyPlan === plan.id && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {plan.id === 'free'
                          ? user
                            ? 'Continue with Free'
                            : 'Start Free'
                          : isCurrent
                            ? 'Active Plan'
                            : `Subscribe to ${plan.name}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Prices shown in {pricingSettings.currency.toUpperCase()}. Secure card checkout powered by Stripe.
          Cancel anytime through the billing portal.
        </p>
      </div>
    </PublicLayout>
  );
}
