/**
 * Phase 20 — Server-authoritative platform messaging with moderation gate.
 */
import { randomUUID } from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  moderatePlatformText,
  type Environment,
  type ModerationAction,
} from '../ai/ai_core';
import { routeCaseQueue } from '../admin/crm_workspace';
import { assertUserRateLimit, RATE_LIMITS } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function correlationId(): string {
  return `msg_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function contentHash(): string {
  return `hash_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function requestEnvironment(request: CallableRequest): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  if (text(request.data?.testRunId)) return 'sandbox';
  return 'sandbox';
}

const EXTERNAL_LINK_PATTERN = /https?:\/\/|www\.\S+/gi;

function applyContextualModeration(
  message: string,
  base: ReturnType<typeof moderatePlatformText>,
): ReturnType<typeof moderatePlatformText> {
  if (base.action === 'create_urgent_case' || base.action === 'block_message') {
    return base;
  }
  const reasons = [...base.reasons];
  const deterministicHits = [...base.deterministicHits];
  let { riskLevel, action, redactedText } = base;

  if (EXTERNAL_LINK_PATTERN.test(message)) {
    deterministicHits.push('external_link');
    reasons.push('external_link_detected');
    riskLevel = riskLevel === 'clear' ? 'medium' : riskLevel;
    action = 'hold_for_review';
    redactedText = message.replace(EXTERNAL_LINK_PATTERN, '[link gizlendi]');
  }

  const harassment = /aptal|salak|gerizekalı|gerizekali|siktir|orospu/gi;
  if (harassment.test(message) && action === 'allow') {
    deterministicHits.push('contextual_abuse');
    reasons.push('contextual_abuse_detected');
    riskLevel = 'medium';
    action = 'hold_for_review';
  }

  return {
    ...base,
    riskLevel,
    action,
    redactedText,
    reasons,
    deterministicHits,
    requiresUrgentCase: base.requiresUrgentCase,
  };
}

function buildChatId(userA: string, userB: string): string {
  return [userA, userB].sort().join('_');
}

function turkishFeedback(action: ModerationAction): string {
  switch (action) {
    case 'block_message':
      return 'Mesajınız platform kurallarına uygun değil ve gönderilemedi.';
    case 'create_urgent_case':
      return 'Mesajınız güvenlik incelemesine alındı ve gönderilemedi.';
    case 'hold_for_review':
      return 'Mesajınız inceleme için bekletildi; karşı tarafa iletilmedi.';
    case 'redact_sensitive_part':
      return 'İletişim bilgileri gizlenerek gönderildi.';
    case 'allow_with_warning':
      return 'Mesajınız uyarı ile gönderildi.';
    default:
      return 'Mesajınız gönderildi.';
  }
}

function deliveredText(action: ModerationAction, original: string, redacted: string): string | null {
  if (action === 'block_message' || action === 'create_urgent_case' || action === 'hold_for_review') {
    return null;
  }
  if (action === 'redact_sensitive_part') return redacted;
  return original;
}

function moderationState(action: ModerationAction): string {
  switch (action) {
    case 'allow':
    case 'allow_with_warning':
      return 'visible';
    case 'redact_sensitive_part':
      return 'redacted';
    case 'hold_for_review':
      return 'held';
    case 'block_message':
    case 'create_urgent_case':
      return 'blocked';
    default:
      return 'held';
  }
}

export async function writeModerationEvent(params: {
  actorId: string;
  sourceType: string;
  sourceId: string;
  mod: ReturnType<typeof moderatePlatformText>;
  environment: Environment;
  testRunId?: string;
  correlation: string;
}): Promise<string> {
  const ref = db().collection('ai_moderation_events').doc();
  await ref.set({
    eventId: ref.id,
    actorId: params.actorId,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    originalReferenceHash: contentHash(),
    riskLevel: params.mod.riskLevel,
    action: params.mod.action,
    reasons: params.mod.reasons,
    deterministicHits: params.mod.deterministicHits,
    redactedPreview: params.mod.redactedText.slice(0, 280),
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: params.testRunId ?? null,
    immutable: true,
    correlationId: params.correlation,
    createdAt: FieldValue.serverTimestamp(),
  });
  return ref.id;
}

