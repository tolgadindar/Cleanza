/// Dev-only phone OTP bypass. MUST remain false in production builds.
const bool kLocalDevPhoneBypass = false;

const String kLocalDevPhoneBypassCode = '111111';

/// Stable DOM id for Firebase RecaptchaVerifier on Flutter Web.
const String kRecaptchaContainerId = 'cleanza-recaptcha-container';

const Duration kRecaptchaRenderTimeout = Duration(seconds: 10);

const Duration kPhoneAuthSendTimeout = Duration(seconds: 60);
