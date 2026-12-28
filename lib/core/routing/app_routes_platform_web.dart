import 'dart:html' as html;

import 'route_sanitizer.dart';

String? readBrowserRouteImpl() {
  final hash = html.window.location.hash.trim();
  if (hash.isNotEmpty) {
    final raw = hash.startsWith('#') ? hash.substring(1).trim() : hash;
    if (raw.isNotEmpty) {
      final normalized = RouteSanitizer.sanitizeInternalRoute(raw);
      return normalized.split('?').first;
    }
  }

  final path = (html.window.location.pathname ?? '').trim();
  if (path.isNotEmpty && path != '/') {
    return RouteSanitizer.sanitizeInternalRoute(path).split('?').first;
  }

  return null;
}

void writeBrowserRouteImpl(String route) {
  final normalized = RouteSanitizer.sanitizeInternalRoute(route);
  final origin = html.window.location.origin;
  final hashPath = normalized.startsWith('#') ? normalized : '#$normalized';
  final newUrl = '$origin$hashPath';

  html.window.history.replaceState(null, '', newUrl);
}

/// Açılış adresinin hash sorgusu ([captureStartupQueryImpl] ile saklanır).
/// Navigator ilk rotayı parametresiz bildirip adresi değiştirdiği için
/// (`#/crm?section=urunler` → `#/crm/dashboard`) derin bağlantı parametreleri
/// sonradan okunamıyordu.
Map<String, String> _startupQuery = const {};

void captureStartupQueryImpl() {
  final hash = html.window.location.hash.trim();
  final q = hash.indexOf('?');
  _startupQuery = q < 0 ? const {} : Map.of(Uri.splitQueryString(hash.substring(q + 1)));
}

/// Açılış parametresini bir kez verir, sonra siler (sonraki adres
/// değişiklikleri kullanıcıyı o bölüme geri atmasın).
String? takeStartupQueryParamImpl(String key) {
  if (!_startupQuery.containsKey(key)) return null;
  final copy = Map.of(_startupQuery);
  final value = copy.remove(key);
  _startupQuery = copy;
  return value;
}

/// Aynı parametre, silinmeden.
String? peekStartupQueryParamImpl(String key) => _startupQuery[key];

String? readBrowserQueryParamImpl(String key) {
  final hash = html.window.location.hash.trim();
  final queryStart = hash.indexOf('?');
  if (queryStart < 0) return null;
  return Uri.splitQueryString(hash.substring(queryStart + 1))[key];
}
