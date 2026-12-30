import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Loader2,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { PublicLayout } from '../components/PublicLayout';
import { WhatsAppInlineLink } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { db, formatFirestoreTimestamp, timestampToMillis } from '../lib/firebase';
import type { SupportTicket, SupportTicketCategory, SupportTicketStatus } from '../types';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  reviewed: 'In Progress',
  resolved: 'Resolved',
};

const STATUS_CLASS: Record<SupportTicketStatus, string> = {
  open: 'text-amber-700 dark:text-amber-400',
  in_progress: 'text-blue-700 dark:text-blue-400',
  reviewed: 'text-blue-700 dark:text-blue-400',
  resolved: 'text-emerald-700 dark:text-emerald-400',
};

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  technical: 'Technical issue',
  interview: 'Interview preparation',
  account: 'Account & sign-in',
  payment: 'Billing & payment',
  report: 'Report a problem',
  other: 'Other',
};

export function SupportPage({
  onNavigate,
  standalone = false,
}: {
  onNavigate: (path: string) => void;
  standalone?: boolean;
}) {
  const { user, profile } = useAuth();
  const { publicSettings, siteContent } = useSettings();

  // FAQ search & filter
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState('All');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Ticket form state
  const [name, setName] = useState(profile?.displayName || user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('technical');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Signed-in user tickets
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  // Support AI chat state
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Hi! I'm the ${publicSettings.appName || 'AI Interview Pro'} help assistant. Ask me about interviews, CV analysis, billing, privacy, or support tickets.`,
    },
  ]);

  useEffect(() => {
    if (profile?.displayName && !name) setName(profile.displayName);
    if (user?.email && !email) setEmail(user.email);
  }, [profile?.displayName, user?.email, name, email]);

  const loadTickets = async (uid: string) => {
    setTicketsLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(25)),
      );
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
        .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      setTickets(list);
    } catch {
      // Non-fatal if user email not yet verified or offline
    } finally {
      setTicketsLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.uid) {
      setTickets([]);
      return;
    }
    void loadTickets(user.uid);
  }, [user?.uid]);

  const faqCategories = useMemo(() => {
    const cats = new Set<string>(['All']);
    for (const item of siteContent.faqs || []) {
      if (item.category) cats.add(item.category);
    }
    return Array.from(cats);
  }, [siteContent.faqs]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return (siteContent.faqs || []).filter((item) => {
      const catMatch = faqCategory === 'All' || item.category === faqCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [siteContent.faqs, faqCategory, faqQuery]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (!user) {
      setError('Please sign in to submit and track a support ticket, or reach out directly via WhatsApp.');
      return;
    }
    if (subject.trim().length < 3 || message.trim().length < 10) {
      setError('Please provide a subject (at least 3 characters) and a description (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        userId: user.uid,
        userEmail: (user.email || email).trim(),
        subject: subject.trim().slice(0, 160),
        category,
        message: message.trim().slice(0, 3000),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (name.trim()) {
        payload.name = name.trim().slice(0, 120);
      }
      await addDoc(collection(db, 'supportTickets'), payload);
      setSubject('');
      setMessage('');
      setNotice('Your support ticket has been submitted. You can track its status below.');
      void loadTickets(user.uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = chatInput.trim();
    if (!prompt || chatSending) return;
    setChatError('');
    const nextHistory: ChatMessage[] = [...chatHistory, { role: 'user', text: prompt }];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatSending(true);
    try {
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          faqs: (siteContent.faqs || []).slice(0, 20).map((f) => ({
            question: f.question,
            answer: f.answer,
            category: f.category,
          })),
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Support assistant is temporarily unavailable.');
      }
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            data.reply ||
            'Please submit a support ticket below or reach out via WhatsApp for direct assistance.',
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not reach the help assistant.');
    } finally {
      setChatSending(false);
    }
  };

  const body = (
    <div className={standalone ? 'max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12' : 'max-w-5xl space-y-10'}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Help & Support</p>
          <h1 className="mt-1 text-2xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            How can we help you today?
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Search common answers, chat with our FAQ-grounded assistant, submit a trackable ticket, or contact the administrator via WhatsApp. Private candidate records are never included in WhatsApp links.
          </p>
        </div>

        <WhatsAppInlineLink
          label="WhatsApp Support"
          variant="solid"
          topic="Support Request"
        />
      </div>

      {/* Searchable FAQ */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Frequently Asked Questions
          </h2>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Search FAQs..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
            />
          </div>
        </div>

        {faqCategories.length > 2 && (
          <div className="flex flex-wrap gap-2">
            {faqCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setFaqCategory(cat);
                  setOpenFaqIndex(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  faqCategory === cat
                    ? 'bg-slate-900 border-slate-900 text-white dark:bg-slate-100 dark:border-slate-100 dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {filteredFaqs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No matching FAQ articles found. Try asking the help assistant below or submitting a support ticket.
            </p>
          ) : (
            filteredFaqs.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={`${item.question}-${idx}`} className="px-5 sm:px-6">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left"
                    aria-expanded={isOpen}
                  >
                    <div>
                      <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400">
                        {item.category}
                      </span>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.question}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Main grid: Ticket Form + AI Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={(e) => void handleSubmitTicket(e)}
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Submit a Support Ticket
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Report technical problems, account questions, or billing and payment issues.
            </p>
          </div>

          {!user && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>Sign in to submit and track tickets in your account history.</span>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Sign in
              </button>
            </div>
          )}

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                readOnly={Boolean(user?.email)}
                value={user?.email || email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 read-only:opacity-75"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Subject
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {(Object.entries(CATEGORY_LABELS) as [SupportTicketCategory, string][]).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Message
            </label>
            <textarea
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Include details such as which page you were on, what happened, or your billing question..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
            </button>
          </div>
        </form>

        {/* FAQ-grounded AI Support Assistant */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
            <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Quick Help Assistant
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Instant answers grounded in our Help Center FAQs
              </p>
            </div>
          </div>

          <div className="p-5 space-y-3 h-80 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40">
            {chatHistory.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {chatSending && (
              <div className="flex justify-start">
                <div className="rounded-xl px-3.5 py-2.5 text-xs text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
          </div>

          {chatError && (
            <p className="px-5 py-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200 dark:border-rose-900">
              {chatError}
            </p>
          )}

          <form
            onSubmit={(e) => void handleSendChat(e)}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a quick question..."
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>

      {/* Ticket Tracking History (authenticated users) */}
      {user && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your Support Tickets
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
            </span>
          </div>

          {ticketsLoading ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">Loading your tickets...</p>
          ) : tickets.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
              You have not submitted any support tickets yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <div key={t.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {t.subject}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {CATEGORY_LABELS[t.category] || t.category} · {formatFirestoreTimestamp(t.createdAt)}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold ${STATUS_CLASS[t.status] || 'text-slate-600'}`}>
                      {STATUS_LABEL[t.status] || t.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{t.message}</p>
                  {t.adminNote && (
                    <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
                      <span className="font-medium">Admin response:</span> {t.adminNote}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );

  if (standalone) {
    return (
      <PublicLayout currentPath="/support" onNavigate={onNavigate}>
        {body}
      </PublicLayout>
    );
  }

  return body;
}
