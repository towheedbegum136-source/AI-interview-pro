import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  testConnection,
} from '../lib/firebase';
import { BOOTSTRAPPED_ADMIN_EMAIL, type UserProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserState: () => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (patch: Partial<Pick<UserProfile, 'displayName' | 'headline' | 'industry' | 'experienceLevel' | 'targetRole' | 'phone' | 'bio'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Use Continue with Google, or enable Email/Password in Firebase Console > Authentication > Sign-in method.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing authentication.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
}

async function resolveAdminStatus(firebaseUser: User): Promise<boolean> {
  if (!firebaseUser.emailVerified) return false;
  if ((firebaseUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

async function ensureUserProfile(firebaseUser: User, explicitName?: string): Promise<UserProfile | null> {
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanName = (explicitName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Candidate')
      .trim()
      .slice(0, 120);
    const payload: Record<string, unknown> = {
      uid: firebaseUser.uid,
      email: (firebaseUser.email || '').slice(0, 254),
      displayName: cleanName || 'Candidate',
      role: 'candidate',
      status: 'active',
      interviewsCompleted: 0,
      averageScore: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (firebaseUser.photoURL && firebaseUser.photoURL.length <= 500) {
      payload.photoURL = firebaseUser.photoURL;
    }
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.exists() ? (created.data() as UserProfile) : null;
  } catch (err) {
    console.warn('Could not sync user profile:', err);
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const hydrateUser = useCallback(async (firebaseUser: User | null, explicitName?: string) => {
    if (!firebaseUser) {
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      return;
    }
    setUser(firebaseUser);
    const [prof, adminFlag] = await Promise.all([
      ensureUserProfile(firebaseUser, explicitName),
      resolveAdminStatus(firebaseUser),
    ]);
    setProfile(prof);
    setIsAdmin(adminFlag);
  }, []);

  useEffect(() => {
    void testConnection();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void hydrateUser(firebaseUser).finally(() => setAuthReady(true));
    });
    return unsubscribe;
  }, [hydrateUser]);

  const loginWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    await hydrateUser(result.user);
  }, [hydrateUser]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithEmailAndPassword(auth, email.trim(), password);
      await hydrateUser(result.user);
    },
    [hydrateUser],
  );

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(result.user, { displayName: displayName.trim().slice(0, 120) });
      try {
        await sendEmailVerification(result.user);
      } catch {
        // Non-fatal if verification mail cannot send immediately
      }
      await hydrateUser(result.user, displayName);
    },
    [hydrateUser],
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshUserState = useCallback(async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    await hydrateUser(auth.currentUser);
  }, [hydrateUser]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const updateUserProfile = useCallback(
    async (patch: Partial<Pick<UserProfile, 'displayName' | 'headline' | 'industry' | 'experienceLevel' | 'targetRole' | 'phone' | 'bio'>>) => {
      if (!auth.currentUser) throw new Error('Not signed in.');
      const ref = doc(db, 'users', auth.currentUser.uid);
      const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.displayName !== undefined) clean.displayName = patch.displayName.trim().slice(0, 120);
      if (patch.headline !== undefined) clean.headline = patch.headline.trim().slice(0, 180);
      if (patch.industry !== undefined) clean.industry = patch.industry.trim().slice(0, 100);
      if (patch.experienceLevel !== undefined) clean.experienceLevel = patch.experienceLevel.trim().slice(0, 60);
      if (patch.targetRole !== undefined) clean.targetRole = patch.targetRole.trim().slice(0, 120);
      if (patch.phone !== undefined) clean.phone = patch.phone.trim().slice(0, 40);
      if (patch.bio !== undefined) clean.bio = patch.bio.trim().slice(0, 1200);
      await updateDoc(ref, clean);
      if (patch.displayName) {
        await updateProfile(auth.currentUser, { displayName: patch.displayName.trim().slice(0, 120) });
      }
      const snap = await getDoc(ref);
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    },
    [],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        authReady,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserState,
        logout,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
