import { randomUUID } from 'crypto';
import * as admin from 'firebase-admin';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { adminFirestore } from '../test_accounts/admin_sdk';
import {
  PROTECTED_SUPER_ADMIN_UID,
  PermissionScope,
  PERMISSION_SCOPES,
  ROLE_TEMPLATES,
  STAFF_MANAGEMENT_PERMISSIONS,
  assertStaffManagementPermission,
  assertStaffPermission,
  bumpStaffSessionVersion,
  countActiveProtectedSuperAdmins,
  defaultPermissionsForRoleTemplate,
  loadStaffContext,
  mergePermissionOverrides,
  resolvePermissionsForUpdate,
  revokeStaffRefreshTokens,
  sanitizeStaffProjection,
  writeStaffAudit,
} from './staff_permissions';

const db = () => adminFirestore();
const auth = () => admin.auth();

type Json = Record<string, unknown>;

function requireReason(data: Json): string {
  const reason = String(data.reason ?? '').trim();
  if (reason.length < 3) throw new HttpsError('invalid-argument', 'İşlem gerekçesi zorunludur.');
  return reason;
}

function assertSandboxIsolation(actor: Awaited<ReturnType<typeof loadStaffContext>>, target: Json): void {
  const targetTest = target.isTestData === true;
  const targetRun = String(target.testRunId ?? '').trim();
  if (actor.isTestData) {
    if (!targetTest) throw new HttpsError('permission-denied', 'Sandbox personel yalnızca test verisini yönetebilir.');
    if (targetRun && actor.testRunId && targetRun !== actor.testRunId) {
      throw new HttpsError('permission-denied', 'Test izolasyonu doğrulanamadı.');
    }
    return;
  }
  if (targetTest) return;
}

function denySelfTarget(actorUid: string, targetUid: string, action: string): void {
  if (actorUid === targetUid && action !== 'read') {
    throw new HttpsError('permission-denied', 'Kendi personel kaydınızda bu işlem yapılamaz.');
  }
}

async function getStaffOrThrow(staffId: string): Promise<{ id: string; data: Json }> {
  const snap = await db().collection('staff').doc(staffId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Personel kaydı bulunamadı.');
  return { id: snap.id, data: snap.data() as Json };
}

async function assertTargetMutable(actor: Awaited<ReturnType<typeof loadStaffContext>>, targetId: string, target: Json): Promise<void> {
  assertSandboxIsolation(actor, target);
  if (target.isProtectedSuperAdmin === true || targetId === PROTECTED_SUPER_ADMIN_UID) {
    const activeOthers = await countActiveProtectedSuperAdmins(targetId);
    if (activeOthers === 0) {
      throw new HttpsError('failed-precondition', 'Korumalı süper yönetici devre dışı bırakılamaz.');
    }
  }
  if (String(target.roleTemplate ?? target.role) === 'super_admin' && !actor.isProtectedSuperAdmin) {
    throw new HttpsError('permission-denied', 'Süper yönetici rolü yalnızca korumalı süper yönetici tarafından atanabilir.');
  }
}

export async function ensureProtectedSuperAdminHandler(request: CallableRequest<Json>) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  if (uid !== PROTECTED_SUPER_ADMIN_UID) {
    const actor = await loadStaffContext(request).catch(() => null);
    if (!actor?.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Korumalı süper yönetici doğrulanamadı.');
    }
  }
  const email = String(request.auth?.token?.email ?? '').trim().toLowerCase();
  const ref = db().collection('staff').doc(PROTECTED_SUPER_ADMIN_UID);
  const existing = await ref.get();
  const before = existing.exists ? sanitizeStaffProjection(existing.id, existing.data() as Json) : null;
  const permissions = mergePermissionOverrides('super_admin', {});
  const payload: Json = {
    staffId: PROTECTED_SUPER_ADMIN_UID,
    email,
    corporateEmail: email,
    displayName: String(request.data?.displayName ?? 'Cleanza Owner').trim(),
    firstName: String(request.data?.firstName ?? 'Cleanza').trim(),
    lastName: String(request.data?.lastName ?? 'Owner').trim(),
    role: 'super_admin',
    roleTemplate: 'super_admin',
    employmentStatus: 'active',
    status: 'active',
    isActive: true,
    active: true,
    canAccessCrm: true,
    isProtectedSuperAdmin: true,
    permissions,
    permissionsVersion: Number(existing.data()?.permissionsVersion ?? 0) + 1 || 1,
    sessionVersion: Number(existing.data()?.sessionVersion ?? 0) || 1,
    environment: 'sandbox',
    isTestData: false,
    testRunId: '',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    createdAt: existing.data()?.createdAt ?? admin.firestore.FieldValue.serverTimestamp(),
    createdBy: existing.data()?.createdBy ?? PROTECTED_SUPER_ADMIN_UID,
  };
  await ref.set(payload, { merge: true });
  const after = sanitizeStaffProjection(PROTECTED_SUPER_ADMIN_UID, payload);
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: uid,
    action: 'staff.ensure_protected_super_admin',
    targetId: PROTECTED_SUPER_ADMIN_UID,
    before,
    after,
    reason: 'protected_super_admin_bootstrap',
    correlationId,
    environment: 'sandbox',
    isTestData: false,
  });
  return { ok: true, staff: after, correlationId };
}

