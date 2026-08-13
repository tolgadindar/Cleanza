import { HttpsError } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';

export const IYZICO_SANDBOX_BASE_URL = 'https://sandbox-api.iyzipay.com';
export const IYZICO_LIVE_BASE_URL = 'https://api.iyzipay.com';

export const IYZICO_API_KEY = defineSecret('IYZICO_API_KEY');
export const IYZICO_SECRET_KEY = defineSecret('IYZICO_SECRET_KEY');
export const IYZICO_BASE_URL = defineString('IYZICO_BASE_URL', {
  default: IYZICO_SANDBOX_BASE_URL,
});
export const IYZICO_ENVIRONMENT = defineString('IYZICO_ENVIRONMENT', {
  default: 'sandbox',
});
export const IYZICO_CALLBACK_URL = defineString('IYZICO_CALLBACK_URL', {
  default: 'https://us-central1-cleanza-d4662.cloudfunctions.net/iyzicoPaymentCallback',
});

export type IyzicoConfig = {
  apiKey: string;
  secretKey: string;
  baseUrl: string;
  callbackUrl: string;
  environment: 'sandbox' | 'live';
};

export function assertIyzicoEnvironmentForRecord(
  config: IyzicoConfig,
  isTestData: boolean,
  recordEnvironment?: unknown,
): 'sandbox' | 'live' {
  const expected = isTestData ? 'sandbox' : 'live';
  if (config.environment !== expected) {
    throw new HttpsError(
      'failed-precondition',
      isTestData
        ? 'Sandbox ödeme ortamı kullanıma hazır değil.'
        : 'Canlı ödeme ortamı kullanıma hazır değil.',
    );
  }
  const stored = String(recordEnvironment ?? '').trim();
  if (stored && stored !== expected) {
    throw new HttpsError(
      'failed-precondition',
      'Ödeme ortamı doğrulanamadı.',
    );
  }
  return expected;
}

/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * Set via `firebase functions:secrets:set` — never commit real values.
 * Defaults to sandbox; going live requires deliberately setting both
 * IYZICO_ENVIRONMENT=live and IYZICO_BASE_URL to the live endpoint (see
 * assertIyzicoConfigured — a mismatched pair is rejected, not silently
 * accepted).
 */
export function readIyzicoConfig(): IyzicoConfig {
  return {
    apiKey: IYZICO_API_KEY.value(),
    secretKey: IYZICO_SECRET_KEY.value(),
    baseUrl: IYZICO_BASE_URL.value(),
    callbackUrl: IYZICO_CALLBACK_URL.value(),
    environment: IYZICO_ENVIRONMENT.value() === 'live' ? 'live' : 'sandbox',
  };
}

export function assertIyzicoConfigured(config: IyzicoConfig): void {
  const validSandbox =
    config.baseUrl === IYZICO_SANDBOX_BASE_URL && config.environment === 'sandbox';
  const validLive =
    config.baseUrl === IYZICO_LIVE_BASE_URL && config.environment === 'live';
  if (
    !config.apiKey ||
    !config.secretKey ||
    !config.callbackUrl ||
    (!validSandbox && !validLive)
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Ödeme servisi henüz yapılandırılmadı.',
    );
  }
}
