import 'dart:js_interop';

@JS('cleanzaCrmNavigate')
external set _cleanzaCrmNavigate(JSFunction? value);

void exposeCrmSectionNavigator(void Function(String section) go) {
  _cleanzaCrmNavigate = go.toJS;
}
