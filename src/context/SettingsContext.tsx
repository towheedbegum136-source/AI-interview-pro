import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_PRICING_SETTINGS,
  DEFAULT_PUBLIC_SETTINGS,
  DEFAULT_SITE_CONTENT,
  type AiSettings,
  type PricingSettings,
  type PublicSettings,
  type SiteContentSettings,
} from '../types';

interface SettingsContextValue {
  publicSettings: PublicSettings;
  aiSettings: AiSettings;
  pricingSettings: PricingSettings;
  siteContent: SiteContentSettings;
  loading: boolean;
  refreshPublicSettings: () => Promise<void>;
  refreshAiSettings: () => Promise<void>;
  refreshPricingSettings: () => Promise<void>;
  refreshSiteContent: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({
  children,
  isSignedIn,
}: {
  children: React.ReactNode;
  isSignedIn: boolean;
}) {
  const [publicSettings, setPublicSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS);
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [pricingSettings, setPricingSettings] = useState<PricingSettings>(DEFAULT_PRICING_SETTINGS);
  const [siteContent, setSiteContent] = useState<SiteContentSettings>(DEFAULT_SITE_CONTENT);
  const [loading, setLoading] = useState(true);

  const refreshPublicSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'public'));
      if (snap.exists()) {
        const data = snap.data() as Partial<PublicSettings>;
        setPublicSettings({
          ...DEFAULT_PUBLIC_SETTINGS,
          ...data,
          whatsappNumber:
            typeof data.whatsappNumber === 'string' && data.whatsappNumber.trim()
              ? data.whatsappNumber.trim()
              : DEFAULT_PUBLIC_SETTINGS.whatsappNumber,
          supportedLanguages:
            Array.isArray(data.supportedLanguages) && data.supportedLanguages.length > 0
              ? data.supportedLanguages
              : DEFAULT_PUBLIC_SETTINGS.supportedLanguages,
        });
      }
    } catch {
      // Defaults remain active
    }
  }, []);

  const refreshPricingSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'pricing'));
      if (snap.exists()) {
        const data = snap.data() as Partial<PricingSettings>;
        setPricingSettings({
          ...DEFAULT_PRICING_SETTINGS,
          ...data,
          plans:
            Array.isArray(data.plans) && data.plans.length > 0
              ? data.plans
              : DEFAULT_PRICING_SETTINGS.plans,
        });
      }
    } catch {
      // Defaults remain active
    }
  }, []);

  const refreshSiteContent = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'content'));
      if (snap.exists()) {
        const data = snap.data() as Partial<SiteContentSettings>;
        setSiteContent({
          ...DEFAULT_SITE_CONTENT,
          ...data,
          contactEmail:
            typeof data.contactEmail === 'string' && data.contactEmail.trim()
              ? data.contactEmail.trim()
              : DEFAULT_SITE_CONTENT.contactEmail,
          socialLinks: {
            ...DEFAULT_SITE_CONTENT.socialLinks,
            ...(data.socialLinks || {}),
            instagram:
              typeof data.socialLinks?.instagram === 'string' && data.socialLinks.instagram.trim()
                ? data.socialLinks.instagram.trim()
                : DEFAULT_SITE_CONTENT.socialLinks.instagram,
            facebook:
              typeof data.socialLinks?.facebook === 'string' && data.socialLinks.facebook.trim()
                ? data.socialLinks.facebook.trim()
                : DEFAULT_SITE_CONTENT.socialLinks.facebook,
            linkedin:
              typeof data.socialLinks?.linkedin === 'string' && data.socialLinks.linkedin.trim()
                ? data.socialLinks.linkedin.trim()
                : DEFAULT_SITE_CONTENT.socialLinks.linkedin,
          },
          faqs: Array.isArray(data.faqs) ? data.faqs : DEFAULT_SITE_CONTENT.faqs,
          testimonials: Array.isArray(data.testimonials) ? data.testimonials : [],
          aboutWhyChoose: Array.isArray(data.aboutWhyChoose) && data.aboutWhyChoose.length > 0
            ? data.aboutWhyChoose
            : DEFAULT_SITE_CONTENT.aboutWhyChoose,
        });
      }
    } catch {
      // Defaults remain active
    }
  }, []);

  const refreshAiSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'ai'));
      if (snap.exists()) {
        const data = snap.data() as Partial<AiSettings>;
        setAiSettings({
          ...DEFAULT_AI_SETTINGS,
          ...data,
        });
      }
    } catch {
      // Defaults remain active
    }
  }, []);

  useEffect(() => {
    Promise.all([refreshPublicSettings(), refreshPricingSettings(), refreshSiteContent()]).finally(() => {
      setLoading(false);
    });
  }, [refreshPublicSettings, refreshPricingSettings, refreshSiteContent]);

  useEffect(() => {
    if (isSignedIn) {
      void refreshAiSettings();
    }
  }, [isSignedIn, refreshAiSettings]);

  return (
    <SettingsContext.Provider
      value={{
        publicSettings,
        aiSettings,
        pricingSettings,
        siteContent,
        loading,
        refreshPublicSettings,
        refreshAiSettings,
        refreshPricingSettings,
        refreshSiteContent,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
