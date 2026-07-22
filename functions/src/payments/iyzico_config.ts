import { HttpsError } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';

export const IYZICO_API_KEY = defineSecret('IYZICO_API_KEY');
export const IYZICO_SECRET_KEY = defineSecret('IYZICO_SECRET_KEY');
export const IYZICO_BASE_URL = defineString('IYZICO_BASE_URL', {
  default: 'https://sandbox-api.iyzipay.com',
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
  environment: 'sandbox';
};

/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * TODO: Set via `firebase functions:secrets:set` — never commit real values.
 */
export function readIyzicoConfig(): IyzicoConfig {
  return {
    apiKey: IYZICO_API_KEY.value(),
    secretKey: IYZICO_SECRET_KEY.value(),
    baseUrl: IYZICO_BASE_URL.value(),
    callbackUrl: IYZICO_CALLBACK_URL.value(),
    environment: 'sandbox',
  };
}

export function assertIyzicoConfigured(config: IyzicoConfig): void {
  if (
    !config.apiKey ||
    !config.secretKey ||
    !config.callbackUrl ||
    config.baseUrl !== 'https://sandbox-api.iyzipay.com' ||
    IYZICO_ENVIRONMENT.value() !== 'sandbox'
  ) {
    throw new HttpsError(
      'failed-precondition',
      'Ödeme servisi henüz yapılandırılmadı.',
    );
  }
}
