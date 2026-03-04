import { doc, getDoc } from 'firebase/firestore';
import { db, auth } from './firebaseClient';
import {
  getIdTokenResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';

export const requireAdmin = async (): Promise<boolean> => {
  const user = auth.currentUser;
  if (!user) return false;

  // 1. Check Super Admin hardcoded
  if (user.uid === 'dXtNiK0DTmVuFN5A7ORRJfNrJtd2' || user.email === 'cleanza.app@gmail.com') {
    return true;
  }

  // 2. Check Whitelist in Firestore
  if (user.email) {
    try {
      const d = await getDoc(doc(db, 'admin_whitelist', user.email.toLowerCase()));
      if (d.exists()) return true;
    } catch (e) {
      console.error('Whitelist check failed', e);
    }
  }

  // 3. Fallback to claims (optional)
  const token = await getIdTokenResult(user, true);
  return token.claims.admin === true;
};

export const adminSignIn = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export const adminSignOut = () => signOut(auth);

export const watchAuth = (cb: (isAuthed: boolean) => void) =>
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      cb(false);
      return;
    }
    const isAdmin = await requireAdmin();
    cb(isAdmin);
  });

