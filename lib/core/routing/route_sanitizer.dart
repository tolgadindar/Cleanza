import 'package:flutter/foundation.dart';

/// Sanitizes in-app route strings and blocks fake external CRM URLs.
class RouteSanitizer {
  RouteSanitizer._();

  static const String crmDashboard = '/crm/dashboard';

  static String sanitizeInternalRoute(String route) {
    var trimmed = route.trim();
    if (trimmed.isEmpty) return '/';

    final lower = trimmed.toLowerCase();
    if (lower.startsWith('http://crm/') ||
        lower.startsWith('https://crm/') ||
        lower.startsWith('http://crm') ||
        lower.startsWith('https://crm') ||
        lower.startsWith('//crm/') ||
        lower.startsWith('//crm')) {
      debugPrint(
        '[RouteSanitizer] rejected external CRM URL "$route" -> $crmDashboard',
      );
      return crmDashboard;
    }

    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      final uri = Uri.tryParse(trimmed);
      if (uri != null && uri.path.isNotEmpty) {
        trimmed = uri.path;
      }
    }

    if (trimmed.startsWith('#')) {
      trimmed = trimmed.substring(1).trim();
    }

    var path = trimmed.split('?').first;
    if (path == 'crm/dashboard' || path == 'crm') {
      return crmDashboard;
    }

    var normalized = path.startsWith('/') ? path : '/$path';
    while (normalized.startsWith('//')) {
      normalized = normalized.substring(1);
    }
    if (normalized == '/crm' || normalized == '/crm/') {
      return crmDashboard;
    }
    if (normalized == '/settings') {
      return '/account/settings';
    }
    return normalized;
  }
}
