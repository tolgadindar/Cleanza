import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../core/legal/release/cookie_preferences_service.dart';
import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../services/push_notification_service.dart';

/// Kararı henüz verilmemiş ziyaretçiye gösterilen çerez banner'ı.
///
/// MaterialApp `builder` içinde (Navigator'ın üstünde) durur; bu yüzden
/// Navigator gerektiren her şey [PushNotificationService.navigatorKey]
/// üzerinden yapılır. Karar [CookiePreferencesService.save] ile kaydedilir;
/// AnalyticsService aynı kaydı dinleyip Meta Pixel'i izin sonrası başlatır.
class CookieConsentBanner extends StatefulWidget {
  const CookieConsentBanner({super.key});

  @override
  State<CookieConsentBanner> createState() => _CookieConsentBannerState();
}

class _CookieConsentBannerState extends State<CookieConsentBanner> {
  bool _visible = false;

  @override
  void initState() {
    super.initState();
    CookiePreferencesService.revision.addListener(_refresh);
    _refresh();
  }

  @override
  void dispose() {
    CookiePreferencesService.revision.removeListener(_refresh);
    super.dispose();
  }

  Future<void> _refresh() async {
    final prefs = await CookiePreferencesService.load();
    if (!mounted) return;
    final shouldShow = !prefs.hasDecided;
    if (shouldShow != _visible) setState(() => _visible = shouldShow);
  }

  void _openSettings() {
    PushNotificationService.instance.navigatorKey.currentState?.pushNamed(
      AppRoutes.legalPrivacyCookiesRoute,
      arguments: const {'openCookieSettings': true},
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_visible) return const SizedBox.shrink();

    final buttonShape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(10),
    );
    const buttonPadding = EdgeInsets.symmetric(vertical: 12);
    // The iPhone app has no cookies and no Meta Pixel (web only). Asking for ad
    // cookies there is untrue, and App Review treats it as tracking.
    final isIosApp = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return SafeArea(
      child: Align(
        // heightFactor: banner yalnızca içeriği kadar yer kaplasın; aksi halde
        // Positioned içinde tüm yüksekliğe yayılırdı.
        heightFactor: 1,
        alignment: Alignment.bottomCenter,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Material(
              color: AppTheme.surfaceOlive,
              elevation: 10,
              borderRadius: BorderRadius.circular(14),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      isIosApp ? 'Kullanım ölçümü' : 'Çerez tercihleriniz',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.bold,
                        fontSize: 15,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      isIosApp
                          ? 'Kabul ederseniz uygulamanın nasıl kullanıldığını '
                                'ölçer, sorunları buna göre düzeltiriz. '
                                'Reddetmek hizmeti kullanmanızı engellemez.'
                          : 'Zorunlu çerezler hizmetin çalışması için gereklidir. '
                                'Kabul ederseniz, performansı ve reklam etkinliğini '
                                'ölçmek için analitik çerezler (Meta Pixel dahil) de '
                                'kullanırız. Reddetmek hizmeti kullanmanızı engellemez.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                        fontSize: 12.5,
                        height: 1.4,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: CookiePreferencesService.rejectOptional,
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppTheme.textCream,
                              side: BorderSide(
                                color: AppTheme.textCream.withValues(
                                  alpha: 0.5,
                                ),
                              ),
                              shape: buttonShape,
                              padding: buttonPadding,
                            ),
                            child: const Text('Yalnızca zorunlu'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: FilledButton(
                            onPressed: CookiePreferencesService.acceptAll,
                            style: FilledButton.styleFrom(
                              backgroundColor: AppTheme.accentMustard,
                              foregroundColor: Colors.black,
                              shape: buttonShape,
                              padding: buttonPadding,
                            ),
                            child: const Text('Kabul et'),
                          ),
                        ),
                      ],
                    ),
                    TextButton(
                      onPressed: _openSettings,
                      child: Text(
                        'Ayrıntılar ve ayarlar',
                        style: TextStyle(
                          color: AppTheme.accentMustard,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
