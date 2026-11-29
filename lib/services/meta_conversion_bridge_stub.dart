void ensureMetaPixelInitialized() {}

String? trackMetaCompleteRegistration({
  required String method,
  required String role,
}) => null;

String? trackMetaJobCreated({
  required String category,
  required bool requiresDiscovery,
}) => null;

String? trackMetaProviderLead() => null;

void trackMetaProviderContact() {}

void trackMetaJobIntentShown() {}

({String? fbp, String? fbc}) readMetaFbCookies() => (fbp: null, fbc: null);
