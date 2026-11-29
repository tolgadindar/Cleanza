import 'dart:js_interop';

@JS('cleanzaGoogleAdsInitialize')
external JSBoolean _cleanzaGoogleAdsInitialize();

@JS('cleanzaGoogleAdsConversion')
external void _cleanzaGoogleAdsConversion(JSString label);

void ensureGoogleAdsTagInitialized() {
  _cleanzaGoogleAdsInitialize();
}

void trackGoogleAdsConversion(String label) {
  _cleanzaGoogleAdsConversion(label.toJS);
}