export async function writeUrgentWorkflow(params: {
  moderationEventId: string;
  actorId: string;
  environment: Environment;
  testRunId?: string;
  correlation: string;
  sourceType: string;
  preview: string;
}): Promise<void> {
  await db().collection('ai_risk_events').doc().set({
    riskType: 'threat',
    severity: 'critical',
    sourceModerationId: params.moderationEventId,
    actorId: params.actorId,
    status: 'open',
    workflowType: 'urgent_crm_security',
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: params.testRunId ?? null,
    correlationId: params.correlation,
    createdAt: FieldValue.serverTimestamp(),
  });
  const queue = routeCaseQueue('security_threat', 'urgent');
  await db().collection('crm_cases').add({
    caseType: 'security_threat',
    priority: 'urgent',
    status: 'open',
    subject: `Güvenlik incelemesi: ${params.sourceType}`,
    description: [
      `Kaynak: ${params.sourceType}`,
      `Aktör: ${params.actorId}`,
      `Moderasyon kaydı: ${params.moderationEventId}`,
      '',
      `Tetikleyen metin (redakte): ${params.preview || '—'}`,
    ].join('\n'),
    assignedTeam: queue,
    queue,
    tags: ['security_threat', `source:${params.sourceType}`],
    sourceModerationId: params.moderationEventId,
    actorId: params.actorId,
    environment: params.environment,
    isTestData: params.environment === 'sandbox',
    testRunId: params.testRunId ?? null,
    correlationId: params.correlation,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
}

export async function sendPlatformMessageHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'sendPlatformMessage');
  const senderId = text(request.auth?.uid);
  if (!senderId) throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');

  await assertUserRateLimit({
    subjectId: senderId,
    action: 'sendPlatformMessage',
    ...RATE_LIMITS.sendPlatformMessage,
  });

  const receiverId = text(request.data?.receiverId);
  const rawText = text(request.data?.text);
  const jobId = text(request.data?.jobId) || null;
  const senderName = text(request.data?.senderName) || null;
  const receiverName = text(request.data?.receiverName) || null;
  if (!receiverId) throw new HttpsError('invalid-argument', 'Alıcı gerekli.');
  if (!rawText) throw new HttpsError('invalid-argument', 'Mesaj metni gerekli.');
  if (receiverId === senderId) {
    throw new HttpsError('invalid-argument', 'Kendinize mesaj gönderemezsiniz.');
  }

  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || undefined;
  const correlation = correlationId();
  const chatId = buildChatId(senderId, receiverId);

  if (await isBlocked(senderId, receiverId)) {
    throw new HttpsError(
      'failed-precondition',
      'Bu kullanıcıyla mesajlaşma engellenmiş durumda.',
      { reasonCode: 'participant_blocked' },
    );
  }

  const deterministic = moderatePlatformText(rawText);
  const mod = applyContextualModeration(rawText, deterministic);
  const moderationEventId = await writeModerationEvent({
    actorId: senderId,
    sourceType: 'platform_chat',
    sourceId: chatId,
    mod,
    environment,
    testRunId,
    correlation,
  });

  if (mod.requiresUrgentCase) {
    await writeUrgentWorkflow({
      moderationEventId,
      actorId: senderId,
      environment,
      testRunId,
      correlation,
      sourceType: 'platform_chat',
      preview: mod.redactedText.slice(0, 280),
    });
  }

  const deliverable = deliveredText(mod.action, rawText, mod.redactedText);
  const state = moderationState(mod.action);
  let messageId: string | null = null;

  if (deliverable != null) {
    const messageRef = db().collection('messages').doc();
    messageId = messageRef.id;
    await messageRef.set({
      chatId,
      senderId,
      receiverId,
      text: deliverable,
      originalTextHash: contentHash(),
      timestamp: FieldValue.serverTimestamp(),
      isRead: false,
      jobId,
      moderationState: state,
      moderationEventId,
      moderationAction: mod.action,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: testRunId ?? null,
      correlationId: correlation,
    });

    const chatUpdate: Record<string, unknown> = {
      participants: [senderId, receiverId],
      lastMessage: deliverable,
      lastMessageTime: FieldValue.serverTimestamp(),
      lastMessageSenderId: senderId,
      jobId,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (senderName || receiverName) {
      chatUpdate.participantNames = {
        ...(senderName ? { [senderId]: senderName } : {}),
        ...(receiverName ? { [receiverId]: receiverName } : {}),
      };
    }
    await db().collection('chats').doc(chatId).set(chatUpdate, { merge: true });
  } else {
    const heldRef = db().collection('message_moderation_holds').doc();
    await heldRef.set({
      holdId: heldRef.id,
      chatId,
      senderId,
      receiverId,
      originalTextHash: contentHash(),
      moderationEventId,
      moderationAction: mod.action,
      moderationState: state,
      jobId,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: testRunId ?? null,
      correlationId: correlation,
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  const delivered = deliverable != null;
  return {
    ok: delivered,
    delivered,
    messageId,
    moderationEventId,
    moderationAction: mod.action,
    moderationState: state,
    userMessage: turkishFeedback(mod.action),
    correlationId: correlation,
  };
}

async function isBlocked(senderId: string, receiverId: string): Promise<boolean> {
  const chatId = buildChatId(senderId, receiverId);
  const snap = await db().collection('platform_message_blocks').doc(chatId).get();
  if (!snap.exists) return false;
  const data = snap.data() ?? {};
  const blockedBy = text(data.blockedBy);
  const blockedUser = text(data.blockedUser);
  return (
    (blockedBy === receiverId && blockedUser === senderId) ||
    (blockedBy === senderId && blockedUser === receiverId)
  );
}

export async function reportPlatformMessageHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'reportPlatformMessage');
  const reporterId = text(request.auth?.uid);
  if (!reporterId) throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');

  await assertUserRateLimit({
    subjectId: reporterId,
    action: 'reportPlatformMessage',
    ...RATE_LIMITS.reportPlatformMessage,
  });

  const messageId = text(request.data?.messageId);
  const reason = text(request.data?.reason) || 'unspecified';
  const severity = text(request.data?.severity) || 'medium';
  if (!messageId) throw new HttpsError('invalid-argument', 'Mesaj kimliği gerekli.');

  const msgSnap = await db().collection('messages').doc(messageId).get();
  if (!msgSnap.exists) throw new HttpsError('not-found', 'Mesaj bulunamadı.');
  const msg = msgSnap.data() ?? {};
  if (msg.senderId !== reporterId && msg.receiverId !== reporterId) {
    throw new HttpsError('permission-denied', 'Bu mesajı bildiremezsiniz.');
  }

  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId) || undefined;
  const reportRef = db().collection('message_reports').doc();
  await reportRef.set({
    reportId: reportRef.id,
    messageId,
    reporterId,
    reportedUserId: msg.senderId === reporterId ? msg.receiverId : msg.senderId,
    reason,
    severity,
    chatId: text(msg.chatId),
    jobId: msg.jobId ?? null,
    environment,
    isTestData: environment === 'sandbox',
    testRunId: testRunId ?? null,
    status: 'open',
    createdAt: FieldValue.serverTimestamp(),
    correlationId: correlationId(),
  });

  if (severity === 'high' || severity === 'critical') {
    await db().collection('crm_cases').add({
      caseType: 'message_abuse',
      priority: severity === 'critical' ? 'urgent' : 'high',
      status: 'open',
      sourceReportId: reportRef.id,
      messageId,
      reporterId,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: testRunId ?? null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return { ok: true, reportId: reportRef.id };
}

export async function blockPlatformParticipantHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'blockPlatformParticipant');
  const blockerId = text(request.auth?.uid);
  if (!blockerId) throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');

  await assertUserRateLimit({
    subjectId: blockerId,
    action: 'blockPlatformParticipant',
    ...RATE_LIMITS.blockPlatformParticipant,
  });

  const blockedUserId = text(request.data?.blockedUserId);
  if (!blockedUserId) throw new HttpsError('invalid-argument', 'Engellenecek kullanıcı gerekli.');
  if (blockedUserId === blockerId) {
    throw new HttpsError('invalid-argument', 'Kendinizi engelleyemezsiniz.');
  }

  const chatId = buildChatId(blockerId, blockedUserId);
  await db().collection('platform_message_blocks').doc(chatId).set({
    chatId,
    blockedBy: blockerId,
    blockedUser: blockedUserId,
    createdAt: FieldValue.serverTimestamp(),
    active: true,
  }, { merge: true });

  return { ok: true, chatId };
}

export async function getPlatformUnreadCountHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'getPlatformUnreadCount');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');

  const snap = await db().collection('messages')
    .where('receiverId', '==', uid)
    .where('isRead', '==', false)
    .limit(500)
    .get();

  const byChat: Record<string, number> = {};
  for (const doc of snap.docs) {
    const chatId = text(doc.data().chatId) || 'unknown';
    byChat[chatId] = (byChat[chatId] ?? 0) + 1;
  }
  return { ok: true, totalUnread: snap.size, byChat };
}

