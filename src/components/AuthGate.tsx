'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  CircleCheck,
  Eye,
  EyeOff,
  FileCheck2,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { getFirebaseAuth } from '@/lib/firebase';
import { TriageWorkspace } from './TriageWorkspace';

type AuthMode = 'login' | 'signup';

export function AuthGate() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const authFormRef = useRef<HTMLElement>(null);

  const selectMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    authFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (mode === 'signup' && !name.trim()) {
      setError('Enter your name to register.');
      return;
    }
    setSubmitting(true);

    try {
      const auth = getFirebaseAuth();
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (authError) {
      const code = (authError as { code?: string }).code;
      if (code === 'auth/email-already-in-use') {
        setError('An account already uses this email. Sign in instead.');
      } else if (code === 'auth/invalid-email') {
        setError('Enter a valid email address.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/user-not-found') {
        setError('Email or password is incorrect.');
      } else if (code === 'auth/weak-password') {
        setError('Choose a password with at least 6 characters.');
      } else if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found'
      ) {
        setError('Enable Email/Password sign-in in Firebase Console under Authentication > Sign-in method.');
      } else if (code === 'auth/network-request-failed') {
        setError('Firebase could not be reached. Check your internet connection and try again.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Wait a few minutes before trying again.');
      } else if (code === 'auth/unauthorized-domain' || code === 'auth/app-not-authorized') {
        setError('This app domain is not authorized in Firebase Authentication settings.');
      } else if (code === 'auth/invalid-api-key' || code === 'auth/api-key-not-valid') {
        setError('The Firebase API key is invalid. Check the Firebase project configuration.');
      } else if (code === 'auth/quota-exceeded') {
        setError('The Firebase authentication quota has been exceeded. Try again later.');
      } else {
        setError(`Authentication failed (${code ?? 'unknown Firebase error'}). Check Firebase settings and try again.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(getFirebaseAuth(), provider);
    } catch (authError) {
      const code = (authError as { code?: string }).code;
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setError('Enable Google sign-in in Firebase Console under Authentication > Sign-in method.');
      } else if (code === 'auth/unauthorized-domain' || code === 'auth/app-not-authorized') {
        setError('Add this app domain to the authorized domains in Firebase Authentication settings.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in was cancelled. Try again when ready.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Allow popups and try again.');
      } else if (code === 'auth/network-request-failed') {
        setError('Firebase could not be reached. Check your internet connection and try again.');
      } else {
        setError(`Google sign-in failed (${code ?? 'unknown Firebase error'}). Check Firebase settings and try again.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f3f5f2] text-slate-600">
        <LoaderCircle className="h-6 w-6 animate-spin" aria-label="Loading account" />
      </main>
    );
  }

  if (user) {
    return (
      <TriageWorkspace
        initialTab="upload"
        userId={user.uid}
        userEmail={user.email ?? undefined}
        onSignOut={() => signOut(getFirebaseAuth())}
      />
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-hero" aria-label="CivicCheck AP introduction">
        <div className="auth-brand">
          <Landmark aria-hidden="true" className="auth-brand-icon" />
          <div>
            <p className="auth-brand-name">City Council</p>
            <p className="auth-brand-tagline">Smarter Services. A Stronger Community.</p>
          </div>
        </div>

        <div className="auth-hero-copy">
          <h1>Every Invoice,<br /><span>Accounted For.</span></h1>
          <p className="auth-hero-description">
            Review verification history, trace exceptions, and keep payment decisions grounded in the record.
          </p>
          <div className="auth-features" aria-label="Workspace features">
            <div><ShieldCheck aria-hidden="true" /><span>AI-Powered<br />Extraction</span></div>
            <div><Search aria-hidden="true" /><span>Duplicate<br />Detection</span></div>
            <div><CircleCheck aria-hidden="true" /><span>Smart<br />Validation</span></div>
            <div><BarChart3 aria-hidden="true" /><span>Audit Ready</span></div>
          </div>
        </div>

        <div className="auth-promise">
          <FileCheck2 aria-hidden="true" />
          <p>Smarter Invoice Processing<br />for a More Transparent Council</p>
        </div>
      </section>

      <section ref={authFormRef} className="auth-panel" aria-label="Account access">
        <nav className="auth-nav" aria-label="Login or register">
          {(['login', 'signup'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => selectMode(option)}
              className={`auth-nav-button ${mode === option ? 'is-active' : ''}`}
              aria-current={mode === option ? 'page' : undefined}
            >
              {option === 'login' ? 'Login' : 'Register'}
            </button>
          ))}
        </nav>

        <div className="auth-panel-content">
          <div className="auth-form-icon">
            {mode === 'login' ? <FileCheck2 aria-hidden="true" /> : <Landmark aria-hidden="true" />}
          </div>
          <h2>{mode === 'login' ? 'Welcome Back' : 'Create Account'}</h2>
          <p className="auth-form-intro">
            {mode === 'login'
              ? 'Sign in to open your invoice verification history.'
              : 'Register to access your invoice verification history.'}
          </p>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'signup' && (
              <div className="auth-input-wrap">
                <label className="sr-only" htmlFor="name">Full name</label>
                <Landmark aria-hidden="true" />
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Full name"
                />
              </div>
            )}
            <div className="auth-input-wrap">
              <label className="sr-only" htmlFor="email">Work email</label>
              <Mail aria-hidden="true" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Work email"
              />
            </div>
            <div className="auth-input-wrap">
              <label className="sr-only" htmlFor="password">Password</label>
              <LockKeyhole aria-hidden="true" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password"
              />
              <button
                className="auth-password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
            {error && <p role="alert" className="auth-error">{error}</p>}
            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting && <LoaderCircle aria-hidden="true" className="auth-spinner" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
              {!submitting && <ArrowRight aria-hidden="true" />}
            </button>
          </form>

          <div className="auth-divider"><span />or<span /></div>
          <button
            className="auth-google-button"
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
          >
            {submitting ? (
              <LoaderCircle aria-hidden="true" className="auth-spinner" />
            ) : (
              <span className="auth-google-mark" aria-hidden="true">G</span>
            )}
            Continue with Google
          </button>
          <p className="auth-switch-copy">
            {mode === 'login' ? 'New to CivicCheck AP?' : 'Already have an account?'}{' '}
            <button type="button" onClick={() => selectMode(mode === 'login' ? 'signup' : 'login')}>
              {mode === 'login' ? 'Create account' : 'Login'}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}