export async function getAdminStaffListHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffPermission(actor, 'staff.read');
  const limit = Math.min(Math.max(Number(request.data?.limit ?? 50), 1), 100);
  let query: admin.firestore.Query = db().collection('staff');
  if (actor.isTestData) {
    query = query.where('isTestData', '==', true).where('testRunId', '==', actor.testRunId);
  } else {
    query = query.where('isTestData', '==', false);
  }
  const snap = await query.limit(limit).get();
  const items = snap.docs.map((doc) => sanitizeStaffProjection(doc.id, doc.data() as Json));
  return { ok: true, items, environment: actor.environment };
}

export async function getAdminStaffDetailHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffPermission(actor, 'staff.read');
  const staffId = String(request.data?.staffId ?? '').trim();
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const target = await getStaffOrThrow(staffId);
  assertSandboxIsolation(actor, target.data);
  const staff = sanitizeStaffProjection(target.id, target.data);
  const auditSnap = await db().collection('adminAuditEvents')
    .where('targetId', '==', staffId)
    .orderBy('serverTimestamp', 'desc')
    .limit(25)
    .get()
    .catch(async () => {
      const fallback = await db().collection('adminAuditEvents')
        .where('targetId', '==', staffId)
        .limit(25)
        .get();
      return fallback;
    });
  const history = auditSnap.docs.map((doc) => {
    const data = doc.data() as Json;
    return {
      id: doc.id,
      action: String(data.action ?? ''),
      actorUid: String(data.actorUid ?? ''),
      reason: String(data.reason ?? ''),
      correlationId: String(data.correlationId ?? ''),
      createdAt: data.serverTimestamp ?? data.createdAt ?? null,
    };
  });
  return { ok: true, staff, history };
}

