import 'package:flutter/foundation.dart';

/// Web-only production domain split (2026-09-28): `cleanza.com.tr` serves
/// customers only — misafir gezinme + müşteri/kurumsal giriş — and so does
/// the customer web app's own address [customerAppHostname], while the
/// app's own Firebase Hosting domain (`cleanza-app-35ca2.web.app`) serves
/// ustalar only. Android and any other host (localhost, preview channels,
/// custom domain not yet propagated) keep the unified role picker so local
/// development and existing Android installs stay unaffected. Used by
/// `AuthRouteGuard`/`LoginEntryScreen`/`MarketplaceLandingScreen` — do not
/// re-derive this split elsewhere (see DO_NOT_DUPLICATE.md).
class AppHostContext {
  AppHostContext._();

  /// Branded address of the customer web app (2026-12-26): a custom domain on
  /// the `cleanza-d4662` hosting site, never on the usta site. Known here
  /// before the domain is connected, so nothing changes until it is.
  static const String customerAppHostname = 'app.cleanza.com.tr';

  static String get _host => kIsWeb ? Uri.base.host.toLowerCase() : '';

  static bool isProviderOnlyHostname(String host) {
    return host.trim().toLowerCase() == 'cleanza-app-35ca2.web.app';
  }

  static bool isCustomerOnlyHostname(String host) {
    final normalized = host.trim().toLowerCase();
    return normalized == 'cleanza.com.tr' ||
        normalized == 'www.cleanza.com.tr' ||
        normalized == customerAppHostname;
  }

  static bool get isProviderOnlyHost => kIsWeb && isProviderOnlyHostname(_host);

  static bool get isCustomerOnlyHost => kIsWeb && isCustomerOnlyHostname(_host);
}
