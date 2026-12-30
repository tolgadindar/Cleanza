import '../routing/app_routes.dart';

/// The page a tapped push notification opens.
class PushTarget {
  const PushTarget(this.route, [this.argument]);

  final String route;
  final String? argument;

  @override
  bool operator ==(Object other) =>
      other is PushTarget && other.route == route && other.argument == argument;

  @override
  int get hashCode => Object.hash(route, argument);

  @override
  String toString() => 'PushTarget($route, $argument)';
}

/// Pages a broadcast push may open; mirrors BROADCAST_ACTION_ROUTES in
/// functions/src/notifications/broadcast_campaign.ts.
const Set<String> broadcastTapRoutes = {'/provider_products', '/products'};

/// Which job page belongs to the person who tapped: the customer's page for
/// the owner of the job (and for staff), the usta's page for an usta.
String jobRouteForViewer({
  required String viewerUid,
  required String? jobCustomerId,
  required String? viewerUserType,
}) {
  if (jobCustomerId != null && jobCustomerId == viewerUid) return '/job_detail';
  return viewerUserType == 'provider' ? '/provider_job_detail' : '/job_detail';
}

/// Reads the push data. A job target comes back as `/job_detail`; the caller
/// picks the page of the viewer with [jobRouteForViewer].
PushTarget? pushTargetOf(Map<String, dynamic> data) {
  String read(String key) => (data[key] ?? '').toString().trim();

  final jobId = read('jobId');
  if (jobId.isNotEmpty) return PushTarget('/job_detail', jobId);
  final chatId = read('chatId');
  if (chatId.isNotEmpty) return PushTarget('/chat_detail', chatId);
  // "Yeni Üye Kaydı" goes to staff only; the page itself checks staff access.
  final userId = read('userId');
  if (read('type') == 'provider_area_request' && userId.isNotEmpty) {
    return PushTarget(AppRoutes.crmProviderRoute, userId);
  }
  if (read('type') == 'new_signup' &&
      read('userType') == 'provider' &&
      userId.isNotEmpty) {
    return PushTarget(AppRoutes.crmProviderRoute, userId);
  }
  final route = read('route');
  return broadcastTapRoutes.contains(route) ? PushTarget(route) : null;
}