export async function createStaffAccountHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.create');
  const reason = requireReason(request.data ?? {});
  const corporateEmail = String(request.data?.corporateEmail ?? request.data?.email ?? '').trim().toLowerCase();
  const firstName = String(request.data?.firstName ?? '').trim();
  const lastName = String(request.data?.lastName ?? '').trim();
  const roleTemplate = String(request.data?.roleTemplate ?? 'customer_support_agent').trim();
  if (!corporateEmail || !firstName || !lastName) {
    throw new HttpsError('invalid-argument', 'Ad, soyad ve kurumsal e-posta zorunludur.');
  }
  if (!ROLE_TEMPLATES.includes(roleTemplate as typeof ROLE_TEMPLATES[number])) {
    throw new HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
  }
  if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
    throw new HttpsError('permission-denied', 'Süper yönetici yalnızca korumalı süper yönetici tarafından oluşturulabilir.');
  }
  const isTestData = actor.isTestData ? true : request.data?.isTestData === true;
  const testRunId = isTestData ? String(request.data?.testRunId ?? actor.testRunId ?? '').trim() : '';
  if (isTestData && !testRunId) throw new HttpsError('invalid-argument', 'Sandbox testRunId zorunludur.');

  // Firebase Auth'un varsayılan şifre sıfırlama e-postaları (paylaşımlı
  // firebaseapp.com gönderici, SPF/DKIM yok) Gmail tarafından sık sık
  // teslim edilmiyor — yeni personel hesabını şifresiz bırakıp e-postaya
  // güvenmek yerine, hesapla birlikte bir şifre üretiyoruz (bkz.
  // generateStaffPasswordResetLinkHandler, aynı sorunun ikinci bir çözümü —
  // ama bu, e-postaya hiç bağımlı değil). Admin kendi şifresini belirtirse
  // (adminPassword) onu kullanırız; belirtmezse rastgele bir tane üretip
  // tek seferlik döndürürüz.
  const adminPassword = String(request.data?.password ?? '').trim();
  if (adminPassword && adminPassword.length < 8) {
    throw new HttpsError('invalid-argument', 'Şifre en az 8 karakter olmalıdır.');
  }
  const passwordWasAdminSupplied = adminPassword.length > 0;
  let userRecord: admin.auth.UserRecord;
  let temporaryPassword: string | null = passwordWasAdminSupplied
    ? null
    : randomUUID().replace(/-/g, '').slice(0, 16);
  try {
    userRecord = await auth().createUser({
      email: corporateEmail,
      displayName: `${firstName} ${lastName}`.trim(),
      password: passwordWasAdminSupplied ? adminPassword : temporaryPassword!,
      disabled: false,
    });
  } catch (error: any) {
    if (error?.code === 'auth/email-already-exists') {
      userRecord = await auth().getUserByEmail(corporateEmail);
      temporaryPassword = null;
    } else {
      throw new HttpsError('failed-precondition', 'Personel hesabı oluşturulamadı.');
    }
  }

  const permissions = mergePermissionOverrides(roleTemplate, request.data?.permissions as Json);
  const staffRef = db().collection('staff').doc(userRecord.uid);
  const payload: Json = {
    staffId: userRecord.uid,
    email: corporateEmail,
    corporateEmail,
    displayName: `${firstName} ${lastName}`.trim(),
    firstName,
    lastName,
    role: roleTemplate,
    roleTemplate,
    employmentStatus: 'invited',
    status: 'invited',
    isActive: false,
    active: false,
    canAccessCrm: permissions['crm.access'] === true,
    permissions,
    permissionsVersion: 1,
    sessionVersion: 1,
    teamId: String(request.data?.teamId ?? '').trim() || null,
    supervisorId: String(request.data?.supervisorId ?? '').trim() || null,
    isProtectedSuperAdmin: false,
    environment: isTestData ? 'sandbox' : 'live',
    isTestData,
    testRunId: isTestData ? testRunId : null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    createdBy: actor.uid,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    assignedOpenTasks: 0,
  };
  await staffRef.set(payload, { merge: true });
  const after = sanitizeStaffProjection(userRecord.uid, payload);
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.create',
    targetId: userRecord.uid,
    before: null,
    after,
    reason,
    correlationId,
    environment: isTestData ? 'sandbox' : 'live',
    isTestData,
    testRunId: isTestData ? testRunId : null,
  });
  return { ok: true, staffId: userRecord.uid, staff: after, correlationId, temporaryPassword };
}

