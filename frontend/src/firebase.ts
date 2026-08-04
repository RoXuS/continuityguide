import { initializeApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
  connectAuthEmulator,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { getFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';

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
 * Sign in — Email/Password in dev (emulator), Google popup in production.
 *
 * In dev mode: create a test user via the Firebase Emulator UI
 * (http://localhost:4001/auth → Users → Add user), then enter those
 * credentials in the app's sign-in dialog.
 *
 * In production: real Google popup is used.
 */
export async function signInWithGoogle(email: string, password: string): Promise<User> {
  const isDev = import.meta.env.DEV;
  const useEmulator = import.meta.env.VITE_USE_EMULATOR !== 'false';

  if (isDev && useEmulator) {
    // Dev mode: email/password via the emulator
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
  }

  // Production: real Google popup
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error('Login error:', error);
    throw error;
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
