export type UserDto = {
  id: string;
  displayName?: string;
  email?: string;
  userType?: 'customer' | 'provider';
  city?: string;
  district?: string;
  serviceCategories?: string[];
  serviceAreas?: string[];
  iban?: string;
  isTaxPayer?: boolean;
  companyName?: string;
  taxNumber?: string;
  taxOffice?: string;
  identityNumber?: string;
  rating?: number;
  totalJobs?: number;
  phoneNumber?: string;
  status?: 'active' | 'banned' | 'suspended';
  reportsCount?: number;
  providerQuestionAnswers?: string[];
  isTestAccount?: boolean;
  createdFor?: string;
  providerStatus?: string;
  isProviderApproved?: boolean;
  isDiscoveryProvider?: boolean;
  roles?: string[];
};

export type JobDto = {
  id: string;
  title?: string;
  description?: string;
  customerId?: string;
  providerId?: string;
  status?: string;
  category?: string;
  subCategory?: string;
  city?: string;
  district?: string;
  coordinates?: { lat: number; lng: number };
  address?: string;
  createdAt?: Date;
  paymentStatus?: string;
  price?: number;
  isProject?: boolean;
  requiredCrew?: number;
  createdByAdminId?: string;
  impersonatedProviderId?: string;
  physicalDiscoveryRequested?: boolean;
  isTestAccount?: boolean;
  createdFor?: string;
  acceptedProviderId?: string;
  isMockPayment?: boolean;
  paymentReleaseStatus?: string;
  payoutStatus?: string;
  completedAt?: Date;
  workflow?: {
    otpRequired?: boolean;
    otpConfirmed?: boolean;
    testOtp?: string;
    otpPendingAt?: Date;
    providerCompletedAt?: Date;
    customerOtpConfirmedAt?: Date;
    completedAt?: Date;
  };
};

export type OfferDto = {
  id: string;
  jobId: string;
  providerId: string;
  price: number;
  status: string;
  note?: string;
  createdAt?: Date;
};

export type CancelReasonStat = {
  reason: string;
  count: number;
};

export type AdminWhitelistEntry = {
  email: string;
  roles: ('admin' | 'moderator' | 'support')[];
  updatedAt?: Date;
};

export type PaymentDto = {
  id: string;
  jobId?: string;
  providerId?: string;
  customerId?: string;
  amount?: number;
  fee?: number;
  netAmount?: number;
  currency?: string;
  iyzicoPaymentId?: string;
  status?: string;
  method?: string;
  createdAt?: Date;
  capturedAt?: Date;
  updatedAt?: Date;
};

export type PayoutRequestDto = {
  id: string;
  providerId: string;
  iban?: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  createdAt?: Date;
  approvedAt?: Date;
  paidAt?: Date;
  adminNote?: string;
  adminUserId?: string;
};

export type ProviderBalanceDto = {
  providerId: string;
  available?: number;
  pendingPayout?: number;
  totalEarned?: number;
  updatedAt?: Date;
};

export type BalanceLedgerDto = {
  id: string;
  providerId: string;
  type: 'payment_capture' | 'fee' | 'payout_request' | 'payout_paid' | 'adjustment';
  amount: number;
  currency?: string;
  jobId?: string;
  paymentId?: string;
  payoutRequestId?: string;
  note?: string;
  createdAt?: Date;
};

export type ServiceTypeDto = {
  id: string;
  name: string;
  layers: {
    name: string;
    details: string[];
  }[];
  unitPrice?: number;
  extraPerRoom?: number;
  active?: boolean;
  updatedAt?: Date;
};

export type LegalDocDto = {
  id: string;
  title: string;
  category: 'contract' | 'kvkk' | 'mesafeli' | 'faq';
  content: string;
  updatedAt?: Date;
  active?: boolean;
};

export type ProviderQuestionDto = {
  id: string;
  question: string;
  order?: number;
  active?: boolean;
  updatedAt?: Date;
};

export type NotificationTemplateDto = {
  id: string;
  title: string;
  body: string;
  channel: 'push' | 'in-app' | 'both';
  segment?: {
    role?: 'all' | 'customer' | 'provider';
    city?: string;
  };
  deeplink?: string;
  active?: boolean;
  updatedAt?: Date;
};

export type PricingStatDto = {
  id: string;
  category: string;
  city?: string;
  windowDays?: number;
  sampleSize?: number;
  median?: number;
  p25?: number;
  p75?: number;
  avg?: number;
  updatedAt?: Date;
};

export type ReviewDto = {
  id: string;
  jobId?: string;
  providerId?: string;
  customerId?: string;
  rating?: number;
  comment?: string;
  createdAt?: Date;
};

export type ChatDto = {
  id: string;
  participants?: string[];
  lastMessage?: string;
  lastMessageTime?: Date;
  createdAt?: Date;
};

export type MessageDto = {
  id: string;
  chatId: string;
  senderId?: string;
  receiverId?: string;
  text?: string;
  timestamp?: Date;
  isRead?: boolean;
};

export type SupportMetricsDto = {
  totalChats: number;
  totalMessages: number;
  medianFirstResponseMins?: number;
  medianDurationMins?: number;
  p90FirstResponseMins?: number;
  p90DurationMins?: number;
  unreadIncoming?: number;
  outOfSlaFirst?: number;
  outOfSlaDuration?: number;
};

export type SystemSettingsDto = {
  id: string; // usually 'config'
  commissionRate?: number;
  currency?: string;
  maintenanceMode?: boolean;
  commissionRanges?: {
    min: number;
    max: number;
    fee: number;
    percent?: number;
  }[];
  locationRates?: Record<string, number>;
  minWithdrawLimit?: number;
  updatedAt?: Date;
};
