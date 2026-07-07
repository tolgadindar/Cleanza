import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, functions } from './firebaseClient';
import { httpsCallable } from 'firebase/functions';

import type {
  BalanceLedgerDto,
  JobDto,
  OfferDto,
  PaymentDto,
  PayoutRequestDto,
  ProviderBalanceDto,
  UserDto,
  ServiceTypeDto,
  LegalDocDto,
  ProviderQuestionDto,
  NotificationTemplateDto,
  PricingStatDto,
  ReviewDto,
  ChatDto,
  MessageDto,

  AdminWhitelistEntry,
  SystemSettingsDto,
} from './types';

const mapDate = (value: any) => {
  if (!value) return undefined;
  if (value.toDate) return value.toDate() as Date;
  if (value instanceof Date) return value;
  return undefined;
};

export const fetchUsers = async (): Promise<UserDto[]> => {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as UserDto[];
};

export const fetchUser = async (id: string): Promise<UserDto | null> => {
  const d = await getDoc(doc(db, 'users', id));
  return d.exists() ? ({ id: d.id, ...d.data() } as UserDto) : null;
};

export const updateUserStatus = async (id: string, status: 'active' | 'banned' | 'suspended') => {
  await updateDoc(doc(db, 'users', id), { status, statusUpdatedAt: serverTimestamp() });
};

export const fetchJobs = async (): Promise<JobDto[]> => {
  const q = query(collection(db, 'jobs'), orderBy('createdAt', 'desc'), limit(300));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return { id: d.id, ...data, createdAt: mapDate(data.createdAt) } as JobDto;
  });
};

export const fetchJob = async (id: string): Promise<JobDto | null> => {
  const d = await getDoc(doc(db, 'jobs', id));
  if (!d.exists()) return null;
  const data = d.data();
  return { id: d.id, ...data, createdAt: mapDate(data.createdAt) } as JobDto;
};

// Legal docs
export const fetchLegalDocs = async (): Promise<LegalDocDto[]> => {
  const snap = await getDocs(collection(db, 'legal_docs'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), updatedAt: mapDate((d.data() as any).updatedAt) })) as LegalDocDto[];
};

export const upsertLegalDoc = async (docInput: Partial<LegalDocDto>) => {
  const id = docInput.id || crypto.randomUUID();
  await setDoc(doc(db, 'legal_docs', id), {
    ...docInput,
    updatedAt: new Date(),
  });
  return id;
};

export const fetchOffersByJob = async (jobId: string): Promise<OfferDto[]> => {
  const q = query(
    collection(db, 'offers'),
    where('jobId', '==', jobId),
    orderBy('createdAt', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return { id: d.id, ...data, createdAt: mapDate(data.createdAt) } as OfferDto;
  });
};

export const fetchOfferAdminFinancials = async (
  offerId: string,
): Promise<Record<string, unknown> | null> => {
  const d = await getDoc(doc(db, 'offers', offerId, 'admin_financials', 'current'));
  return d.exists() ? (d.data() as Record<string, unknown>) : null;
};

export const fetchPayments = async (): Promise<PaymentDto[]> => {
  const q = query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(500));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: mapDate(data.createdAt),
      capturedAt: mapDate((data as any).capturedAt),
      updatedAt: mapDate((data as any).updatedAt),
    } as PaymentDto;
  });
};

export const fetchPayoutRequests = async (): Promise<PayoutRequestDto[]> => {
  const q = query(collection(db, 'payout_requests'), orderBy('createdAt', 'desc'), limit(500));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: mapDate((data as any).createdAt),
      approvedAt: mapDate((data as any).approvedAt),
      paidAt: mapDate((data as any).paidAt),
    } as PayoutRequestDto;
  });
};

export const updatePayoutStatus = async (
  id: string,
  status: PayoutRequestDto['status'],
  adminNote?: string,
) => {
  const updates: Record<string, any> = { status, adminNote: adminNote || '' };
  if (status === 'approved') updates.approvedAt = serverTimestamp();
  if (status === 'paid') updates.paidAt = serverTimestamp();
  await updateDoc(doc(db, 'payout_requests', id), updates);
};

