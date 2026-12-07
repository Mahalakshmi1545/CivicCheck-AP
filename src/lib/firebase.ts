import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { Database, getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    'AIzaSyC3uQtGmdVQvmWWyt0KcvQJdqec3Rf3BeY',
  authDomain:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    'smart-invoice-reader-ba256.firebaseapp.com',
  databaseURL:
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    'https://smart-invoice-reader-ba256-default-rtdb.firebaseio.com',
  projectId:
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'smart-invoice-reader-ba256',
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    'smart-invoice-reader-ba256.firebasestorage.app',
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '897016275291',
  appId:
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
    '1:897016275291:web:324b8489dbfec3e62f3a7e',
  measurementId:
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-22T6S5MCED',
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Database | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return cachedApp;
}

export function getFirebaseDatabase(): Database {
  if (cachedDb) return cachedDb;
  cachedDb = getDatabase(getFirebaseApp());
  return cachedDb;
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

export async function initFirebaseAnalytics(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const supported = await isSupported();
    if (supported) {
      getAnalytics(getFirebaseApp());
    }
  } catch {
    // Ignore analytics errors (e.g. ad blockers or unsupported browsers)
  }
}
