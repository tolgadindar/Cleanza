import 'package:flutter/material.dart';

import '../support/video_link_card.dart';

/// "Tanıtım videosunu izleyin" — the customer introduction video: why paying
/// through Cleanza is safe and what to do when extra work comes up. Opens the
/// static player page web/musteri-tanitim.html (video: web/videos/
/// musteri-tanitim.mp4, source: tool/social_media/musteri_tanitim_video/).
class CustomerIntroVideoCard extends StatelessWidget {
  const CustomerIntroVideoCard({super.key});

  /// The customer web host; the same build is mirrored to the other hosts.
  static const String videoUrl =
      'https://cleanza-d4662.web.app/musteri-tanitim.html';

  /// Bundled copy of web/videos/musteri-tanitim-poster.jpg.
  static const String posterAsset = 'assets/images/musteri-tanitim-poster.jpg';

  static const String title = 'Tanıtım videosunu izleyin';
  static const String subtitle =
      'Ödemeniz nasıl korunur, ek iş çıkarsa ne yapılır? 80 saniye.';

  @override
  Widget build(BuildContext context) {
    return const VideoLinkCard(
      title: title,
      subtitle: subtitle,
      url: videoUrl,
      posterAsset: posterAsset,
      posterKey: Key('customer_intro_video_poster'),
    );
  }
}
