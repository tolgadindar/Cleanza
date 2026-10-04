import 'dart:js_interop';

@JS('cleanzaMetaInitialize')
external JSBoolean _cleanzaMetaInitialize();

@JS('cleanzaMetaCompleteRegistration')
external void _cleanzaMetaCompleteRegistration(JSString method, JSString role);

@JS('cleanzaMetaJobCreated')
external void _cleanzaMetaJobCreated(
  JSString category,
  JSBoolean requiresDiscovery,
);

@JS('cleanzaMetaProviderLead')
external void _cleanzaMetaProviderLead();

@JS('cleanzaMetaProviderContact')
external void _cleanzaMetaProviderContact();

void trackMetaProviderLead() {
  _cleanzaMetaProviderLead();
}

void trackMetaProviderContact() {
  _cleanzaMetaProviderContact();
}

void ensureMetaPixelInitialized() {
  _cleanzaMetaInitialize();
}

void trackMetaCompleteRegistration({
  required String method,
  required String role,
}) {
  _cleanzaMetaCompleteRegistration(method.toJS, role.toJS);
}

void trackMetaJobCreated({
  required String category,
  required bool requiresDiscovery,
}) {
  _cleanzaMetaJobCreated(category.toJS, requiresDiscovery.toJS);
}