export async function updateStaffProfileHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.update');
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  denySelfTarget(actor.uid, staffId, 'update');
  const target = await getStaffOrThrow(staffId);
  await assertTargetMutable(actor, staffId, target.data);
  const before = sanitizeStaffProjection(target.id, target.data);
  const update: Json = {
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  if (request.data?.firstName != null) update.firstName = String(request.data.firstName).trim();
  if (request.data?.lastName != null) update.lastName = String(request.data.lastName).trim();
  if (request.data?.teamId != null) update.teamId = String(request.data.teamId).trim() || null;
  if (request.data?.supervisorId != null) update.supervisorId = String(request.data.supervisorId).trim() || null;
  if (request.data?.roleTemplate != null) {
    const roleTemplate = String(request.data.roleTemplate).trim();
    if (!ROLE_TEMPLATES.includes(roleTemplate as typeof ROLE_TEMPLATES[number])) {
      throw new HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
    }
    if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Süper yönetici ataması reddedildi.');
    }
    update.roleTemplate = roleTemplate;
    update.role = roleTemplate;
    const overrides = request.data?.resetPermissionsToTemplate === true
      ? {}
      : (target.data.permissions as Json);
    update.permissions = mergePermissionOverrides(roleTemplate, overrides);
    update.permissionsVersion = Number(target.data.permissionsVersion ?? 0) + 1;
    update.lastPermissionChangeAt = admin.firestore.FieldValue.serverTimestamp();
  }
  await db().collection('staff').doc(staffId).set(update, { merge: true });
  const merged = { ...target.data, ...update };
  const after = sanitizeStaffProjection(staffId, merged);
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.update_profile',
    targetId: staffId,
    before,
    after,
    reason,
    correlationId,
    environment: after.environment,
    isTestData: after.isTestData,
    testRunId: after.testRunId,
  });
  return { ok: true, staff: after, correlationId };
}

export async function updateStaffPermissionsHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.permissions_manage');
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  denySelfTarget(actor.uid, staffId, 'permissions');
  const target = await getStaffOrThrow(staffId);
  await assertTargetMutable(actor, staffId, target.data);
  const before = sanitizeStaffProjection(target.id, target.data);
  const currentRoleTemplate = String(target.data.roleTemplate ?? target.data.role ?? 'customer_support_agent').trim();
  const roleTemplate = String(request.data?.roleTemplate ?? currentRoleTemplate).trim();
  if (roleTemplate !== currentRoleTemplate) {
    // Same checks as the role path of updateStaffProfile: this handler changes
    // the role too, and an unknown role silently fell back to agent defaults.
    // Only on a change, so a legacy role name already on a record still saves.
    if (!ROLE_TEMPLATES.includes(roleTemplate as typeof ROLE_TEMPLATES[number])) {
      throw new HttpsError('invalid-argument', 'Geçersiz rol şablonu.');
    }
    if (roleTemplate === 'super_admin' && !actor.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Süper yönetici ataması reddedildi.');
    }
  }
  const toggles = request.data?.permissions as Json;
  if (!toggles || typeof toggles !== 'object') {
    throw new HttpsError('invalid-argument', 'Yetki listesi zorunludur.');
  }
  for (const key of Object.keys(toggles)) {
    if (!PERMISSION_SCOPES.includes(key as PermissionScope)) {
      throw new HttpsError('invalid-argument', 'Geçersiz yetki anahtarı.');
    }
    if (STAFF_MANAGEMENT_PERMISSIONS.includes(key as PermissionScope) && !actor.isProtectedSuperAdmin) {
      throw new HttpsError('permission-denied', 'Personel yönetimi yetkileri yalnızca korumalı süper yönetici tarafından verilebilir.');
    }
  }
  const permissions = resolvePermissionsForUpdate({
    currentRoleTemplate,
    nextRoleTemplate: roleTemplate,
    stored: target.data.permissions as Json,
    submitted: toggles,
  });
  const expiryAt = request.data?.permissionExpiryAt ?? null;
  const update: Json = {
    roleTemplate,
    role: roleTemplate,
    permissions,
    permissionsVersion: Number(target.data.permissionsVersion ?? 0) + 1,
    permissionExpiryAt: expiryAt,
    lastPermissionChangeAt: admin.firestore.FieldValue.serverTimestamp(),
    canAccessCrm: permissions['crm.access'] === true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await db().collection('staff').doc(staffId).set(update, { merge: true });
  const after = sanitizeStaffProjection(staffId, { ...target.data, ...update });
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.update_permissions',
    targetId: staffId,
    before,
    after,
    reason,
    correlationId,
    environment: after.environment,
    isTestData: after.isTestData,
    testRunId: after.testRunId,
  });
  return { ok: true, staff: after, correlationId };
}

