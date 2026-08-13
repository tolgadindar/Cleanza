import 'package:flutter/material.dart';

import '../../routing/app_routes.dart';
import '../../../screens/legal/cancellation_cayma_request_screen.dart';
import '../../../screens/legal/legal_center_screen.dart';
import '../../../screens/legal/legal_release_document_screen.dart';
import 'legal_release_registry.dart';

/// `/legal/*` rotaları — yenilemede çalışır.
class LegalReleaseRouteHandler {
  LegalReleaseRouteHandler._();

  static bool isLegalRoute(String? route) {
    if (route == null) return false;
    final path = route.split('?').first;
    return path == AppRoutes.legalRoute || path.startsWith('/legal/');
  }

  static Route<dynamic>? buildRoute(RouteSettings settings) {
    final path = (settings.name ?? '').split('?').first;
    final args = settings.arguments;

    if (path == AppRoutes.legalRoute) {
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => const LegalCenterScreen(),
      );
    }

    final entry = LegalReleaseRegistry.byRoute(path);
    if (entry != null) {
      final openCookieSettings =
          args is Map && args['openCookieSettings'] == true;
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => LegalReleaseDocumentScreen(
          entry: entry,
          openCookieSettings: openCookieSettings,
        ),
      );
    }

    if (path == AppRoutes.legalCancellationRoute) {
      final jobId = args is String
          ? args
          : (args is Map ? args['jobId']?.toString() : null);
      if (jobId == null || jobId.isEmpty) {
        return MaterialPageRoute<void>(
          settings: settings,
          builder: (_) => const LegalCenterScreen(),
        );
      }
      return MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => CancellationCaymaRequestScreen(jobId: jobId),
      );
    }

    return null;
  }
}
