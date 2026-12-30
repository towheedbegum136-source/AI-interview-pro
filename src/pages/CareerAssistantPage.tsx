import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, MessageSquare, RotateCcw, Send } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { postJson } from '../lib/api';
import { db, timestampToMillis } from '../lib/firebase';
import type { CvDocument, PerformanceReport } from '../types';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'How should I structure a strong answer to "Tell me about yourself"?',
  'Review my weak areas from recent interviews and suggest a study plan.',
  'How can I make my CV more ATS-friendly without exaggerating?',
  'Give me 3 strong questions to ask the hiring manager at the end of an interview.',
];

export function CareerAssistantPage() {
  const { user, profile } = useAuth();
  const { aiSettings } = useSettings();

  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: "Hello! I'm your AI Career Assistant. Ask me about career development, interview prep, CV improvements, professional communication, job-specific skills, or your goals—I'll remember our conversation throughout this session.",
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  // Pull light grounded user context once per sign-in (never exposed externally)
  const [userContext, setUserContext] = useState<{
    displayName?: string;
    targetRole?: string;
    industry?: string;
    experienceLevel?: string;
    headline?: string;
    averageScore?: number;
    skills?: string[];
    recentWeaknesses?: string[];
  }>({});

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    let active = true;
    Promise.all([
      getDocs(query(collection(db, 'reports'), where('userId', '==', uid), limit(5))),
      getDocs(query(collection(db, 'cvDocuments'), where('userId', '==', uid), limit(3))),
    ])
      .then(([rSnap, cSnap]) => {
        if (!active) return;
        const reports = rSnap.docs.map((d) => d.data() as PerformanceReport);
        const avgScore =
          reports.length > 0
            ? Math.round(reports.reduce((acc, r) => acc + (r.overallScore || 0), 0) / reports.length)
            : undefined;
        const weaknesses = reports.flatMap((r) => r.weaknesses || []).slice(0, 6);
        const cvs = cSnap.docs
          .map((d) => d.data() as CvDocument)
          .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        const skills = cvs[0]?.skills?.slice(0, 20) || [];

        setUserContext({
          displayName: profile?.displayName || user.displayName || undefined,
          targetRole: profile?.targetRole || undefined,
          industry: profile?.industry || undefined,
          experienceLevel: profile?.experienceLevel || undefined,
          headline: profile?.headline || undefined,
          averageScore: avgScore,
          skills: skills.length ? skills : undefined,
          recentWeaknesses: weaknesses.length ? weaknesses : undefined,
        });
      })
      .catch(() => {
        // Basic profile context still applies
        if (active) {
          setUserContext({
            displayName: profile?.displayName || user.displayName || undefined,
            targetRole: profile?.targetRole || undefined,
            industry: profile?.industry || undefined,
            experienceLevel: profile?.experienceLevel || undefined,
            headline: profile?.headline || undefined,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [user?.uid, user?.displayName, profile?.displayName, profile?.targetRole, profile?.industry, profile?.experienceLevel, profile?.headline]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setError('');
    const prior = messages;
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    setSending(true);
    try {
      const res = await postJson<{ reply: string }>('/api/career/assistant', {
        message: clean,
        history: prior.slice(-16),
        userContext,
        modelName: aiSettings.modelName,
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the AI Career Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setError('');
    setMessages([
      {
        role: 'assistant',
        text: "Session cleared. What career, CV, communication, or interview question would you like to work on next?",
      },
    ]);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Career Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Session-aware coaching for interview prep, CV improvements, professional communication, job-specific skills, and career goals.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap self-start"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Session</span>
        </button>
      </div>

      {/* Contextual summary strip */}
      {(userContext.targetRole || userContext.industry || userContext.skills?.length) && (
        <div className="text-xs text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap gap-x-4 gap-y-1">
          <span className="font-medium text-slate-800 dark:text-slate-200">Personalized context active:</span>
          {userContext.targetRole && <span>Role: {userContext.targetRole}</span>}
          {userContext.industry && <span>Industry: {userContext.industry}</span>}
          {typeof userContext.averageScore === 'number' && (
            <span>Recent avg: {userContext.averageScore}/100 (est.)</span>
          )}
          {userContext.skills && userContext.skills.length > 0 && (
            <span>{userContext.skills.length} CV skills loaded</span>
          )}
        </div>
      )}

      {/* Starter prompts when conversation just started */}
      {messages.length <= 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="text-left p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 dark:hover:border-blue-500 text-xs sm:text-sm text-slate-700 dark:text-slate-300 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Chat container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Coaching Session
          </span>
        </div>

        <div className="p-5 space-y-4 h-[28rem] overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`group relative max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                {m.text}
                {m.role === 'assistant' && idx > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(m.text);
                      setCopiedIdx(idx);
                      window.setTimeout(() => setCopiedIdx(null), 1500);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {copiedIdx === idx ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedIdx === idx ? 'Copied' : 'Copy'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl px-4 py-3 text-xs text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="px-5 py-2.5 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200 dark:border-rose-900">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-end gap-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask a career, interview, CV, or communication question... (Enter to send)"
            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-600/40"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-40 whitespace-nowrap"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
