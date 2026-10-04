import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/support_config.dart';
import '../theme/app_theme.dart';
import 'android_app_promo_banner_state.dart';

/// Web-only "get the Android app" top banner. One widget for every place that
/// shows it: the adaptive workspace shell (customer/corporate) and the usta
/// flow (sign-up, interview, usta home) - the usta's real workspace is the
/// Android app, so a web usta must always see a way there (2026-10-03).
///
/// Hidden on the Android app itself, on iOS browsers (there is no iOS app) and
/// once the visitor dismissed it ([AndroidAppPromoBannerState], per browser).
class AndroidAppPromoBanner extends StatefulWidget {
  const AndroidAppPromoBanner({
    super.key,
    this.message = "Cleanza Android'de de var — daha hızlı, daha rahat.",
  });

  final String message;

  /// Whether this platform can use the Android app link at all.
  static bool get supportedPlatform =>
      kIsWeb && defaultTargetPlatform != TargetPlatform.iOS;

  @override
  State<AndroidAppPromoBanner> createState() => _AndroidAppPromoBannerState();
}

class _AndroidAppPromoBannerState extends State<AndroidAppPromoBanner> {
  bool _visible = false;

  @override
  void initState() {
    super.initState();
    if (AndroidAppPromoBanner.supportedPlatform) {
      AndroidAppPromoBannerState.shouldShow().then((show) {
        if (mounted && show) setState(() => _visible = true);
      });
    }
  }

  Future<void> _dismiss() async {
    setState(() => _visible = false);
    await AndroidAppPromoBannerState.dismiss();
  }

  Future<void> _openPlayStore() async {
    await launchUrl(
      Uri.parse(androidPlayStoreUrl),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_visible) return const SizedBox.shrink();
    return Material(
      color: AppTheme.accentMustard,
      child: SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
          child: Row(
            children: [
              const Icon(Icons.android, color: Colors.black87, size: 20),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  widget.message,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.black87,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              TextButton(
                onPressed: _openPlayStore,
                style: TextButton.styleFrom(
                  foregroundColor: Colors.black87,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                ),
                child: const Text(
                  "Google Play'de Aç",
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
                ),
              ),
              IconButton(
                tooltip: 'Kapat',
                iconSize: 18,
                color: Colors.black87,
                onPressed: _dismiss,
                icon: const Icon(Icons.close),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
