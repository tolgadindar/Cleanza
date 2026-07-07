import { defineSecret } from 'firebase-functions/params';

export const EMAIL_PROVIDER = defineSecret('EMAIL_PROVIDER');
export const SMTP_HOST = defineSecret('SMTP_HOST');
export const SMTP_PORT = defineSecret('SMTP_PORT');
export const SMTP_USER = defineSecret('SMTP_USER');
export const SMTP_PASS = defineSecret('SMTP_PASS');
export const EMAIL_FROM = defineSecret('EMAIL_FROM');
export const SMTP_TLS_SERVERNAME = defineSecret('SMTP_TLS_SERVERNAME');

export const SMS_PROVIDER = defineSecret('SMS_PROVIDER');
export const SMS_API_KEY = defineSecret('SMS_API_KEY');
export const SMS_API_SECRET = defineSecret('SMS_API_SECRET');
export const SMS_SENDER = defineSecret('SMS_SENDER');

export const NOTIFICATION_EMAIL_SECRETS = [
  EMAIL_PROVIDER,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM,
  SMTP_TLS_SERVERNAME,
] as const;

export const NOTIFICATION_SMS_SECRETS = [
  SMS_PROVIDER,
  SMS_API_KEY,
  SMS_API_SECRET,
  SMS_SENDER,
] as const;

export const NOTIFICATION_CHANNEL_SECRETS = [
  ...NOTIFICATION_EMAIL_SECRETS,
  ...NOTIFICATION_SMS_SECRETS,
] as const;
