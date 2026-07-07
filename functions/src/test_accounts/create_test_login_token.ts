import * as admin from 'firebase-admin';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  assertPanelAdmin,
  isSimpleTestEmail,
  targetRoleForEmail,
} from './panel_admin_auth';
import { adminAuth } from './admin_sdk';

export const createTestLoginToken = onCall(async (request) => {
  await assertPanelAdmin(request);

  const targetEmail = String(request.data?.targetEmail ?? '')
    .trim()
    .toLowerCase();

  console.log('TEST_LOGIN_TOKEN_REQUESTED', {
    requestedBy: request.auth?.uid,
    targetEmail,
  });

  if (!isSimpleTestEmail(targetEmail)) {
    console.log('TEST_LOGIN_TOKEN_DENIED reason=invalid_target', { targetEmail });
    throw new HttpsError('invalid-argument', 'Geçersiz test hesabı');
  }

  let authUser: admin.auth.UserRecord;
  try {
    authUser = await adminAuth().getUserByEmail(targetEmail);
  } catch (error: any) {
    if (error?.code === 'auth/user-not-found') {
      console.log('TEST_LOGIN_TOKEN_DENIED reason=user_not_found', { targetEmail });
      throw new HttpsError(
        'failed-precondition',
        'Test hesabı bulunamadı. Önce Test Hesaplarını Oluştur / Onar butonuna basın.',
      );
    }
    console.error('TEST_LOGIN_TOKEN_DENIED reason=auth_lookup_failed', {
      targetEmail,
      error: error?.message ?? String(error),
    });
    throw new HttpsError('internal', 'Test hesabı doğrulanamadı');
  }

  if (authUser.disabled) {
    console.log('TEST_LOGIN_TOKEN_DENIED reason=disabled', { targetEmail, uid: authUser.uid });
    throw new HttpsError('failed-precondition', 'Test hesabı devre dışı');
  }

  const targetRole = targetRoleForEmail(targetEmail);
  const token = await adminAuth().createCustomToken(authUser.uid, {
    isTestLogin: true,
    testLogin: true,
    targetRole,
    targetEmail,
  });

  console.log('TEST_LOGIN_TOKEN_GRANTED', {
    targetEmail,
    uid: authUser.uid,
    targetRole,
    requestedBy: request.auth?.uid,
  });

  return {
    success: true,
    token,
    role: targetRole,
    targetRole,
    targetEmail,
    email: targetEmail,
    uid: authUser.uid,
  };
});
