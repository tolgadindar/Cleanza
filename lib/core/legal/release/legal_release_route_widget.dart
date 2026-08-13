import 'package:flutter/material.dart';

import '../../routing/app_routes.dart';
import '../../../screens/legal/cancellation_cayma_request_screen.dart';
import '../../../screens/legal/legal_center_screen.dart';
import '../../../screens/legal/legal_release_document_screen.dart';
import 'legal_release_registry.dart';

/// Rota adından hukuki ekran widget'ı üretir.
class LegalReleaseRouteWidget extends StatelessWidget {
  const LegalReleaseRouteWidget({
    super.key,
    required this.route,
    this.arguments,
  });

  final String route;
  final Object? arguments;

  @override
  Widget build(BuildContext context) {
    final path = route.split('?').first;
    if (path == AppRoutes.legalRoute) {
      return const LegalCenterScreen();
    }

    final entry = LegalReleaseRegistry.byRoute(path);
    if (entry != null) {
      final openCookieSettings =
          arguments is Map && (arguments as Map)['openCookieSettings'] == true;
      return LegalReleaseDocumentScreen(
        entry: entry,
        openCookieSettings: openCookieSettings,
      );
    }

    if (path == AppRoutes.legalCancellationRoute) {
      final jobId = arguments is String
          ? arguments as String
          : (arguments is Map
              ? (arguments as Map)['jobId']?.toString()
              : null);
      if (jobId != null && jobId.isNotEmpty) {
        return CancellationCaymaRequestScreen(jobId: jobId);
      }
    }

    return const LegalCenterScreen();
  }
}
