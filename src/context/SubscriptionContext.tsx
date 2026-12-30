import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db, timestampToMillis } from '../lib/firebase';
import type { BillingCycle, PlanTier, PricingPlan, UserSubscription } from '../types';
import { useSettings } from './SettingsContext';

interface SubscriptionContextValue {
  subscription: UserSubscription;
  activePlan: PricingPlan;
  interviewsThisMonth: number;
  stripeConfigured: boolean;
  loading: boolean;
  canStartInterview: boolean;
  remainingInterviews: number | null; // null = unlimited
  refreshSubscription: () => Promise<void>;
}

const DEFAULT_SUB: UserSubscription = {
  userId: '',
  planId: 'free',
  billingCycle: 'monthly',
  status: 'active',
  source: 'default',
};

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({
  children,
  userId,
}: {
  children: React.ReactNode;
  userId: string | null;
}) {
  const { pricingSettings } = useSettings();
  const [subscription, setSubscription] = useState<UserSubscription>(DEFAULT_SUB);
  const [interviewsThisMonth, setInterviewsThisMonth] = useState(0);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [loading, setLoading] = useState(false);

  const refreshSubscription = useCallback(async () => {
    try {
      const cfg = await fetch('/api/billing/config').then((r) => r.json()).catch(() => ({ stripeConfigured: false }));
      setStripeConfigured(Boolean(cfg?.stripeConfigured));
    } catch {
      setStripeConfigured(false);
    }

    if (!userId) {
      setSubscription(DEFAULT_SUB);
      setInterviewsThisMonth(0);
      return;
    }

    setLoading(true);
    try {
      // Count interviews started in the current calendar month
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      const iSnap = await getDocs(
        query(collection(db, 'interviews'), where('userId', '==', userId), limit(100)),
      );
      const count = iSnap.docs.filter((d) => timestampToMillis(d.data()?.startedAt) >= monthStart).length;
      setInterviewsThisMonth(count);

      // Check Firestore admin-granted subscription first
      let resolved: UserSubscription = { ...DEFAULT_SUB, userId };
      try {
        const subSnap = await getDoc(doc(db, 'subscriptions', userId));
        if (subSnap.exists()) {
          const data = subSnap.data() as Partial<UserSubscription>;
          if (data.status === 'active' && (data.planId === 'pro' || data.planId === 'premium' || data.planId === 'free')) {
            resolved = {
              userId,
              planId: data.planId,
              billingCycle: data.billingCycle === 'yearly' ? 'yearly' : 'monthly',
              status: 'active',
              source: 'admin',
              currentPeriodEnd: data.currentPeriodEnd,
            };
          }
        }
      } catch {
        // Ignore if doc doesn't exist or unverified
      }

      // Check live Stripe subscription via verified server endpoint (authoritative for card payments)
      const currentUser = auth.currentUser;
      if (currentUser) {
        try {
          const token = await currentUser.getIdToken();
          const res = await fetch('/api/billing/status', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const live = (await res.json()) as {
              stripeConfigured?: boolean;
              planId?: PlanTier;
              billingCycle?: BillingCycle;
              status?: UserSubscription['status'];
              source?: UserSubscription['source'];
              stripeCustomerId?: string;
              stripeSubscriptionId?: string;
              currentPeriodEnd?: string;
            };
            setStripeConfigured(Boolean(live.stripeConfigured));
            if (live.source === 'stripe' && live.planId && live.status === 'active') {
              resolved = {
                userId,
                planId: live.planId,
                billingCycle: live.billingCycle || 'monthly',
                status: 'active',
                source: 'stripe',
                stripeCustomerId: live.stripeCustomerId,
                stripeSubscriptionId: live.stripeSubscriptionId,
                currentPeriodEnd: live.currentPeriodEnd,
              };
            }
          }
        } catch {
          // Non-fatal fallback
        }
      }

      setSubscription(resolved);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refreshSubscription();
  }, [refreshSubscription]);

  const activePlan =
    pricingSettings.plans.find((p) => p.id === subscription.planId) || pricingSettings.plans[0];

  const monthlyLimit = activePlan?.monthlyInterviewLimit ?? 0;
  const unlimited = !pricingSettings.enforceLimits || monthlyLimit === 0;
  const remainingInterviews = unlimited ? null : Math.max(0, monthlyLimit - interviewsThisMonth);
  const canStartInterview = unlimited || interviewsThisMonth < monthlyLimit;

  return (
    <SubscriptionContext.Provider
      value={{
        subscription,
        activePlan,
        interviewsThisMonth,
        stripeConfigured,
        loading,
        canStartInterview,
        remainingInterviews,
        refreshSubscription,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used inside SubscriptionProvider');
  return ctx;
}
