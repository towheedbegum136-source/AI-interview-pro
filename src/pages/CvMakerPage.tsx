import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postJson } from '../lib/api';
import { buildCvPlainText, downloadCvPdf } from '../lib/cvPdf';
import { db, timestampToMillis } from '../lib/firebase';
import type {
  CvCertificationItem,
  CvDraft,
  CvEducationItem,
  CvExperienceItem,
  CvLanguageItem,
  CvProjectItem,
  CvTemplate,
} from '../types';

type EditorTab = 'personal' | 'experience' | 'education' | 'skills' | 'extras';

const TEMPLATE_OPTIONS: Array<{ id: CvTemplate; label: string; desc: string }> = [
  { id: 'classic', label: 'Classic ATS', desc: 'Serif, centered header, max ATS compatibility' },
  { id: 'modern', label: 'Modern Executive', desc: 'Bold slate-blue header with sharp hierarchy' },
  { id: 'minimal', label: 'Minimal Clean', desc: 'Airy sans-serif with subtle accent bar' },
];

const LANGUAGE_LEVELS = ['Native', 'Fluent', 'Professional', 'Conversational', 'Basic'];

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function splitBullets(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*\u2022]\s*/, '').trim())
    .filter(Boolean);
}

function createEmptyDraft(
  userId: string,
  defaults?: { displayName?: string; email?: string; headline?: string; phone?: string; bio?: string },
): CvDraft {
  return {
    userId,
    title: 'My CV',
    template: 'modern',
    fullName: defaults?.displayName || '',
    headline: defaults?.headline || '',
    email: defaults?.email || '',
    phone: defaults?.phone || '',
    location: '',
    linkedin: '',
    website: '',
    summary: defaults?.bio || '',
    experience: [
      {
        id: uid('exp'),
        role: '',
        company: '',
        location: '',
        startDate: '',
        endDate: '',
        current: false,
        bullets: '',
      },
    ],
    education: [
      {
        id: uid('edu'),
        degree: '',
        institution: '',
        location: '',
        year: '',
        details: '',
      },
    ],
    skills: [],
    projects: [],
    certifications: [],
    languages: [],
  };
}

