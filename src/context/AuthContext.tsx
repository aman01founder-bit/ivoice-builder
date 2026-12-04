import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import type {
  BusinessProfile,
  PlanQuota,
  UserAccount,
} from '../types/billing.ts';

interface AuthContextValue {
  user: UserAccount | null;
  profile: BusinessProfile | null;
  quota: PlanQuota;
  loading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  apiFetch: <T = any>(path: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [quota, setQuota] = useState<PlanQuota>({
    monthlyInvoiceCount: 0,
    monthlyLimit: 5,
  });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Tokens live strictly in React memory (never persisted to localStorage)
  const sessionTokenRef = useRef<string | null>(null);
  const firebaseUserRef = useRef<FirebaseUser | null>(null);

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    if (sessionTokenRef.current) {
      return sessionTokenRef.current;
    }
    if (firebaseUserRef.current) {
      return await firebaseUserRef.current.getIdToken();
    }
    return null;
  }, []);

  const apiFetch = useCallback(
    async <T = any>(path: string, init?: RequestInit): Promise<T> => {
      const token = await getBearerToken();
      if (!token) {
        throw new Error('Please sign in to continue.');
      }

      const headers = new Headers(init?.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(path, {
        ...init,
        headers,
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : null;

      if (!response.ok) {
        const err: any = new Error(
          data?.error || `Request failed (${response.status})`
        );
        err.status = response.status;
        err.code = data?.code;
        err.data = data;
        throw err;
      }

      return data as T;
    },
    [getBearerToken]
  );

  const loadMe = useCallback(async () => {
    const data = await apiFetch<{
      user: UserAccount;
      quota: PlanQuota;
      profile: BusinessProfile;
    }>('/api/me');
    setUser(data.user);
    setQuota(data.quota);
    setProfile(data.profile);
  }, [apiFetch]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      firebaseUserRef.current = fbUser;
      if (fbUser) {
        sessionTokenRef.current = null;
        try {
          await loadMe();
        } catch (err: any) {
          setAuthError(err?.message || 'Could not load your Google workspace.');
        } finally {
          setLoading(false);
        }
      } else {
        if (!sessionTokenRef.current) {
          setUser(null);
          setProfile(null);
        }
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [loadMe]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      firebaseUserRef.current = result.user;
      sessionTokenRef.current = null;
      await loadMe();
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      setAuthError(
        err?.message || 'Google sign-in could not be completed. Please try again.'
      );
    }
  }, [loadMe]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Invalid email or password.');
      }
      firebaseUserRef.current = null;
      sessionTokenRef.current = data.token;
      await loadMe();
    },
    [loadMe]
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      setAuthError(null);
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, displayName }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Could not create account.');
      }
      firebaseUserRef.current = null;
      sessionTokenRef.current = data.token;
      await loadMe();
    },
    [loadMe]
  );

  const continueAsGuest = useCallback(async () => {
    setAuthError(null);
    const response = await fetch('/api/auth/guest', {
      method: 'POST',
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || 'Could not start guest workspace.');
    }
    firebaseUserRef.current = null;
    sessionTokenRef.current = data.token;
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(async () => {
    sessionTokenRef.current = null;
    if (firebaseUserRef.current) {
      await firebaseSignOut(auth);
      firebaseUserRef.current = null;
    }
    setUser(null);
    setProfile(null);
    setQuota({ monthlyInvoiceCount: 0, monthlyLimit: 5 });
  }, []);

  const refreshWorkspace = useCallback(async () => {
    await loadMe();
  }, [loadMe]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        quota,
        loading,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        continueAsGuest,
        logout,
        refreshWorkspace,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