export const fetchProviderBalances = async (): Promise<ProviderBalanceDto[]> => {
  const snap = await getDocs(collection(db, 'provider_balances'));
  return snap.docs.map((d) => {
    const data = d.data();
    return { providerId: d.id, ...data, updatedAt: mapDate((data as any).updatedAt) } as ProviderBalanceDto;
  });
};

export const fetchLedgerByProvider = async (providerId: string): Promise<BalanceLedgerDto[]> => {
  if (!providerId) return [];
  const q = query(
    collection(db, 'balance_ledger'),
    where('providerId', '==', providerId),
    orderBy('createdAt', 'desc'),
    limit(200),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...data,
      createdAt: mapDate((data as any).createdAt),
    } as BalanceLedgerDto;
  });
};

// Service Types (kategori > iş türü > detay) yönetimi
export const fetchServiceTypes = async (): Promise<ServiceTypeDto[]> => {
  const snap = await getDocs(collection(db, 'serviceTypes'));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      updatedAt: mapDate((data as any).updatedAt),
    } as ServiceTypeDto;
  });
};

export const upsertServiceType = async (service: Partial<ServiceTypeDto>) => {
  if (!service.id) {
    const ref = doc(collection(db, 'serviceTypes'));
    await setDoc(ref, {
      ...service,
      active: service.active ?? true,
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  const ref = doc(db, 'serviceTypes', service.id);
  await updateDoc(ref, {
    ...service,
    active: service.active ?? true,
    updatedAt: serverTimestamp(),
  });
  return service.id;
};

// Provider Questions (usta onboarding soruları)
export const fetchProviderQuestions = async (): Promise<ProviderQuestionDto[]> => {
  const q = query(collection(db, 'provider_questions'), orderBy('order', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      updatedAt: mapDate((data as any).updatedAt),
    } as ProviderQuestionDto;
  });
};

export const upsertProviderQuestion = async (question: Partial<ProviderQuestionDto>) => {
  if (!question.id) {
    const ref = doc(collection(db, 'provider_questions'));
    await setDoc(ref, {
      question: question.question,
      order: question.order ?? 0,
      active: question.active ?? true,
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  const ref = doc(db, 'provider_questions', question.id);
  await updateDoc(ref, {
    question: question.question,
    order: question.order ?? 0,
    active: question.active ?? true,
    updatedAt: serverTimestamp(),
  });
  return question.id;
};

export const deleteProviderQuestion = async (id: string) => {
  await deleteDoc(doc(db, 'provider_questions', id));
};

// Notification templates (push / in-app)
export const fetchNotificationTemplates = async (): Promise<NotificationTemplateDto[]> => {
  const q = query(collection(db, 'notification_templates'), orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      updatedAt: mapDate((data as any).updatedAt),
    } as NotificationTemplateDto;
  });
};

export const upsertNotificationTemplate = async (template: Partial<NotificationTemplateDto>) => {
  if (!template.id) {
    const ref = doc(collection(db, 'notification_templates'));
    await setDoc(ref, {
      ...template,
      channel: template.channel ?? 'push',
      active: template.active ?? true,
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  const ref = doc(db, 'notification_templates', template.id);
  await updateDoc(ref, {
    ...template,
    channel: template.channel ?? 'push',
    active: template.active ?? true,
    updatedAt: serverTimestamp(),
  });
  return template.id;
};

export const deleteNotificationTemplate = async (id: string) => {
  await deleteDoc(doc(db, 'notification_templates', id));
};

// Reviews / kalite
export const fetchReviews = async (): Promise<ReviewDto[]> => {
  const q = query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(500));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      createdAt: mapDate((data as any).createdAt),
    } as ReviewDto;
  });
};

// Admin whitelist (roles by email)
export const fetchAdminWhitelist = async (): Promise<AdminWhitelistEntry[]> => {
  const snap = await getDocs(collection(db, 'admin_whitelist'));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      email: data.email,
      roles: (data.roles as any) || [],
      updatedAt: mapDate((data as any).updatedAt),
    } as AdminWhitelistEntry;
  });
};

