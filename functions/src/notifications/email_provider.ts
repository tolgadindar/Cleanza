export type EmailSendResult = {
  status: 'sent' | 'failed' | 'config_missing';
  errorCode?: string;
  errorMessage?: string;
  providerMessage?: string;
};

const DEFAULT_FROM = 'Cleanza Company <info@cleanza.com.tr>';

type EmailConfig = {
  provider: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  fromEmail: string;
  secure: boolean;
  requireTls: boolean;
  tlsServername: string;
  tlsServernameOverridePresent: boolean;
  tlsServernameApplied: boolean;
};

export type EmailConfigPresence = {
  providerPresent: boolean;
  smtpHostPresent: boolean;
  smtpPortPresent: boolean;
  smtpUserPresent: boolean;
  smtpPassPresent: boolean;
  emailFromPresent: boolean;
  configured: boolean;
  missingReason?: string;
};

function sanitizeError(error: unknown): { errorCode: string; errorMessage: string } {
  const err = error as { code?: string; message?: string };
  const rawMessage = err?.message ?? (error instanceof Error ? error.message : String(error));
  const errorCode = (err?.code ?? 'smtp_send_failed').toString().slice(0, 64);
  const errorMessage = rawMessage
    .replace(/(?:password|passwd|pass|secret|api[_-]?key)\s*[=:]\s*\S+/gi, '$1=***')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  return { errorCode, errorMessage: errorMessage || 'SMTP send failed' };
}

function readSmtpTlsServernameOverride(): string {
  return (process.env.SMTP_TLS_SERVERNAME ?? '').trim();
}

function resolveTlsServername(smtpHost: string): {
  tlsServername: string;
  overridePresent: boolean;
  applied: boolean;
} {
  const override = readSmtpTlsServernameOverride();
  const overridePresent = override.length > 0;
  const tlsServername = overridePresent ? override : smtpHost;
  return {
    tlsServername,
    overridePresent,
    applied: overridePresent && tlsServername !== smtpHost,
  };
}

export function checkEmailConfigPresence(): EmailConfigPresence {
  console.log('EMAIL_SECRET_CHECK_STARTED');

  const provider = (process.env.EMAIL_PROVIDER ?? '').trim();
  const smtpHost = (process.env.SMTP_HOST ?? '').trim();
  const smtpPortRaw = (process.env.SMTP_PORT ?? '').trim();
  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  const smtpPass = (process.env.SMTP_PASS ?? '').trim();
  const fromEmail =
    (process.env.EMAIL_FROM ?? DEFAULT_FROM).trim() || DEFAULT_FROM;

  const providerPresent = provider.length > 0;
  const smtpHostPresent = smtpHost.length > 0;
  const smtpPortPresent = smtpPortRaw.length > 0;
  const smtpUserPresent = smtpUser.length > 0;
  const smtpPassPresent = smtpPass.length > 0;
  const emailFromPresent = fromEmail.length > 0;
  const tlsServernameOverridePresent = readSmtpTlsServernameOverride().length > 0;

  console.log('SMTP_HOST_PRESENT', { present: smtpHostPresent });
  console.log('SMTP_PORT_PRESENT', { present: smtpPortPresent || true });
  console.log('SMTP_USER_PRESENT', { present: smtpUserPresent });
  console.log('SMTP_PASS_PRESENT', { present: smtpPassPresent });
  console.log('EMAIL_FROM_PRESENT', { present: emailFromPresent });
  console.log('SMTP_TLS_SERVERNAME_PRESENT', { present: tlsServernameOverridePresent });

  if (!providerPresent) {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'EMAIL_PROVIDER_missing' });
    return {
      providerPresent,
      smtpHostPresent,
      smtpPortPresent: smtpPortPresent || true,
      smtpUserPresent,
      smtpPassPresent,
      emailFromPresent,
      configured: false,
      missingReason: 'EMAIL_PROVIDER_missing',
    };
  }

  if (provider.toLowerCase() !== 'smtp') {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'EMAIL_PROVIDER_not_smtp' });
    return {
      providerPresent,
      smtpHostPresent,
      smtpPortPresent: smtpPortPresent || true,
      smtpUserPresent,
      smtpPassPresent,
      emailFromPresent,
      configured: false,
      missingReason: 'EMAIL_PROVIDER_not_smtp',
    };
  }

  if (!smtpHostPresent) {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'SMTP_HOST_missing' });
  } else if (!smtpUserPresent) {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'SMTP_USER_missing' });
  } else if (!smtpPassPresent) {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'SMTP_PASS_missing' });
  }

  const configured =
    smtpHostPresent && smtpUserPresent && smtpPassPresent && emailFromPresent;

  return {
    providerPresent,
    smtpHostPresent,
    smtpPortPresent: smtpPortPresent || true,
    smtpUserPresent,
    smtpPassPresent,
    emailFromPresent,
    configured,
    missingReason: configured
      ? undefined
      : !smtpHostPresent
        ? 'SMTP_HOST_missing'
        : !smtpUserPresent
          ? 'SMTP_USER_missing'
          : !smtpPassPresent
            ? 'SMTP_PASS_missing'
            : 'EMAIL_FROM_missing',
  };
}

