import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/services/provider_onboarding_guide.dart';
import '../../core/theme/app_theme.dart';

/// "Usta eğitim videosunu izle (2 dk)" — one tappable card that opens the
/// static player page (web/usta-egitim.html) on Web and Android alike, so the
/// video is not bundled into the Flutter app. URL: [ProviderOnboardingGuide.trainingVideoUrl].
class ProviderTrainingVideoCard extends StatelessWidget {
  const ProviderTrainingVideoCard({super.key});

  Future<void> _open() async {
    await launchUrl(
      Uri.parse(ProviderOnboardingGuide.trainingVideoUrl),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppTheme.surfaceOlive,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: _open,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: AppTheme.accentMustard, width: 1.5),
          ),
          child: Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard,
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.play_arrow_rounded, size: 34, color: Colors.black),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Eğitim videosunu izle',
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      'Başvurudan ilk işe, rozet ve Cleanza Ligi. 90 saniye.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.75),
                        fontSize: 13,
                        height: 1.35,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(Icons.chevron_right, color: AppTheme.accentMustard),
            ],
          ),
        ),
      ),
    );
  }
}
