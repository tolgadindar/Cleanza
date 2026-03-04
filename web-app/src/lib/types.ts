// User types matching Flutter app models
export interface UserModel {
    uid: string;
    email: string;
    phoneNumber?: string;
    displayName?: string;
    photoUrl?: string;
    userType: 'customer' | 'provider';
    createdAt: Date;
    updatedAt?: Date;

    // Provider-specific fields
    profession?: string;
    bio?: string;
    rating?: number;
    totalJobs?: number;
    serviceCategories?: string[];
    subSkills?: string[];
    serviceAreas?: string[];
    tier?: string;
    minJobPrice?: number;
    performanceScore?: number;
    avgResponseMinutes?: number;
    workHours?: string;
    address?: string;
    location?: { lat: number; lng: number };
    iban?: string;
    isTaxPayer?: boolean;
    taxNumber?: string;
    taxOffice?: string;
    companyName?: string;
    identityNumber?: string;

    // Customer-specific fields
    city?: string;
    district?: string;
    favoriteProviders?: string[];
    savedAddresses?: AddressModel[];
}

export interface AddressModel {
    id?: string;
    title: string;
    city: string;
    district: string;
    neighborhood?: string;
    street?: string;
    buildingNo?: string;
    apartmentNo?: string;
    postalCode?: string;
    fullAddress: string;
    isDefault?: boolean;
}

export interface Category {
    id: string;
    name: string;
    icon: string;
    description?: string;
    subServices?: string[];
}

export interface JobModel {
    id: string;
    customerId: string;
    customerName?: string;
    categoryId: string;
    categoryName: string;
    subService?: string;
    description: string;
    address: AddressModel;
    scheduledDate?: Date;
    materialIncluded: boolean;
    photos?: string[];
    status: 'pending' | 'active' | 'in_progress' | 'completed' | 'cancelled';
    paymentStatus: 'odeme_alinmadi' | 'odeme_alindi' | 'iade_edildi';
    createdAt: Date;
    updatedAt?: Date;
    assignedProviderId?: string;
    assignedProviderName?: string;
    price?: number;
    offers?: OfferModel[];
    isEmergency?: boolean;
}

export interface OfferModel {
    id: string;
    jobId: string;
    providerId: string;
    providerName: string;
    providerPhoto?: string;
    price: number;
    description?: string;
    estimatedDuration?: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: Date;
}

export interface MessageModel {
    id: string;
    chatId: string;
    senderId: string;
    senderName: string;
    content: string;
    type: 'text' | 'image' | 'system';
    createdAt: Date;
    isRead: boolean;
}

export interface ChatModel {
    id: string;
    jobId: string;
    customerId: string;
    providerId: string;
    customerName: string;
    providerName: string;
    lastMessage?: string;
    lastMessageAt?: Date;
    unreadCount: number;
}

export interface ReviewModel {
    id: string;
    jobId: string;
    reviewerId: string;
    reviewerName: string;
    providerId: string;
    rating: number;
    comment: string;
    createdAt: Date;
}