export async function markPlatformMessagesReadHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'markPlatformMessagesRead');
  const readerId = text(request.auth?.uid);
  if (!readerId) throw new HttpsError('unauthenticated', 'Giriş yapmanız gerekiyor.');

  const otherUserId = text(request.data?.otherUserId);
  if (!otherUserId) throw new HttpsError('invalid-argument', 'Karşı kullanıcı gerekli.');

  const chatId = buildChatId(readerId, otherUserId);
  const snap = await db().collection('messages')
    .where('chatId', '==', chatId)
    .where('receiverId', '==', readerId)
    .where('isRead', '==', false)
    .limit(200)
    .get();

  if (snap.empty) return { ok: true, updated: 0 };

  const batch = db().batch();
  for (const doc of snap.docs) {
    batch.update(doc.ref, { isRead: true, readAt: FieldValue.serverTimestamp() });
  }
  await batch.commit();
  return { ok: true, updated: snap.size };
}

export const sendPlatformMessage = onCall({ region: 'us-central1' }, sendPlatformMessageHandler);
export const markPlatformMessagesRead = onCall({ region: 'us-central1' }, markPlatformMessagesReadHandler);
export const reportPlatformMessage = onCall({ region: 'us-central1' }, reportPlatformMessageHandler);
export const blockPlatformParticipant = onCall({ region: 'us-central1' }, blockPlatformParticipantHandler);
export const getPlatformUnreadCount = onCall({ region: 'us-central1' }, getPlatformUnreadCountHandler);
