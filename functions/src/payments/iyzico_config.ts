import { HttpsError } from 'firebase-functions/v2/https';

export type IyzicoConfig = {
  apiKey: string;
  secretKey: string;
  baseUrl: string;
  callbackUrl: string;
};

/**
 * Reads iyzico credentials from environment / Firebase secrets only.
 * TODO: Set via `firebase functions:secrets:set` — never commit real values.
 */
export function readIyzicoConfig(): IyzicoConfig {
  return {
    apiKey: process.env.IYZICO_API_KEY ?? '',
    secretKey: process.env.IYZICO_SECRET_KEY ?? '',
    baseUrl:
      process.env.IYZICO_BASE_URL ?? 'https://sandbox-api.iyzipay.com',
    callbackUrl: process.env.IYZICO_CALLBACK_URL ?? '',
  };
}

export function assertIyzicoConfigured(config: IyzicoConfig): void {
  if (!config.apiKey || !config.secretKey || !config.callbackUrl) {
    throw new HttpsError(
      'failed-precondition',
      'Ödeme servisi henüz yapılandırılmadı.',
    );
  }
}
