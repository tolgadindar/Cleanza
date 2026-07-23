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

String? readBrowserQueryParamImpl(String key) {
  final hash = html.window.location.hash.trim();
  final queryStart = hash.indexOf('?');
  if (queryStart < 0) return null;
  return Uri.splitQueryString(hash.substring(queryStart + 1))[key];
}