async function setEmploymentStatus(
  actor: Awaited<ReturnType<typeof loadStaffContext>>,
  staffId: string,
  status: 'suspended' | 'active' | 'terminated',
  permission: PermissionScope,
  action: string,
  reason: string,
): Promise<{ staff: ReturnType<typeof sanitizeStaffProjection>; correlationId: string }> {
  assertStaffManagementPermission(actor, permission);
  denySelfTarget(actor.uid, staffId, status);
  const target = await getStaffOrThrow(staffId);
  await assertTargetMutable(actor, staffId, target.data);
  const before = sanitizeStaffProjection(target.id, target.data);
  const update: Json = {
    employmentStatus: status,
    status,
    isActive: status === 'active',
    active: status === 'active',
    canAccessCrm: status === 'active' && mergePermissionOverrides(
      String(target.data.roleTemplate ?? target.data.role ?? 'customer_support_agent'),
      target.data.permissions as Json,
    )['crm.access'] === true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    sessionVersion: Number(target.data.sessionVersion ?? 0) + 1,
    permissionsVersion: Number(target.data.permissionsVersion ?? 0) + 1,
    suspendedAt: status === 'suspended' ? admin.firestore.FieldValue.serverTimestamp() : target.data.suspendedAt ?? null,
    terminatedAt: status === 'terminated' ? admin.firestore.FieldValue.serverTimestamp() : target.data.terminatedAt ?? null,
  };
  await db().collection('staff').doc(staffId).set(update, { merge: true });
  if (status !== 'active') await revokeStaffRefreshTokens(staffId);
  const after = sanitizeStaffProjection(staffId, { ...target.data, ...update });
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: actor.uid,
    action,
    targetId: staffId,
    before,
    after,
    reason,
    correlationId,
    environment: after.environment,
    isTestData: after.isTestData,
    testRunId: after.testRunId,
  });
  return { staff: after, correlationId };
}

export async function suspendStaffAccountHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const result = await setEmploymentStatus(actor, staffId, 'suspended', 'staff.suspend', 'staff.suspend', reason);
  return { ok: true, ...result };
}

export async function reactivateStaffAccountHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const result = await setEmploymentStatus(actor, staffId, 'active', 'staff.update', 'staff.reactivate', reason);
  return { ok: true, ...result };
}

export async function terminateStaffAccountHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const result = await setEmploymentStatus(actor, staffId, 'terminated', 'staff.terminate', 'staff.terminate', reason);
  return { ok: true, ...result };
}

export async function revokeStaffSessionsHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.sessions_revoke');
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  denySelfTarget(actor.uid, staffId, 'revoke');
  const target = await getStaffOrThrow(staffId);
  await assertTargetMutable(actor, staffId, target.data);
  const before = sanitizeStaffProjection(target.id, target.data);
  const sessionVersion = await bumpStaffSessionVersion(staffId, Number(target.data.sessionVersion ?? 0));
  await revokeStaffRefreshTokens(staffId);
  const after = sanitizeStaffProjection(staffId, { ...target.data, sessionVersion });
  const correlationId = randomUUID();
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.revoke_sessions',
    targetId: staffId,
    before,
    after,
    reason,
    correlationId,
    environment: after.environment,
    isTestData: after.isTestData,
    testRunId: after.testRunId,
  });
  return { ok: true, staff: after, correlationId };
}

export async function generateStaffPasswordResetLinkHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.create');
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const target = await getStaffOrThrow(staffId);
  assertSandboxIsolation(actor, target.data);
  const email = String(target.data.corporateEmail ?? target.data.email ?? '').trim();
  if (!email) throw new HttpsError('failed-precondition', 'Personel e-postası bulunamadı.');
  const link = await auth().generatePasswordResetLink(email);
  const correlationId = randomUUID();
  const isTestData = target.data.isTestData === true;
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.password_reset_link_generated',
    targetId: staffId,
    before: null,
    after: null,
    reason,
    correlationId,
    environment: isTestData ? 'sandbox' : 'live',
    isTestData,
    testRunId: isTestData ? String(target.data.testRunId ?? '') : null,
  });
  return { ok: true, link, correlationId };
}

// Mevcut (daha önce şifresiz oluşturulmuş veya şifresi kaybolmuş) bir
// personel hesabına, e-posta/link'e hiç bağımlı kalmadan doğrudan bir şifre
// atar — createStaffAccountHandler'daki geçici şifre mekanizmasının sonradan
// da uygulanabilir hâli. Admin kendi şifresini verirse onu kullanır,
// vermezse rastgele bir tane üretip döndürür.
export async function setStaffPasswordHandler(request: CallableRequest<Json>) {
  const actor = await loadStaffContext(request);
  assertStaffManagementPermission(actor, 'staff.create');
  const staffId = String(request.data?.staffId ?? '').trim();
  const reason = requireReason(request.data ?? {});
  if (!staffId) throw new HttpsError('invalid-argument', 'Personel kimliği zorunludur.');
  const target = await getStaffOrThrow(staffId);
  assertSandboxIsolation(actor, target.data);
  const adminPassword = String(request.data?.password ?? '').trim();
  if (adminPassword && adminPassword.length < 8) {
    throw new HttpsError('invalid-argument', 'Şifre en az 8 karakter olmalıdır.');
  }
  const password = adminPassword || randomUUID().replace(/-/g, '').slice(0, 16);
  await auth().updateUser(staffId, { password });
  const correlationId = randomUUID();
  const isTestData = target.data.isTestData === true;
  await writeStaffAudit({
    actorUid: actor.uid,
    action: 'staff.password_set',
    targetId: staffId,
    before: null,
    after: null,
    reason,
    correlationId,
    environment: isTestData ? 'sandbox' : 'live',
    isTestData,
    testRunId: isTestData ? String(target.data.testRunId ?? '') : null,
  });
  return { ok: true, password, correlationId };
}

export const ensureProtectedSuperAdmin = onCall({ enforceAppCheck: true }, ensureProtectedSuperAdminHandler);
export const getAdminStaffList = onCall({ enforceAppCheck: true }, getAdminStaffListHandler);
export const getAdminStaffDetail = onCall({ enforceAppCheck: true }, getAdminStaffDetailHandler);
export const createStaffAccount = onCall({ enforceAppCheck: true }, createStaffAccountHandler);
export const updateStaffProfile = onCall({ enforceAppCheck: true }, updateStaffProfileHandler);
export const updateStaffPermissions = onCall({ enforceAppCheck: true }, updateStaffPermissionsHandler);
export const suspendStaffAccount = onCall({ enforceAppCheck: true }, suspendStaffAccountHandler);
export const reactivateStaffAccount = onCall({ enforceAppCheck: true }, reactivateStaffAccountHandler);
export const terminateStaffAccount = onCall({ enforceAppCheck: true }, terminateStaffAccountHandler);
export const revokeStaffSessions = onCall({ enforceAppCheck: true }, revokeStaffSessionsHandler);
export const generateStaffPasswordResetLink = onCall({ enforceAppCheck: true }, generateStaffPasswordResetLinkHandler);
export const setStaffPassword = onCall({ enforceAppCheck: true }, setStaffPasswordHandler);
