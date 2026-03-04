import {
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    orderBy,
    limit,
    onSnapshot,
    serverTimestamp,
    Timestamp,
    addDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { UserModel, Category, JobModel, OfferModel, ChatModel, MessageModel, AddressModel } from './types';

// ============ Categories ============
export const getCategories = async (): Promise<Category[]> => {
    const snapshot = await getDocs(collection(db, 'categories'));
    return snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
    } as Category));
};

// ============ Users ============
export const getUser = async (uid: string): Promise<UserModel | null> => {
    const docRef = doc(db, 'users', uid);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) return null;

    const data = docSnap.data();
    return {
        ...data,
        uid: docSnap.id,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate(),
    } as UserModel;
};

export const updateUser = async (uid: string, data: Partial<UserModel>): Promise<void> => {
    await updateDoc(doc(db, 'users', uid), {
        ...data,
        updatedAt: serverTimestamp(),
    });
};

export const getProviders = async (categoryId?: string, city?: string): Promise<UserModel[]> => {
    let q = query(
        collection(db, 'users'),
        where('userType', '==', 'provider')
    );

    const snapshot = await getDocs(q);
    let providers = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            uid: doc.id,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate(),
        } as UserModel;
    });

    // Filter by category/city in memory (Firestore limitations with array-contains)
    if (categoryId) {
        providers = providers.filter(p => p.serviceCategories?.includes(categoryId));
    }
    if (city) {
        providers = providers.filter(p => p.serviceAreas?.includes(city));
    }

    return providers;
};

// ============ Jobs ============
export const createJob = async (jobData: Omit<JobModel, 'id' | 'createdAt'>): Promise<string> => {
    const docRef = await addDoc(collection(db, 'jobs'), {
        ...jobData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return docRef.id;
};

export const getCustomerJobs = async (customerId: string): Promise<JobModel[]> => {
    const q = query(
        collection(db, 'jobs'),
        where('customerId', '==', customerId),
        orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            id: doc.id,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate(),
            scheduledDate: data.scheduledDate?.toDate(),
        } as JobModel;
    });
};

export const getProviderJobs = async (providerId: string): Promise<JobModel[]> => {
    const q = query(
        collection(db, 'jobs'),
        where('assignedProviderId', '==', providerId),
        orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            id: doc.id,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate(),
            scheduledDate: data.scheduledDate?.toDate(),
        } as JobModel;
    });
};

export const getAvailableJobs = async (city?: string): Promise<JobModel[]> => {
    const q = query(
        collection(db, 'jobs'),
        where('status', '==', 'pending'),
        orderBy('createdAt', 'desc'),
        limit(50)
    );

    const snapshot = await getDocs(q);
    let jobs = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            id: doc.id,
            createdAt: data.createdAt?.toDate() || new Date(),
            updatedAt: data.updatedAt?.toDate(),
            scheduledDate: data.scheduledDate?.toDate(),
        } as JobModel;
    });

    if (city) {
        jobs = jobs.filter(j => j.address?.city === city);
    }

    return jobs;
};

export const updateJob = async (jobId: string, data: Partial<JobModel>): Promise<void> => {
    await updateDoc(doc(db, 'jobs', jobId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
};

// ============ Offers ============
export const createOffer = async (offerData: Omit<OfferModel, 'id' | 'createdAt'>): Promise<string> => {
    const docRef = await addDoc(collection(db, 'offers'), {
        ...offerData,
        createdAt: serverTimestamp(),
    });
    return docRef.id;
};

export const getJobOffers = async (jobId: string): Promise<OfferModel[]> => {
    const q = query(
        collection(db, 'offers'),
        where('jobId', '==', jobId),
        orderBy('createdAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            id: doc.id,
            createdAt: data.createdAt?.toDate() || new Date(),
        } as OfferModel;
    });
};

export const updateOffer = async (offerId: string, data: Partial<OfferModel>): Promise<void> => {
    await updateDoc(doc(db, 'offers', offerId), data);
};

// ============ Chats ============
export const getChats = async (userId: string, userType: 'customer' | 'provider'): Promise<ChatModel[]> => {
    const field = userType === 'customer' ? 'customerId' : 'providerId';
    const q = query(
        collection(db, 'chats'),
        where(field, '==', userId),
        orderBy('lastMessageAt', 'desc')
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => {
        const data = doc.data();
        return {
            ...data,
            id: doc.id,
            lastMessageAt: data.lastMessageAt?.toDate(),
        } as ChatModel;
    });
};

export const subscribeToMessages = (
    chatId: string,
    callback: (messages: MessageModel[]) => void
) => {
    const q = query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc')
    );

    return onSnapshot(q, (snapshot) => {
        const messages = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                ...data,
                id: doc.id,
                createdAt: data.createdAt?.toDate() || new Date(),
            } as MessageModel;
        });
        callback(messages);
    });
};

export const sendMessage = async (chatId: string, message: Omit<MessageModel, 'id' | 'createdAt'>): Promise<void> => {
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
        ...message,
        createdAt: serverTimestamp(),
    });

    // Update chat's last message
    await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: message.content,
        lastMessageAt: serverTimestamp(),
    });
};

// ============ Favorites ============
export const addFavorite = async (userId: string, providerId: string): Promise<void> => {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    const favorites = userSnap.data()?.favoriteProviders || [];

    if (!favorites.includes(providerId)) {
        await updateDoc(userRef, {
            favoriteProviders: [...favorites, providerId],
        });
    }
};

export const removeFavorite = async (userId: string, providerId: string): Promise<void> => {
    const userRef = doc(db, 'users', userId);
    const userSnap = await getDoc(userRef);
    const favorites = userSnap.data()?.favoriteProviders || [];

    await updateDoc(userRef, {
        favoriteProviders: favorites.filter((id: string) => id !== providerId),
    });
};

export const getFavoriteProviders = async (userId: string): Promise<UserModel[]> => {
    const userSnap = await getDoc(doc(db, 'users', userId));
    const favoriteIds = userSnap.data()?.favoriteProviders || [];

    if (favoriteIds.length === 0) return [];

    const providers: UserModel[] = [];
    for (const id of favoriteIds) {
        const provider = await getUser(id);
        if (provider) providers.push(provider);
    }

    return providers;
};
