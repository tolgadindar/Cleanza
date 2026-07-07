"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOTIFICATION_CHANNEL_SECRETS = exports.NOTIFICATION_SMS_SECRETS = exports.NOTIFICATION_EMAIL_SECRETS = exports.SMS_SENDER = exports.SMS_API_SECRET = exports.SMS_API_KEY = exports.SMS_PROVIDER = exports.SMTP_TLS_SERVERNAME = exports.EMAIL_FROM = exports.SMTP_PASS = exports.SMTP_USER = exports.SMTP_PORT = exports.SMTP_HOST = exports.EMAIL_PROVIDER = void 0;
const params_1 = require("firebase-functions/params");
exports.EMAIL_PROVIDER = (0, params_1.defineSecret)('EMAIL_PROVIDER');
exports.SMTP_HOST = (0, params_1.defineSecret)('SMTP_HOST');
exports.SMTP_PORT = (0, params_1.defineSecret)('SMTP_PORT');
exports.SMTP_USER = (0, params_1.defineSecret)('SMTP_USER');
exports.SMTP_PASS = (0, params_1.defineSecret)('SMTP_PASS');
exports.EMAIL_FROM = (0, params_1.defineSecret)('EMAIL_FROM');
exports.SMTP_TLS_SERVERNAME = (0, params_1.defineSecret)('SMTP_TLS_SERVERNAME');
exports.SMS_PROVIDER = (0, params_1.defineSecret)('SMS_PROVIDER');
exports.SMS_API_KEY = (0, params_1.defineSecret)('SMS_API_KEY');
exports.SMS_API_SECRET = (0, params_1.defineSecret)('SMS_API_SECRET');
exports.SMS_SENDER = (0, params_1.defineSecret)('SMS_SENDER');
exports.NOTIFICATION_EMAIL_SECRETS = [
    exports.EMAIL_PROVIDER,
    exports.SMTP_HOST,
    exports.SMTP_PORT,
    exports.SMTP_USER,
    exports.SMTP_PASS,
    exports.EMAIL_FROM,
    exports.SMTP_TLS_SERVERNAME,
];
exports.NOTIFICATION_SMS_SECRETS = [
    exports.SMS_PROVIDER,
    exports.SMS_API_KEY,
    exports.SMS_API_SECRET,
    exports.SMS_SENDER,
];
exports.NOTIFICATION_CHANNEL_SECRETS = [
    ...exports.NOTIFICATION_EMAIL_SECRETS,
    ...exports.NOTIFICATION_SMS_SECRETS,
];