export const upsertAdminWhitelist = async (entry: AdminWhitelistEntry) => {
  const email = entry.email.trim().toLowerCase();
  await setDoc(doc(db, 'admin_whitelist', email), {
    email,
    roles: entry.roles,
    updatedAt: serverTimestamp(),
  });
};

export const deleteAdminWhitelist = async (email: string) => {
  await deleteDoc(doc(db, 'admin_whitelist', email.trim().toLowerCase()));
};

// Pricing stats (precomputed)
export const fetchPricingStats = async (): Promise<PricingStatDto[]> => {
  const q = query(collection(db, 'pricing_stats'), orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      updatedAt: mapDate((data as any).updatedAt),
    } as PricingStatDto;
  });
};

// Chats & Messages (destek)
export const fetchChats = async (): Promise<ChatDto[]> => {
  const q = query(collection(db, 'chats'), orderBy('lastMessageTime', 'desc'), limit(200));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      lastMessageTime: mapDate((data as any).lastMessageTime),
      createdAt: mapDate((data as any).createdAt),
    } as ChatDto;
  });
};

export const fetchMessagesByChat = async (chatId: string): Promise<MessageDto[]> => {
  if (!chatId) return [];
  const q = query(
    collection(db, 'messages'),
    where('chatId', '==', chatId),
    orderBy('timestamp', 'asc'),
    limit(200),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      text: (data as any).text || (data as any).content,
      timestamp: mapDate((data as any).timestamp),
    } as MessageDto;
  });
};

// Offers (genel liste)
export const fetchOffers = async (): Promise<OfferDto[]> => {
  const q = query(collection(db, 'offers'), orderBy('createdAt', 'desc'), limit(1000));
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      ...(data as any),
      createdAt: mapDate((data as any).createdAt),
    } as OfferDto;
  });
};

// Call-center / admin job creation
export const createJobAsAdmin = async (payload: Partial<JobDto> & { title: string }) => {
  const ref = doc(collection(db, 'jobs'));
  await setDoc(ref, {
    ...payload,
    id: ref.id,
    createdAt: serverTimestamp(),
  });
  return ref.id;
};

// System Settings (Commission, etc.)
export const fetchSystemSettings = async (): Promise<SystemSettingsDto> => {
  const d = await getDoc(doc(db, 'system_settings', 'config'));
  if (!d.exists()) {
    return { id: 'config', commissionRate: 10, currency: 'TRY' };
  }
  const data = d.data();
  return {
    id: d.id,
    ...(data as any),
    updatedAt: mapDate((data as any).updatedAt),
  } as SystemSettingsDto;
};

export const updateSystemSettings = async (settings: Partial<SystemSettingsDto>) => {
  const ref = doc(db, 'system_settings', 'config');
  await setDoc(ref, {
    ...settings,
    updatedAt: serverTimestamp(),
  }, { merge: true });
};

// Discovery Forms (Keşif Motoru)
export const fetchDiscoveryForm = async (categoryId: string): Promise<any | null> => {
  const d = await getDoc(doc(db, 'discovery_forms', categoryId));
  return d.exists() ? d.data() : null;
};

export const upsertDiscoveryForm = async (categoryId: string, data: any) => {
  // Version bumping
  const payload = {
    ...data,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'discovery_forms', categoryId), payload);
};

// ... (Append to end of file)

// Manually send notification to segment
export const sendSegmentNotification = async (payload: {
  title: string;
  body: string;
  segment?: { role?: string; city?: string };
  deeplink?: string;
}) => {
  const fn = httpsCallable(functions, 'sendNotificationToSegment');
  const result = await fn(payload);
  return result.data as { success: boolean; count: number };
};
