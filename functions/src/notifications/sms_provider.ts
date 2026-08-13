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

/** Sends a one-time password through Netgsm's current REST v2 API. */
async function sendViaNetgsm(config: SmsConfig, toPhone: string, message: string): Promise<SmsSendResult> {
  const gsmno = toPhone.replace(/^\+?90/, '');
  const authorization = Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64');

  let responseText: string;
  try {
    const response = await fetch('https://api.netgsm.com.tr/sms/rest/v2/otp', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authorization}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        msgheader: config.sender,
        msg: message,
        no: gsmno,
      }),
    });
    responseText = (await response.text()).trim();
  } catch (error) {
    return {
      status: 'failed',
      errorCode: 'netgsm_network_error',
      errorMessage: error instanceof Error ? error.message : 'Netgsm ağ hatası',
    };
  }

  let code = '';
  try {
    const parsed = JSON.parse(responseText) as { code?: string | number };
    code = String(parsed.code ?? '');
  } catch {
    code = responseText.split(/\s+/)[0] ?? '';
  }
  if (code === '00' || code === '01' || code === '02') {
    return { status: 'sent', providerMessage: responseText };
  }
  return {
    status: 'failed',
    errorCode: `netgsm_${code || 'unknown'}`,
    errorMessage: `Netgsm SMS gönderimi reddedildi (kod: ${code || 'bilinmiyor'})`,
    providerMessage: responseText,
  };
}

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

  if (config.provider.toLowerCase() !== 'netgsm') {
    console.log('NOTIFICATION_CONFIG_MISSING', {
      channel: 'sms',
      reason: 'sms_provider_unsupported',
      provider: config.provider,
    });
    return SMS_NOT_CONFIGURED;
  }

  const result = await sendViaNetgsm(config, params.toPhone, params.message);
  console.log(
    result.status === 'sent' ? 'NOTIFICATION_SMS_SEND_SUCCESS' : 'NOTIFICATION_SMS_SEND_FAILED',
    { toPhone: params.toPhone.replace(/\d(?=\d{4})/g, '*'), status: result.status, errorCode: result.errorCode },
  );
  return result;
}

export function isSmsConfigured(): boolean {
  return readSmsConfig() != null;
}