function CvPreviewSheet({ draft }: { draft: CvDraft }) {
  const isClassic = draft.template === 'classic';
  const isModern = draft.template === 'modern';

  const contacts = [draft.email, draft.phone, draft.location, draft.linkedin, draft.website]
    .map((v) => v.trim())
    .filter(Boolean);

  const validExp = draft.experience.filter((e) => e.role.trim() || e.company.trim() || e.bullets.trim());
  const validEdu = draft.education.filter((e) => e.degree.trim() || e.institution.trim());
  const validProjects = draft.projects.filter((p) => p.name.trim() || p.description.trim());
  const validCerts = draft.certifications.filter((c) => c.name.trim());
  const validLangs = draft.languages.filter((l) => l.name.trim());

  const sectionHeading = (title: string) => {
    if (isModern) {
      return (
        <div className="mb-2.5 mt-4 first:mt-0">
          <h3 className="text-[11px] font-bold tracking-[0.12em] uppercase text-blue-700">
            {title}
          </h3>
          <div className="mt-1 flex items-center">
            <span className="h-[2px] w-10 bg-blue-700" />
            <span className="h-[1px] flex-1 bg-slate-200" />
          </div>
        </div>
      );
    }
    if (isClassic) {
      return (
        <h3 className="mt-4 mb-2 first:mt-0 pb-0.5 border-b border-slate-500 text-[11px] font-bold tracking-[0.1em] uppercase text-slate-900">
          {title}
        </h3>
      );
    }
    return (
      <h3 className="mt-4 mb-2 first:mt-0 pb-1 border-b border-slate-200 text-[10.5px] font-semibold tracking-[0.14em] uppercase text-slate-900">
        {title}
      </h3>
    );
  };

  return (
    <div
      className={`bg-white text-slate-900 shadow-sm border border-slate-200 rounded-lg overflow-hidden min-h-[760px] ${
        isClassic ? 'font-serif' : 'font-sans'
      }`}
    >
      {/* Header */}
      {isModern ? (
        <div className="bg-slate-900 text-white px-8 py-7 border-b-4 border-blue-700">
          <h2 className="text-2xl font-bold tracking-tight">
            {draft.fullName.trim() || 'Your Full Name'}
          </h2>
          {draft.headline.trim() && (
            <p className="mt-1 text-sm text-blue-200 font-medium">{draft.headline.trim()}</p>
          )}
          {contacts.length > 0 && (
            <p className="mt-3 text-[11px] text-slate-300 leading-relaxed">
              {contacts.join('  •  ')}
            </p>
          )}
        </div>
      ) : isClassic ? (
        <div className="px-8 pt-8 pb-4 text-center border-b-2 border-slate-900 mx-8 mb-1">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {draft.fullName.trim() || 'Your Full Name'}
          </h2>
          {draft.headline.trim() && (
            <p className="mt-1 text-sm italic text-slate-700">{draft.headline.trim()}</p>
          )}
          {contacts.length > 0 && (
            <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">
              {contacts.join('  |  ')}
            </p>
          )}
        </div>
      ) : (
        <div className="px-8 pt-8 pb-4">
          <div className="border-l-[3px] border-slate-900 pl-4">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              {draft.fullName.trim() || 'Your Full Name'}
            </h2>
            {draft.headline.trim() && (
              <p className="mt-0.5 text-sm text-slate-600">{draft.headline.trim()}</p>
            )}
          </div>
          {contacts.length > 0 && (
            <p className="mt-3 pt-3 border-t border-slate-200 text-[11px] text-slate-500 leading-relaxed">
              {contacts.join('  ·  ')}
            </p>
          )}
        </div>
      )}

      {/* Body */}
      <div className="px-8 py-5 text-[12px] leading-relaxed text-slate-700">
        {draft.summary.trim() && (
          <section>
            {sectionHeading('Professional Summary')}
            <p className="whitespace-pre-line">{draft.summary.trim()}</p>
          </section>
        )}

        {validExp.length > 0 && (
          <section>
            {sectionHeading('Experience')}
            <div className="space-y-3.5">
              {validExp.map((exp) => {
                const dateRange = [exp.startDate.trim(), exp.current ? 'Present' : exp.endDate.trim()]
                  .filter(Boolean)
                  .join(' – ');
                const bullets = splitBullets(exp.bullets);
                return (
                  <div key={exp.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-bold text-slate-900 text-[12.5px]">
                        {exp.role.trim() || 'Job Title'}
                      </span>
                      {dateRange && (
                        <span className="text-[11px] text-slate-500 shrink-0">{dateRange}</span>
                      )}
                    </div>
                    {(exp.company.trim() || exp.location.trim()) && (
                      <p className={`text-[11.5px] text-slate-600 ${isClassic ? 'italic' : ''}`}>
                        {[exp.company.trim(), exp.location.trim()].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {bullets.length > 0 && (
                      <ul className="mt-1.5 list-disc pl-4 space-y-1 text-[11.5px] text-slate-700">
                        {bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {validEdu.length > 0 && (
          <section>
            {sectionHeading('Education')}
            <div className="space-y-2.5">
              {validEdu.map((edu) => (
                <div key={edu.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-slate-900 text-[12px]">
                      {edu.degree.trim() || 'Degree'}
                    </span>
                    {edu.year.trim() && (
                      <span className="text-[11px] text-slate-500 shrink-0">{edu.year.trim()}</span>
                    )}
                  </div>
                  {(edu.institution.trim() || edu.location.trim()) && (
                    <p className="text-[11.5px] text-slate-600">
                      {[edu.institution.trim(), edu.location.trim()].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {edu.details.trim() && (
                    <p className="mt-0.5 text-[11px] text-slate-600">{edu.details.trim()}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {draft.skills.length > 0 && (
          <section>
            {sectionHeading('Skills')}
            {isModern ? (
              <div className="flex flex-wrap gap-1.5">
                {draft.skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-medium"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-800">{draft.skills.join('  •  ')}</p>
            )}
          </section>
        )}

        {validProjects.length > 0 && (
          <section>
            {sectionHeading('Projects')}
            <div className="space-y-2">
              {validProjects.map((proj) => (
                <div key={proj.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-slate-900 text-[12px]">
                      {proj.name.trim() || 'Project'}
                    </span>
                    {proj.link.trim() && (
                      <span className="text-[10.5px] text-blue-700 break-all">{proj.link.trim()}</span>
                    )}
                  </div>
                  {proj.description.trim() && (
                    <p className="text-[11.5px] text-slate-700 whitespace-pre-line">{proj.description.trim()}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {validCerts.length > 0 && (
          <section>
            {sectionHeading('Certifications')}
            <ul className="space-y-1 text-[11.5px]">
              {validCerts.map((cert) => (
                <li key={cert.id} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span>
                    <span className="font-semibold text-slate-900">{cert.name.trim()}</span>
                    {cert.issuer.trim() ? ` — ${cert.issuer.trim()}` : ''}
                  </span>
                  {cert.year.trim() && (
                    <span className="text-[11px] text-slate-500">{cert.year.trim()}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {validLangs.length > 0 && (
          <section>
            {sectionHeading('Languages')}
            <p className="text-[11.5px] text-slate-800">
              {validLangs
                .map((l) => (l.level.trim() ? `${l.name.trim()} (${l.level.trim()})` : l.name.trim()))
                .join('  •  ')}
            </p>
          </section>
        )}

        {!draft.summary.trim() &&
          validExp.length === 0 &&
          validEdu.length === 0 &&
          draft.skills.length === 0 &&
          validProjects.length === 0 &&
          validCerts.length === 0 &&
          validLangs.length === 0 && (
            <div className="py-16 text-center text-slate-400">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium text-slate-500">Your live CV preview appears here</p>
              <p className="mt-1 text-xs">
                Fill out your details on the left or click AI assist buttons to polish your writing.
              </p>
            </div>
          )}
      </div>
    </div>
  );
}

const inputCls =
  'w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600';
const labelCls = 'block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1';

export function CvMakerPage() {
  const { user, profile } = useAuth();
  const { aiSettings } = useSettings();

  const [savedDrafts, setSavedDrafts] = useState<CvDraft[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(true);
  const [draft, setDraft] = useState<CvDraft>(() =>
    createEmptyDraft(user?.uid || '', {
      displayName: profile?.displayName || user?.displayName || '',
      email: user?.email || '',
      headline: profile?.headline || profile?.targetRole || '',
      phone: profile?.phone || '',
      bio: profile?.bio || '',
    }),
  );

  const [activeTab, setActiveTab] = useState<EditorTab>('personal');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [skillInput, setSkillInput] = useState('');
  const [suggestedSkills, setSuggestedSkills] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aiBusy, setAiBusy] = useState<string | null>(null);

  const loadDrafts = useCallback(async () => {
    if (!user) return;
    setLoadingDrafts(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'cvDrafts'), where('userId', '==', user.uid), limit(25)),
      );
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CvDraft, 'id'>) }))
        .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
      setSavedDrafts(list);
    } catch {
      // Non-fatal if user has no drafts yet or offline
    } finally {
      setLoadingDrafts(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  // Keep userId in sync once auth settles for unsaved drafts
  useEffect(() => {
    if (user?.uid && !draft.id && !draft.userId) {
      setDraft((prev) => ({
        ...prev,
        userId: user.uid,
        fullName: prev.fullName || profile?.displayName || user.displayName || '',
        email: prev.email || user.email || '',
        headline: prev.headline || profile?.headline || profile?.targetRole || '',
        phone: prev.phone || profile?.phone || '',
        summary: prev.summary || profile?.bio || '',
      }));
    }
  }, [user, profile, draft.id, draft.userId]);

  const clearFeedback = () => {
    setError('');
    setSaveNotice('');
  };

  const updateField = <K extends keyof CvDraft>(key: K, value: CvDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaveNotice('');
  };

  const allExperienceText = useMemo(
    () =>
      draft.experience
        .filter((e) => e.role.trim() || e.company.trim() || e.bullets.trim())
        .map((e) => `${e.role} at ${e.company}: ${e.bullets}`)
        .join('\n'),
    [draft.experience],
  );

  const allEducationText = useMemo(
    () =>
      draft.education
        .filter((e) => e.degree.trim() || e.institution.trim())
        .map((e) => `${e.degree} — ${e.institution} (${e.year})`)
        .join('\n'),
    [draft.education],
  );

  // Save draft to Firestore
  const handleSave = async () => {
    if (!user) return;
    clearFeedback();
    if (!user.emailVerified) {
      setError('Verify your email address first to save drafts to your account. You can still download PDFs anytime.');
      return;
    }
    const cleanTitle = draft.title.trim() || (draft.fullName.trim() ? `${draft.fullName.trim()} CV` : 'Untitled CV');
    setSaving(true);
    try {
      const payload = {
        userId: user.uid,
        title: cleanTitle.slice(0, 160),
        template: draft.template,
        fullName: draft.fullName.trim().slice(0, 140),
        headline: draft.headline.trim().slice(0, 180),
        email: draft.email.trim().slice(0, 254),
        phone: draft.phone.trim().slice(0, 60),
        location: draft.location.trim().slice(0, 140),
        linkedin: draft.linkedin.trim().slice(0, 300),
        website: draft.website.trim().slice(0, 300),
        summary: draft.summary.trim().slice(0, 3000),
        experience: draft.experience.slice(0, 25),
        education: draft.education.slice(0, 15),
        skills: draft.skills.slice(0, 80),
        projects: draft.projects.slice(0, 20),
        certifications: draft.certifications.slice(0, 20),
        languages: draft.languages.slice(0, 20),
        updatedAt: serverTimestamp(),
      };

      if (draft.id) {
        await updateDoc(doc(db, 'cvDrafts', draft.id), payload);
        setDraft((prev) => ({ ...prev, title: cleanTitle }));
        setSaveNotice('Saved changes to your CV.');
      } else {
        const ref = await addDoc(collection(db, 'cvDrafts'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setDraft((prev) => ({ ...prev, id: ref.id, title: cleanTitle }));
        setSaveNotice('CV saved to your account.');
      }
      await loadDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save CV draft.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!draft.id) return;
    clearFeedback();
    try {
      await deleteDoc(doc(db, 'cvDrafts', draft.id));
      setConfirmDelete(false);
      setDraft(
        createEmptyDraft(user?.uid || '', {
          displayName: profile?.displayName || user?.displayName || '',
          email: user?.email || '',
          headline: profile?.headline || profile?.targetRole || '',
          phone: profile?.phone || '',
          bio: profile?.bio || '',
        }),
      );
      setSaveNotice('Deleted saved CV draft.');
      await loadDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete CV draft.');
    }
  };

  const handleNewDraft = () => {
    clearFeedback();
    setConfirmDelete(false);
    setSuggestedSkills([]);
    setDraft(
      createEmptyDraft(user?.uid || '', {
        displayName: profile?.displayName || user?.displayName || '',
        email: user?.email || '',
        headline: profile?.headline || profile?.targetRole || '',
        phone: profile?.phone || '',
        bio: profile?.bio || '',
      }),
    );
  };

  const handleSelectDraft = (id: string) => {
    const found = savedDrafts.find((d) => d.id === id);
    if (!found) return;
    clearFeedback();
    setConfirmDelete(false);
    setSuggestedSkills([]);
    setDraft({
      ...createEmptyDraft(user?.uid || ''),
      ...found,
      experience: Array.isArray(found.experience) ? found.experience : [],
      education: Array.isArray(found.education) ? found.education : [],
      skills: Array.isArray(found.skills) ? found.skills : [],
      projects: Array.isArray(found.projects) ? found.projects : [],
      certifications: Array.isArray(found.certifications) ? found.certifications : [],
      languages: Array.isArray(found.languages) ? found.languages : [],
    });
  };

  // Exports
  const handleDownloadPdf = () => {
    clearFeedback();
    try {
      downloadCvPdf(draft);
      setSaveNotice('Your CV PDF was downloaded successfully.');
      window.setTimeout(() => setSaveNotice(''), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate PDF.');
    }
  };

  const handleDownloadTxt = () => {
    const text = buildCvPlainText(draft);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (draft.fullName || draft.title || 'cv').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
    a.href = url;
    a.download = `${slug || 'cv'}-resume.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildCvPlainText(draft));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access denied. Try downloading the TXT or PDF instead.');
    }
  };

  // AI Actions
  const handleAiSummary = async () => {
    clearFeedback();
    setAiBusy('summary');
    try {
      const res = await postJson<{ summary: string }>('/api/cv/make-assist', {
        action: 'summary',
        targetRole: draft.headline || profile?.targetRole || '',
        fullName: draft.fullName,
        summary: draft.summary,
        allExperience: allExperienceText.slice(0, 4000),
        education: allEducationText.slice(0, 1500),
        existingSkills: draft.skills,
        modelName: aiSettings.modelName,
      });
      if (res.summary) {
        updateField('summary', res.summary);
        setSaveNotice('Summary updated with AI. Review placeholders before exporting.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary right now.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiExperience = async (exp: CvExperienceItem) => {
    clearFeedback();
    setAiBusy(`exp-${exp.id}`);
    try {
      const res = await postJson<{ bullets: string[] }>('/api/cv/make-assist', {
        action: 'experience',
        targetRole: draft.headline || profile?.targetRole || '',
        experienceRole: exp.role,
        experienceCompany: exp.company,
        experienceBullets: exp.bullets,
        modelName: aiSettings.modelName,
      });
      if (res.bullets?.length) {
        updateField(
          'experience',
          draft.experience.map((item) =>
            item.id === exp.id ? { ...item, bullets: res.bullets.join('\n') } : item,
          ),
        );
        setSaveNotice('Experience bullets polished with AI. Double-check any [bracket] placeholders.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to improve experience bullets right now.');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAiSkills = async () => {
    clearFeedback();
    setAiBusy('skills');
    try {
      const res = await postJson<{ skills: string[] }>('/api/cv/make-assist', {
        action: 'skills',
        targetRole: draft.headline || profile?.targetRole || '',
        allExperience: allExperienceText.slice(0, 4000),
        existingSkills: draft.skills,
        modelName: aiSettings.modelName,
      });
      setSuggestedSkills(res.skills || []);
      if (!res.skills?.length) {
        setSaveNotice('No extra skill suggestions returned. Try adding more detail to your headline.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to suggest skills right now.');
    } finally {
      setAiBusy(null);
    }
  };

  // Skill helpers
  const addSkillsFromRaw = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s.length <= 60);
    if (!incoming.length) return;
    setDraft((prev) => {
      const seen = new Set(prev.skills.map((s) => s.toLowerCase()));
      const merged = [...prev.skills];
      for (const s of incoming) {
        if (!seen.has(s.toLowerCase()) && merged.length < 80) {
          seen.add(s.toLowerCase());
          merged.push(s);
        }
      }
      return { ...prev, skills: merged };
    });
    setSkillInput('');
    setSaveNotice('');
  };

  const removeSkill = (skill: string) => {
    updateField(
      'skills',
      draft.skills.filter((s) => s !== skill),
    );
  };

  // Experience helpers
  const updateExp = (id: string, patch: Partial<CvExperienceItem>) => {
    updateField(
      'experience',
      draft.experience.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    );
  };

  const moveExp = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.experience.length) return;
    const copy = [...draft.experience];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    updateField('experience', copy);
  };

  // Education helpers
  const updateEdu = (id: string, patch: Partial<CvEducationItem>) => {
    updateField(
      'education',
      draft.education.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    );
  };

  // Extras helpers
  const updateProj = (id: string, patch: Partial<CvProjectItem>) => {
    updateField(
      'projects',
      draft.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  };
  const updateCert = (id: string, patch: Partial<CvCertificationItem>) => {
    updateField(
      'certifications',
      draft.certifications.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );
  };
  const updateLang = (id: string, patch: Partial<CvLanguageItem>) => {
    updateField(
      'languages',
      draft.languages.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );
  };

  const TABS: Array<{ id: EditorTab; label: string }> = [
    { id: 'personal', label: 'Personal' },
    { id: 'experience', label: 'Experience' },
    { id: 'education', label: 'Education' },
    { id: 'skills', label: 'Skills' },
    { id: 'extras', label: 'Extras' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            CV Maker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Build an ATS-friendly resume with live preview, AI writing assistance, and instant PDF export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!loadingDrafts && savedDrafts.length > 0 && (
            <select
              aria-label="Load saved CV draft"
              value={draft.id || ''}
              onChange={(e) => {
                if (e.target.value) handleSelectDraft(e.target.value);
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 max-w-[180px]"
            >
              <option value="">Saved CVs ({savedDrafts.length})</option>
              {savedDrafts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title || s.fullName || 'Untitled CV'}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleNewDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>New</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{draft.id ? 'Save Changes' : 'Save CV'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>TXT</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white shadow-[0_6px_18px_rgba(37,99,235,0.3)] hover:shadow-[0_10px_24px_rgba(109,40,217,0.38)] transition-all duration-300 hover:-translate-y-0.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* Status messages */}
      {error && (
        <div className="p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {saveNotice && (
        <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-800 dark:text-emerald-200">
          {saveNotice}
        </div>
      )}

      {/* Template Picker & Mobile View Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 px-1">Template:</span>
          {TEMPLATE_OPTIONS.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              title={tpl.desc}
              onClick={() => updateField('template', tpl.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                draft.template === tpl.id
                  ? 'bg-slate-900 text-white dark:bg-blue-700 dark:text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {draft.id && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete draft</span>
            </button>
          )}
          {draft.id && confirmDelete && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-rose-700 dark:text-rose-300">Delete?</span>
              <button
                type="button"
                onClick={() => void handleDeleteDraft()}
                className="px-2.5 py-1 text-xs font-medium rounded bg-rose-600 text-white hover:bg-rose-700"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:underline"
              >
                Cancel
              </button>
            </div>
          )}

          <div className="xl:hidden flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              className={`px-3 py-1.5 text-xs font-medium ${
                mobilePane === 'edit'
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`px-3 py-1.5 text-xs font-medium ${
                mobilePane === 'preview'
                  ? 'bg-blue-700 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Preview
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Structured Editor */}
        <div
          className={`xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden ${
            mobilePane === 'preview' ? 'hidden xl:block' : 'block'
          }`}
        >
          {/* Section tabs */}
          <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 px-2 pt-2 gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'border-blue-700 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-5">
            {activeTab === 'personal' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className={labelCls}>CV Draft Name</label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => updateField('title', e.target.value)}
                      placeholder="e.g., Senior Frontend Engineer CV"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Full Name</label>
                    <input
                      type="text"
                      value={draft.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder="Jane Doe"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Target Job Title / Headline</label>
                    <input
                      type="text"
                      value={draft.headline}
                      onChange={(e) => updateField('headline', e.target.value)}
                      placeholder="Product Manager · B2B SaaS"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Email</label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="you@example.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Phone</label>
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+1 555 000 0000"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Location</label>
                    <input
                      type="text"
                      value={draft.location}
                      onChange={(e) => updateField('location', e.target.value)}
                      placeholder="London, UK"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>LinkedIn URL</label>
                    <input
                      type="text"
                      value={draft.linkedin}
                      onChange={(e) => updateField('linkedin', e.target.value)}
                      placeholder="linkedin.com/in/yourname"
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Portfolio / Website</label>
                    <input
                      type="text"
                      value={draft.website}
                      onChange={(e) => updateField('website', e.target.value)}
                      placeholder="yourportfolio.com"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Professional Summary
                    </label>
                    <button
                      type="button"
                      disabled={aiBusy !== null}
                      onClick={() => void handleAiSummary()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 disabled:opacity-50"
                    >
                      {aiBusy === 'summary' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Polish with AI</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={draft.summary}
                    onChange={(e) => updateField('summary', e.target.value)}
                    placeholder="Write 2–4 sentences highlighting your experience, core strengths, and the value you bring."
                    className={inputCls}
                  />
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    AI uses only the details you enter and marks optional numbers with [brackets] instead of inventing facts.
                  </p>
                </div>
              </>
            )}

            {activeTab === 'experience' && (
              <div className="space-y-4">
                {draft.experience.map((exp, idx) => (
                  <div
                    key={exp.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Role {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveExp(idx, -1)}
                          aria-label="Move role up"
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.experience.length - 1}
                          onClick={() => moveExp(idx, 1)}
                          aria-label="Move role down"
                          className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'experience',
                              draft.experience.filter((e) => e.id !== exp.id),
                            )
                          }
                          aria-label="Remove role"
                          className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Job Title</label>
                        <input
                          type="text"
                          value={exp.role}
                          onChange={(e) => updateExp(exp.id, { role: e.target.value })}
                          placeholder="Software Engineer"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Company</label>
                        <input
                          type="text"
                          value={exp.company}
                          onChange={(e) => updateExp(exp.id, { company: e.target.value })}
                          placeholder="Company Name"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Location</label>
                        <input
                          type="text"
                          value={exp.location}
                          onChange={(e) => updateExp(exp.id, { location: e.target.value })}
                          placeholder="City / Remote"
                          className={inputCls}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Start</label>
                          <input
                            type="text"
                            value={exp.startDate}
                            onChange={(e) => updateExp(exp.id, { startDate: e.target.value })}
                            placeholder="Jan 2022"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>End</label>
                          <input
                            type="text"
                            disabled={exp.current}
                            value={exp.current ? 'Present' : exp.endDate}
                            onChange={(e) => updateExp(exp.id, { endDate: e.target.value })}
                            placeholder="Dec 2024"
                            className={`${inputCls} disabled:opacity-50`}
                          />
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exp.current}
                        onChange={(e) => updateExp(exp.id, { current: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span>I currently work here</span>
                    </label>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Key Achievements & Duties (one per line)
                        </label>
                        <button
                          type="button"
                          disabled={aiBusy !== null}
                          onClick={() => void handleAiExperience(exp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 disabled:opacity-50"
                        >
                          {aiBusy === `exp-${exp.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>Improve with AI</span>
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={exp.bullets}
                        onChange={(e) => updateExp(exp.id, { bullets: e.target.value })}
                        placeholder={'Built responsive customer dashboards\nCollaborated with design and QA teams on releases'}
                        className={inputCls}
                      />
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    updateField('experience', [
                      ...draft.experience,
                      {
                        id: uid('exp'),
                        role: '',
                        company: '',
                        location: '',
                        startDate: '',
                        endDate: '',
                        current: false,
                        bullets: '',
                      },
                    ])
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Experience</span>
                </button>
              </div>
            )}

            {activeTab === 'education' && (
              <div className="space-y-4">
                {draft.education.map((edu, idx) => (
                  <div
                    key={edu.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Education {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'education',
                            draft.education.filter((e) => e.id !== edu.id),
                          )
                        }
                        aria-label="Remove education"
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Degree / Program</label>
                        <input
                          type="text"
                          value={edu.degree}
                          onChange={(e) => updateEdu(edu.id, { degree: e.target.value })}
                          placeholder="B.Sc. in Computer Science"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Institution</label>
                        <input
                          type="text"
                          value={edu.institution}
                          onChange={(e) => updateEdu(edu.id, { institution: e.target.value })}
                          placeholder="University Name"
                          className={inputCls}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelCls}>Location</label>
                          <input
                            type="text"
                            value={edu.location}
                            onChange={(e) => updateEdu(edu.id, { location: e.target.value })}
                            placeholder="City"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Year</label>
                          <input
                            type="text"
                            value={edu.year}
                            onChange={(e) => updateEdu(edu.id, { year: e.target.value })}
                            placeholder="2021"
                            className={inputCls}
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Honors / Relevant Coursework (optional)</label>
                        <input
                          type="text"
                          value={edu.details}
                          onChange={(e) => updateEdu(edu.id, { details: e.target.value })}
                          placeholder="First Class Honours, Distributed Systems"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    updateField('education', [
                      ...draft.education,
                      { id: uid('edu'), degree: '', institution: '', location: '', year: '', details: '' },
                    ])
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Education</span>
                </button>
              </div>
            )}

            {activeTab === 'skills' && (
              <div className="space-y-4">
                <div>
                  <label className={labelCls}>Add skills (comma-separated or one at a time)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addSkillsFromRaw(skillInput);
                        }
                      }}
                      placeholder="TypeScript, React, Stakeholder Management..."
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => addSkillsFromRaw(skillInput)}
                      className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {draft.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {draft.skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => removeSkill(skill)}
                          aria-label={`Remove ${skill}`}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No skills added yet. Add your core technical and professional skills above.
                  </p>
                )}

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        AI Skill Suggestions
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Based on your headline & experience. Only add skills you genuinely have.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={aiBusy !== null}
                      onClick={() => void handleAiSkills()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap disabled:opacity-50"
                    >
                      {aiBusy === 'skills' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Suggest skills</span>
                    </button>
                  </div>

                  {suggestedSkills.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {suggestedSkills.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            addSkillsFromRaw(s);
                            setSuggestedSkills((prev) => prev.filter((item) => item !== s));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/70"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{s}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'extras' && (
              <div className="space-y-6">
                {/* Projects */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Projects</h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('projects', [
                          ...draft.projects,
                          { id: uid('proj'), name: '', link: '', description: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add project
                    </button>
                  </div>
                  {draft.projects.map((proj) => (
                    <div
                      key={proj.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={proj.name}
                          onChange={(e) => updateProj(proj.id, { name: e.target.value })}
                          placeholder="Project name"
                          className={inputCls}
                        />
                        <input
                          type="text"
                          value={proj.link}
                          onChange={(e) => updateProj(proj.id, { link: e.target.value })}
                          placeholder="Link (optional)"
                          className={inputCls}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateField(
                              'projects',
                              draft.projects.filter((p) => p.id !== proj.id),
                            )
                          }
                          aria-label="Remove project"
                          className="p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={proj.description}
                        onChange={(e) => updateProj(proj.id, { description: e.target.value })}
                        placeholder="Short description of what you built and the outcome."
                        className={inputCls}
                      />
                    </div>
                  ))}
                </div>

                {/* Certifications */}
                <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Certifications</h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('certifications', [
                          ...draft.certifications,
                          { id: uid('cert'), name: '', issuer: '', year: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add certification
                    </button>
                  </div>
                  {draft.certifications.map((cert) => (
                    <div key={cert.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={cert.name}
                        onChange={(e) => updateCert(cert.id, { name: e.target.value })}
                        placeholder="Certificate name"
                        className={`${inputCls} col-span-5`}
                      />
                      <input
                        type="text"
                        value={cert.issuer}
                        onChange={(e) => updateCert(cert.id, { issuer: e.target.value })}
                        placeholder="Issuer"
                        className={`${inputCls} col-span-4`}
                      />
                      <input
                        type="text"
                        value={cert.year}
                        onChange={(e) => updateCert(cert.id, { year: e.target.value })}
                        placeholder="Year"
                        className={`${inputCls} col-span-2`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'certifications',
                            draft.certifications.filter((c) => c.id !== cert.id),
                          )
                        }
                        aria-label="Remove certification"
                        className="col-span-1 flex justify-center p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Languages */}
                <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Languages</h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateField('languages', [
                          ...draft.languages,
                          { id: uid('lang'), name: '', level: 'Professional' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add language
                    </button>
                  </div>
                  {draft.languages.map((lang) => (
                    <div key={lang.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={lang.name}
                        onChange={(e) => updateLang(lang.id, { name: e.target.value })}
                        placeholder="Language (e.g., English)"
                        className={`${inputCls} col-span-6`}
                      />
                      <select
                        value={lang.level}
                        onChange={(e) => updateLang(lang.id, { level: e.target.value })}
                        className={`${inputCls} col-span-5`}
                      >
                        {LANGUAGE_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'languages',
                            draft.languages.filter((l) => l.id !== lang.id),
                          )
                        }
                        aria-label="Remove language"
                        className="col-span-1 flex justify-center p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Paper Preview */}
        <div
          className={`xl:col-span-6 xl:sticky xl:top-20 ${
            mobilePane === 'edit' ? 'hidden xl:block' : 'block'
          }`}
        >
          <div className="mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
            <span>Live A4 Preview · {TEMPLATE_OPTIONS.find((t) => t.id === draft.template)?.label}</span>
            <span>Text-selectable PDF export</span>
          </div>
          <CvPreviewSheet draft={draft} />
        </div>
      </div>
    </div>
  );
}
