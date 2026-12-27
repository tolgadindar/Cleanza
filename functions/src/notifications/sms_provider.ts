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

/** Reads Netgsm's reply; the code is the first word when it is not JSON. */
async function readNetgsmReply(response: Response): Promise<{ code: string; body: Record<string, unknown> }> {
  const text = (await response.text()).trim();
  try {
    const body = JSON.parse(text) as Record<string, unknown>;
    return { code: String(body.code ?? ''), body };
  } catch {
    return { code: text.split(/\s+/)[0] ?? '', body: {} };
  }
}

function netgsmHeaders(config: SmsConfig): Record<string, string> {
  return {
    Authorization: `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64')}`,
    'Content-Type': 'application/json',
  };
}

function readNetgsmConfig(): SmsConfig | null {
  const config = readSmsConfig();
  return config?.provider.toLowerCase() === 'netgsm' ? config : null;
}

/** Asks Netgsm for the sender names of this login. Sends nothing. */
export async function checkNetgsmAccess(): Promise<{ ok: boolean; code: string; senderFound: boolean }> {
  const config = readNetgsmConfig();
  if (!config) return { ok: false, code: 'config_missing', senderFound: false };
  try {
    const { code, body } = await readNetgsmReply(
      await fetch('https://api.netgsm.com.tr/sms/rest/v2/msgheader', { headers: netgsmHeaders(config) }),
    );
    const senders = Array.isArray(body.msgheaders) ? body.msgheaders.map(String) : [];
    return { ok: code === '00', code: code || 'unknown', senderFound: senders.includes(config.sender) };
  } catch {
    return { ok: false, code: 'network_error', senderFound: false };
  }
}

/**
 * One information text to several people in a single request, over Netgsm's
 * normal SMS route (sendSmsNotification uses the one-time-password route).
 * iysfilter '0' = informational content (Netgsm's own definition). Without it
 * Netgsm answered 51, "no IYS brand for your subscription" (2026-12-27). Never
 * send anything that advertises a product or service through this function.
 * 'unknown' = no clear answer came back, so it may have gone out: never retry.
 */
export async function sendInfoSmsBatch(params: {
  toPhones: string[];
  message: string;
}): Promise<{ status: 'sent' | 'refused' | 'unknown' | 'config_missing'; errorCode?: string; jobId?: string }> {
  const config = readNetgsmConfig();
  if (!config) return { status: 'config_missing' };
  try {
    const { code, body } = await readNetgsmReply(
      await fetch('https://api.netgsm.com.tr/sms/rest/v2/send', {
        method: 'POST',
        headers: netgsmHeaders(config),
        body: JSON.stringify({
          msgheader: config.sender,
          iysfilter: '0',
          messages: params.toPhones.map((phone) => ({ msg: params.message, no: phone.replace(/^\+?90/, '') })),
        }),
      }),
    );
    const jobId = body.jobid == null ? undefined : String(body.jobid);
    if (['00', '01', '02'].includes(code)) return { status: 'sent', jobId };
    return { status: /^\d{2,3}$/.test(code) ? 'refused' : 'unknown', errorCode: `netgsm_${code || 'unknown'}`, jobId };
  } catch {
    return { status: 'unknown', errorCode: 'netgsm_network_error' };
  }
}

export function isSmsConfigured(): boolean {
  return readSmsConfig() != null;
}
