import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from './firebaseClient';
import { resolveAdminAccess } from './adminAccess';

export { resolveAdminAccess } from './adminAccess';
export type { AdminAccessState, AdminAccessStatus } from './adminAccess';

export const requireAdmin = async (): Promise<boolean> => {
  const access = await resolveAdminAccess();
  return access.status === 'authorized';
};

export const adminSignIn = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export const adminSignOut = () => signOut(auth);
