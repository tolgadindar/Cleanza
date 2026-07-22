import 'dart:js_interop';
import 'dart:js_interop_unsafe';

void enableLocalWebAppCheckDebugToken() {
  globalContext.setProperty(
    'FIREBASE_APPCHECK_DEBUG_TOKEN'.toJS,
    true.toJS,
  );
}
