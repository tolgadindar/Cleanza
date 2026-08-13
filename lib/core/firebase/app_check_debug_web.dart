import 'dart:js_interop';
import 'dart:js_interop_unsafe';

const _storageKey = 'cleanza_app_check_debug_token';

bool isLocalWebDebugHost() {
  final host = (globalContext['location'] as JSObject?)?.getProperty(
    'hostname'.toJS,
  );
  final hostName = (host as JSString?)?.toDart ?? '';
  return hostName == 'localhost' || hostName == '127.0.0.1';
}

void _setAppCheckDebugTokenGlobal(String value) {
  if (value.isEmpty) return;
  globalContext.setProperty('FIREBASE_APPCHECK_DEBUG_TOKEN'.toJS, value.toJS);
  final window = globalContext['window'] as JSObject?;
  window?.setProperty('FIREBASE_APPCHECK_DEBUG_TOKEN'.toJS, value.toJS);
}

bool _readStoredDebugToken() {
  final storage = globalContext['localStorage'] as JSObject?;
  if (storage == null) return false;

  final token =
      storage.callMethod('getItem'.toJS, _storageKey.toJS) as JSString?;
  final value = token?.toDart ?? '';
  if (value.isEmpty) return false;

  _setAppCheckDebugTokenGlobal(value);
  return true;
}

/// Applies a registered App Check debug token from localStorage on localhost.
/// Returns true when a non-empty token was applied (never logs the token).
bool enableLocalWebAppCheckDebugToken() {
  if (!isLocalWebDebugHost()) return false;
  return _readStoredDebugToken();
}

/// Confirms registered debug token is present before Firebase initializes.
Future<bool> prepareLocalWebAppCheckDebugToken() async {
  if (!isLocalWebDebugHost()) return false;
  return _readStoredDebugToken();
}

/// Google public reCAPTCHA test site key — localhost debug only when
/// [RECAPTCHA_SITE_KEY] is absent. Debug token flow bypasses live reCAPTCHA.
const localhostAppCheckProviderPlaceholderKey =
    '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI';

String localhostAppCheckWebProviderKey({required bool hasRecaptchaSiteKey}) {
  if (hasRecaptchaSiteKey) {
    throw StateError('Use AppCheckConfig.recaptchaSiteKey for production key.');
  }
  return localhostAppCheckProviderPlaceholderKey;
}
