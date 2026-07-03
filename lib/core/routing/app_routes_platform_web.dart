import 'dart:html' as html;

String? readBrowserRouteImpl() {
  final hash = html.window.location.hash.trim();
  if (hash.isNotEmpty) {
    final raw = hash.startsWith('#') ? hash.substring(1).trim() : hash;
    if (raw.isNotEmpty) {
      final normalized = raw.startsWith('/') ? raw : '/$raw';
      return normalized.split('?').first;
    }
  }

  final path = (html.window.location.pathname ?? '').trim();
  if (path.isNotEmpty && path != '/') {
    return path.split('?').first;
  }

  return null;
}

void writeBrowserRouteImpl(String route) {
  final normalized = route.startsWith('/') ? route : '/$route';
  html.window.history.replaceState(null, '', '${html.window.location.pathname}$normalized');
  html.window.location.hash = normalized;
}
