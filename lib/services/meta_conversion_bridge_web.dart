import 'dart:convert';
import 'dart:js_interop';

@JS('cleanzaMetaInitialize')
external JSBoolean _cleanzaMetaInitialize();

@JS('cleanzaMetaCompleteRegistration')
external JSString? _cleanzaMetaCompleteRegistration(
  JSString method,
  JSString role,
);

@JS('cleanzaMetaJobCreated')
external JSString? _cleanzaMetaJobCreated(
  JSString category,
  JSBoolean requiresDiscovery,
);

@JS('cleanzaMetaProviderLead')
external JSString? _cleanzaMetaProviderLead();

@JS('cleanzaMetaProviderContact')
external void _cleanzaMetaProviderContact();

@JS('cleanzaMetaJobIntentShown')
external void _cleanzaMetaJobIntentShown();

@JS('cleanzaMetaGetFbCookies')
external JSString _cleanzaMetaGetFbCookies();

void trackMetaProviderContact() {
  _cleanzaMetaProviderContact();
}

void trackMetaJobIntentShown() {
  _cleanzaMetaJobIntentShown();
}

void ensureMetaPixelInitialized() {
  _cleanzaMetaInitialize();
}

/// Returns the browser Pixel's event_id (for Conversions API dedup), or
/// null if the Pixel didn't fire (not yet initialized / fbq missing).
String? trackMetaCompleteRegistration({
  required String method,
  required String role,
}) {
  return _cleanzaMetaCompleteRegistration(method.toJS, role.toJS)?.toDart;
}

String? trackMetaJobCreated({
  required String category,
  required bool requiresDiscovery,
}) {
  return _cleanzaMetaJobCreated(category.toJS, requiresDiscovery.toJS)?.toDart;
}

String? trackMetaProviderLead() {
  return _cleanzaMetaProviderLead()?.toDart;
}

/// Meta's own `_fbp`/`_fbc` cookies, read back for the server-side
/// Conversions API call so match quality matches what the Pixel already has.
({String? fbp, String? fbc}) readMetaFbCookies() {
  try {
    final decoded =
        jsonDecode(_cleanzaMetaGetFbCookies().toDart) as Map<String, dynamic>;
    return (fbp: decoded['fbp'] as String?, fbc: decoded['fbc'] as String?);
  } catch (_) {
    return (fbp: null, fbc: null);
  }
}
