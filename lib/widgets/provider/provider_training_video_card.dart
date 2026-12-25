import 'package:flutter/material.dart';

import '../../core/services/provider_onboarding_guide.dart';
import '../support/video_link_card.dart';

/// "Usta eğitim videosunu izle (2 dk)" — one tappable card that opens the
/// static player page (web/usta-egitim.html) on Web and Android alike, so the
/// video is not bundled into the Flutter app. URL: [ProviderOnboardingGuide.trainingVideoUrl].
///
/// [showPoster] puts the video's own poster frame in place of the round play
/// button (the usta home page), so the card reads as a video at a glance.
class ProviderTrainingVideoCard extends StatelessWidget {
  const ProviderTrainingVideoCard({super.key, this.showPoster = false});

  final bool showPoster;

  /// Bundled copy of web/videos/usta-egitim-poster.jpg.
  static const String posterAsset = 'assets/images/usta-egitim-poster.jpg';

  @override
  Widget build(BuildContext context) {
    return VideoLinkCard(
      title: 'Eğitim videosunu izle',
      subtitle: 'Başvurudan ilk işe, rozet ve Cleanza Ligi. 90 saniye.',
      url: ProviderOnboardingGuide.trainingVideoUrl,
      posterAsset: showPoster ? posterAsset : null,
      posterKey: const Key('provider_training_video_poster'),
    );
  }
}
