import { addDoc, collection, doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebaseClient';
import type { JobDto } from './types';

export const fetchJob = async (jobId: string): Promise<JobDto | null> => {
  const d = await getDoc(doc(db, 'jobs', jobId));
  if (!d.exists()) return null;
  const data = d.data();
  return { id: d.id, ...data, createdAt: data.createdAt?.toDate?.() } as JobDto;
};

export const acceptJobAsProvider = async (jobId: string, price?: number, note?: string) => {
  const current = auth.currentUser;
  if (!current) throw new Error('Giriş gerekli');

  // Teklif kaydı oluştur (pending)
  await addDoc(collection(db, 'offers'), {
    jobId,
    providerId: current.uid,
    price: price ?? 0,
    note: note ?? null,
    status: 'pending',
    createdAt: serverTimestamp(),
  });

  // İşe atama yap (providerId ve escrow stage)
  await updateDoc(doc(db, 'jobs', jobId), {
    providerId: current.uid,
    status: 'active',
    paymentStage: 'cleanzaEscrow',
    paymentStatus: 'odemeAlinmadi',
    updatedAt: serverTimestamp(),
  });
};

export const markJobFinished = async (jobId: string) => {
  await updateDoc(doc(db, 'jobs', jobId), {
    status: 'completed',
    paymentStage: 'releaseable',
    updatedAt: serverTimestamp(),
  });
};
