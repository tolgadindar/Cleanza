import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/theme/app_theme.dart';
import '../services/app_version_gate_service.dart';

/// Full-screen, non-dismissible update gate run instead of the whole app
/// (see main.dart) when AppVersionGateService closes the gate: Google Play
/// has an update that was not installed, or the build is below
/// system_settings/appVersionGate.minBuildNumber. Deliberately its own tiny
/// MaterialApp — Firebase/routing/CleanzaApp never build at all in this
/// case, so there is no app underneath to accidentally leak through.
///
/// The button tries Play's in-app update first and opens the Play page only
/// when that cannot be done. A download the user left half-way is picked up
/// again by the in_app_update plugin itself when the app comes back.
class ForceUpdateScreen extends StatefulWidget {
  const ForceUpdateScreen({
    super.key,
    required this.message,
    required this.playStoreUrl,
    this.playClient,
    this.openPlayPage,
  });

  final String message;
  final String playStoreUrl;

  /// Google Play on this device; null where it cannot be asked.
  final PlayUpdateClient? playClient;

  /// Opens the Play page; replaceable in tests.
  final Future<void> Function(Uri url)? openPlayPage;

  @override
  State<ForceUpdateScreen> createState() => _ForceUpdateScreenState();
}

class _ForceUpdateScreenState extends State<ForceUpdateScreen> {
  bool _busy = false;

  Future<void> _update() async {
    if (_busy) return;
    _busy = true;
    try {
      final done = await AppVersionGateService.retryInAppUpdate(
        widget.playClient,
      );
      if (done) return;
      final url = Uri.parse(widget.playStoreUrl);
      final open = widget.openPlayPage;
      if (open != null) {
        await open(url);
      } else {
        await launchUrl(url, mode: LaunchMode.externalApplication);
      }
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final message = widget.message;
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.system_update,
                    color: AppTheme.accentMustard,
                    size: 72,
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'Güncelleme Gerekli',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 24,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    message,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.85),
                      fontSize: 16,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 28),
                  SizedBox(
                    width: double.infinity,
                    height: 54,
                    child: ElevatedButton(
                      onPressed: _update,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.accentMustard,
                        foregroundColor: AppTheme.backgroundOlive,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: const Text(
                        'Google Play\'de Güncelle',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 16,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
