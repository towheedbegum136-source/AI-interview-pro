import React, { useState } from 'react';
import { ArrowLeft, Loader2, Moon, Sun } from 'lucide-react';
import { formatAuthError, useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthPage({
  mode,
  onNavigate,
  adminIntent = false,
}: {
  mode: AuthMode;
  onNavigate: (path: string) => void;
  adminIntent?: boolean;
}) {
  const { loginWithGoogle, loginWithEmail, registerWithEmail, sendPasswordReset } = useAuth();
  const { publicSettings } = useSettings();
  const { theme, toggleTheme } = useTheme();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const brandName = publicSettings.appName || 'AI Interview Pro';

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      onNavigate(adminIntent ? '/admin' : '/dashboard');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordReset(email);
        setNotice('If an account exists for that email, a password reset link has been sent.');
      } else if (mode === 'register') {
        if (displayName.trim().length < 2) {
          setError('Please enter your full name.');
          setSubmitting(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setError('Passwords do not match.');
          setSubmitting(false);
          return;
        }
        await registerWithEmail(displayName, email, password);
        onNavigate('/dashboard');
      } else {
        if (!password) {
          setError('Please enter your password.');
          setSubmitting(false);
          return;
        }
        await loginWithEmail(email, password);
        onNavigate(adminIntent ? '/admin' : '/dashboard');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <header className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          aria-label={`Back to ${brandName}`}
          className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="inline-flex items-center rounded-lg bg-black px-2 py-1 ring-1 ring-slate-900/15 dark:ring-blue-500/30">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
              alt={`${brandName} logo`}
              className="h-7 w-auto object-contain brightness-110 contrast-105"
            />
          </span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <div className="inline-flex items-center rounded-xl bg-black px-3 py-1.5 ring-1 ring-slate-900/15 dark:ring-blue-500/30 shadow-sm mb-4">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-30_at_8.09.57_PM_6200a6ab.jpeg"
              alt={`${brandName} logo`}
              className="h-10 w-auto object-contain brightness-110 contrast-105"
            />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {adminIntent
              ? 'Administrator sign in'
              : mode === 'register'
                ? 'Create your account'
                : mode === 'forgot'
                  ? 'Reset your password'
                  : 'Sign in to your account'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {adminIntent
              ? 'Authorized administrator access only. Verification is enforced on the server and database.'
              : mode === 'register'
                ? 'Save your interviews, CV evaluations, PDF reports, and career roadmaps.'
                : mode === 'forgot'
                  ? 'Enter your email address and we will send a password reset link.'
                  : 'Continue to your interview dashboard and preparation history.'}
          </p>

          {error && (
            <div className="mt-5 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="mt-5 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
              {notice}
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="mt-6">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogle()}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span>or with email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/forgot-password')}
                      className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Send reset link'
                    : 'Sign in'}
              </span>
            </button>
          </form>

          {!adminIntent && (
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-sm text-center text-slate-600 dark:text-slate-400">
              {mode === 'register' ? (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              ) : mode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Back to sign in
                </button>
              ) : (
                <>
                  New to {brandName}?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Create an account
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
