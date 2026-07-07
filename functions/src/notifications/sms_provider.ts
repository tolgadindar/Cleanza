export type SmsSendResult = {
  status: 'sent' | 'failed' | 'config_missing' | 'skipped';
  errorCode?: string;
  errorMessage?: string;
  reason?: string;
  providerMessage?: string;
};

type SmsConfig = {
  provider: string;
  apiKey: string;
  apiSecret: string;
  sender: string;
};

function isDisabledOrMissing(value: string | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized === 'disabled' ||
    normalized === 'false' ||
    normalized === 'none' ||
    normalized === 'null'
  );
}

function readSmsConfig(): SmsConfig | null {
  const provider = (process.env.SMS_PROVIDER ?? '').trim();
  const apiKey = (process.env.SMS_API_KEY ?? '').trim();
  const apiSecret = (process.env.SMS_API_SECRET ?? '').trim();
  const sender = (process.env.SMS_SENDER ?? '').trim();

  if (
    isDisabledOrMissing(provider) ||
    isDisabledOrMissing(apiKey) ||
    isDisabledOrMissing(apiSecret) ||
    isDisabledOrMissing(sender)
  ) {
    return null;
  }

  return { provider, apiKey, apiSecret, sender };
}

const SMS_NOT_CONFIGURED: SmsSendResult = {
  status: 'config_missing',
  errorCode: 'sms_provider_not_configured',
  reason: 'sms_provider_not_configured',
  errorMessage: 'SMS provider not configured',
  providerMessage: 'SMS provider not configured',
};

export async function sendSmsNotification(params: {
  toPhone: string;
  message: string;
}): Promise<SmsSendResult> {
  console.log('NOTIFICATION_SMS_SEND_STARTED', {
    toPhone: params.toPhone.replace(/\d(?=\d{4})/g, '*'),
  });

  const config = readSmsConfig();
  if (!config) {
    console.log('NOTIFICATION_CONFIG_MISSING', {
      channel: 'sms',
      reason: 'sms_provider_not_configured',
    });
    return SMS_NOT_CONFIGURED;
  }

  // Real HTTP adapters are not connected yet — treat as not configured, not failed.
  console.log('NOTIFICATION_CONFIG_MISSING', {
    channel: 'sms',
    reason: 'sms_provider_not_configured',
    provider: config.provider,
  });
  return SMS_NOT_CONFIGURED;
}

export function isSmsConfigured(): boolean {
  return readSmsConfig() != null;
}
