import 'dart:js_interop';
import 'dart:js_interop_unsafe';

const _storageKey = 'cleanza_app_check_debug_token';

void enableLocalWebAppCheckDebugToken() {
  final host = (globalContext['location'] as JSObject?)?.getProperty(
    'hostname'.toJS,
  );
  final hostName = (host as JSString?)?.toDart ?? '';
  if (hostName != 'localhost' && hostName != '127.0.0.1') return;

  final storage = globalContext['localStorage'] as JSObject?;
  if (storage == null) return;

  final token =
      storage.callMethod('getItem'.toJS, _storageKey.toJS) as JSString?;
  final value = token?.toDart ?? '';
  if (value.isEmpty) return;

  // Must be a plain JS string before the first initializeAppCheck call.
  globalContext.setProperty('FIREBASE_APPCHECK_DEBUG_TOKEN'.toJS, value.toJS);
  final window = globalContext['window'] as JSObject?;
  window?.setProperty('FIREBASE_APPCHECK_DEBUG_TOKEN'.toJS, value.toJS);
}