function readEmailConfig(): EmailConfig | null {
  const presence = checkEmailConfigPresence();
  if (!presence.configured) return null;

  const provider = (process.env.EMAIL_PROVIDER ?? '').trim();
  const smtpHost = (process.env.SMTP_HOST ?? '').trim();
  const smtpPortRaw = (process.env.SMTP_PORT ?? '').trim();
  const smtpUser = (process.env.SMTP_USER ?? '').trim();
  const smtpPass = (process.env.SMTP_PASS ?? '').trim();
  const fromEmail =
    (process.env.EMAIL_FROM ?? DEFAULT_FROM).trim() || DEFAULT_FROM;

  const smtpPort = Number.parseInt(smtpPortRaw || '587', 10);
  const port = Number.isFinite(smtpPort) ? smtpPort : 587;
  const secure = port === 465;
  const requireTls = port === 587;
  const { tlsServername, overridePresent, applied } = resolveTlsServername(smtpHost);

  const config: EmailConfig = {
    provider,
    smtpHost,
    smtpPort: port,
    smtpUser,
    smtpPass,
    fromEmail,
    secure,
    requireTls,
    tlsServername,
    tlsServernameOverridePresent: overridePresent,
    tlsServernameApplied: applied,
  };

  console.log('EMAIL_PROVIDER_CONFIG_RESOLVED', {
    provider: config.provider,
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.secure,
    requireTls: config.requireTls,
    tlsServernamePresent: config.tlsServernameOverridePresent,
    tlsServernameApplied: config.tlsServernameApplied,
    from: config.fromEmail,
    userPresent: config.smtpUser.length > 0,
  });

  return config;
}

async function createSmtpTransport(config: EmailConfig) {
  const nodemailer = await import('nodemailer');

  console.log('SMTP_HOST_USED_PRESENT', { present: config.smtpHost.length > 0 });
  console.log('SMTP_PORT_USED_PRESENT', { present: config.smtpPort > 0 });
  console.log('SMTP_TLS_SERVERNAME_PRESENT', {
    present: config.tlsServernameOverridePresent,
  });
  console.log('SMTP_TLS_SERVERNAME_APPLIED', {
    applied: config.tlsServernameApplied,
  });

  const tlsOptions = {
    servername: config.tlsServername,
  };

  const transportOptions: Record<string, unknown> = {
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.secure,
    servername: config.tlsServername,
    auth: { user: config.smtpUser, pass: config.smtpPass },
    tls: tlsOptions,
  };

  if (config.smtpPort === 587) {
    transportOptions.secure = false;
    transportOptions.requireTLS = true;
  } else if (config.smtpPort === 465) {
    transportOptions.secure = true;
  }

  console.log('EMAIL_SMTP_TRANSPORT_CREATED', {
    host: config.smtpHost,
    port: config.smtpPort,
    secure: transportOptions.secure,
    requireTLS: transportOptions.requireTLS ?? false,
    tlsServernamePresent: config.tlsServernameOverridePresent,
    tlsServernameApplied: config.tlsServernameApplied,
  });

  return nodemailer.createTransport(transportOptions);
}

export async function sendEmailNotification(params: {
  toEmail: string;
  subject: string;
  body: string;
  attachments?: { filename: string; content: Buffer }[];
}): Promise<EmailSendResult> {
  console.log('EMAIL_NOTIFICATION_SEND_STARTED', {
    toEmail: params.toEmail,
    subject: params.subject,
  });

  const config = readEmailConfig();
  if (!config) {
    console.log('EMAIL_CONFIG_MISSING_REASON', { reason: 'smtp_not_configured' });
    return {
      status: 'config_missing',
      errorCode: 'smtp_not_configured',
      errorMessage: 'Email provider not configured',
      providerMessage: 'Email provider not configured',
    };
  }

  try {
    const transporter = await createSmtpTransport(config);

    await transporter.sendMail({
      from: config.fromEmail,
      to: params.toEmail,
      subject: params.subject,
      text: params.body,
      attachments: params.attachments,
    });

    console.log('EMAIL_NOTIFICATION_SEND_SUCCESS', { toEmail: params.toEmail });
    return { status: 'sent' };
  } catch (error) {
    const { errorCode, errorMessage } = sanitizeError(error);
    console.log('EMAIL_NOTIFICATION_SEND_FAILED', { errorCode, errorMessage });
    console.log('EMAIL_NOTIFICATION_FAILED_REASON', { errorCode, errorMessage });
    return {
      status: 'failed',
      errorCode,
      errorMessage,
      providerMessage: errorMessage,
    };
  }
}

export function isEmailConfigured(): boolean {
  return checkEmailConfigPresence().configured;
}

export function getDefaultFromEmail(): string {
  const from = (process.env.EMAIL_FROM ?? DEFAULT_FROM).trim() || DEFAULT_FROM;
  const match = from.match(/<([^>]+)>/);
  return match?.[1] ?? from;
}

export function getDefaultFromHeader(): string {
  return (process.env.EMAIL_FROM ?? DEFAULT_FROM).trim() || DEFAULT_FROM;
}
