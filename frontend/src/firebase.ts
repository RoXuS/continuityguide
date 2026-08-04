import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
  connectAuthEmulator,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { getFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';

// Re-export User type so consumers can import from firebase.js
export type { User } from 'firebase/auth';

// Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'localhost:9099',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'continuity-guide',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'continuity-guide.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '123456789',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:123456789:web:abc123',
};

const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Connect to Firebase Emulator Suite when available
const isDev = import.meta.env.DEV;
if (isDev && import.meta.env.VITE_USE_EMULATOR !== 'false') {
  // Auth emulator on port 9099
  connectAuthEmulator(auth, 'http://localhost:9099', {
    disableWarnings: true,
  });

  // Firestore emulator on port 8080
  connectFirestoreEmulator(db, 'localhost', 8080);
}

/**
 * Firebase Auth error code → user-friendly message mapping.
 */
const AUTH_ERROR_MAP: Record<string, string> = {
  'auth/user-not-found': 'No account found with this email address.',
  'auth/wrong-password': 'Incorrect password. Please try again.',
  'auth/invalid-email': 'That doesn\'t look like a valid email address.',
  'auth/user-disabled': 'This account has been disabled. Contact support.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/invalid-credential': 'Invalid email or password. Please check and retry.',
  'auth/invalid-verification-code': 'Invalid code. Please request a new one.',
  'auth/weak-password': 'Password is too weak. Use at least 6 characters.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/unauthorized-domain': 'This domain isn\'t authorized. Add it in Firebase Console.',
  'auth/sign-in-failed': 'Sign-in failed. Please try again.',
};

/**
 * Convert a Firebase auth error (or any value) into a user-friendly message.
 * Returns { message, code } so callers can display both.
 */
export function formatAuthError(error: unknown): { message: string; code: string | null } {
  const code = (error instanceof Error && (error as any).code)
    ? (error as any).code
    : null;

  if (code && code in AUTH_ERROR_MAP) {
    return { message: AUTH_ERROR_MAP[code], code };
  }

  if (error instanceof Error) {
    return { message: error.message, code };
  }

  return { message: String(error), code: null };
}

/**
 * Sign in — Email/Password in dev (emulator), Google popup in production.
 *
 * In dev mode: create a test user via the Firebase Emulator UI
 * (http://localhost:4001/auth → Users → Add user), then enter those
 * credentials in the app's sign-in dialog.
 *
 * In production: real Google popup is used.
 *
 * Throws a human-readable message suitable for end-user display.
 * Technical details are logged with `console.warn` only.
 */
export async function signIn(email: string, password: string): Promise<User> {
  const isDev = import.meta.env.DEV;
  const useEmulator = import.meta.env.VITE_USE_EMULATOR !== 'false';

  if (isDev && useEmulator) {
    // Dev mode: email/password via the emulator
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      return result.user;
    } catch (error) {
      console.warn('[auth] sign-in failed', error);
      const friendly = formatAuthError(error).message;
      const e = new Error(friendly);
      Object.defineProperty(e, 'code', { value: (error as Error & { code?: string }).code, writable: false });
      throw e;
    }
  }

  // Production: Google popup (email/password fields are hidden)
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    // Log full technical details for the developer
    console.warn('[auth] sign-in failed', error);

    // Map to a user-friendly message; fall back to a generic message
    const friendly = formatAuthError(error).message;

    const e = new Error(friendly);
    Object.defineProperty(e, 'code', { value: (error as Error & { code?: string }).code, writable: false });
    throw e;
  }
}

/**
 * Sign out
 */
export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Listen for auth state changes
 * @param callback - Called with (user: User|null)
 * @returns Unsubscribe function
 */
export function onAuthChange(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}
