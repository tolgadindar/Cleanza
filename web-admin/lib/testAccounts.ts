/** Test account emails for local archaeology only — password must come from env, never hardcoded. */
export const TEST_CREATED_FOR = 'cleanza_simple_test';

export const TEST_ACCOUNT_EMAILS = [
  'customer.test@cleanza.com.tr',
  'provider.test@cleanza.com.tr',
  'discovery.test@cleanza.com.tr',
] as const;

export const TEST_MATRIX_ITEMS = [
  {
    key: 'customer_job_create',
    label: 'Müşteri iş açma testi',
    hint: 'customer.test@cleanza.com.tr ile Elektrik / İzmir Konak Akıncı işi açılabilmeli.',
  },
  {
    key: 'approved_provider_offer',
    label: 'Normal usta teklif testi',
    hint: 'provider.test@cleanza.com.tr açık Elektrik işine teklif verip güncelleyebilmeli.',
  },
  {
    key: 'discovery_tadilat',
    label: 'Keşif ustası tadilat testi',
    hint: 'discovery.test@cleanza.com.tr Tadilat keşif işlerini görebilmeli.',
  },
] as const;

export type SeedDocStatus = 'ok' | 'missing' | 'error' | 'n/a';

export type SeedAccountVerification = {
  auth: SeedDocStatus;
  authError?: string;
  usersDoc: SeedDocStatus;
  usersDocError?: string;
  providerDoc: SeedDocStatus;
  providerDocError?: string;
  autoLogin: SeedDocStatus;
  autoLoginError?: string;
  /** @deprecated use autoLogin */
  loginToken?: SeedDocStatus;
  /** @deprecated use autoLoginError */
  loginTokenError?: string;
  finalStatus: 'Çalışır' | 'Eksik';
};

export type SeedAccountResult = {
  key: string;
  email: string;
  uid: string;
  authAction: string;
  userAction: string;
  providerAction: string | null;
  authStatus?: SeedDocStatus;
  userDocStatus?: SeedDocStatus;
  providerDocStatus?: SeedDocStatus;
  autoLoginStatus?: SeedDocStatus;
  /** @deprecated use autoLoginStatus */
  tokenStatus?: SeedDocStatus;
  errorMessage?: string;
  verification: SeedAccountVerification;
};
