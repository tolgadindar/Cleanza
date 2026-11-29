import 'dart:convert';
import 'dart:js_interop';

@JS('cleanzaGa4Initialize')
external JSBoolean _cleanzaGa4Initialize();

@JS('cleanzaGa4LogEvent')
external void _cleanzaGa4LogEvent(JSString name, JSString paramsJson);

void ensureGa4Initialized() {
  _cleanzaGa4Initialize();
}

void trackGa4Event(String name, Map<String, Object?> params) {
  _cleanzaGa4LogEvent(name.toJS, jsonEncode(params).toJS);
}
