import * as admin from 'firebase-admin';

/** Ensures Firebase Admin is initialized (Cloud Functions + local scripts). */
export function ensureAdminApp(): admin.app.App {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.app();
}

export function adminAuth(): admin.auth.Auth {
  return ensureAdminApp().auth();
}

export function adminFirestore(): admin.firestore.Firestore {
  return ensureAdminApp().firestore();
}

export function adminFieldValue(): typeof admin.firestore.FieldValue {
  return admin.firestore.FieldValue;
}

export function adminTimestamp(): typeof admin.firestore.Timestamp {
  return admin.firestore.Timestamp;
}
