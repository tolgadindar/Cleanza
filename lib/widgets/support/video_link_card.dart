import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/theme/app_theme.dart';

/// One tappable card that opens a static video player page (web/*.html) in
/// the browser, on Web and Android alike, so the video itself is not bundled
/// into the Flutter app. Used for the usta training video and the customer
/// introduction video.
///
/// With [posterAsset] the video's own poster frame stands in for the round
/// play button, so the card reads as a video at a glance.
class VideoLinkCard extends StatelessWidget {
  const VideoLinkCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.url,
    this.posterAsset,
    this.posterKey,
  });

  final String title;
  final String subtitle;
  final String url;
  final String? posterAsset;
  final Key? posterKey;

  Future<void> _open() async {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final poster = posterAsset;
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
              if (poster != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: SizedBox(
                    width: 72,
                    height: 104,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        Image.asset(
                          poster,
                          key: posterKey,
                          fit: BoxFit.cover,
                          alignment: Alignment.topCenter,
                          errorBuilder: (_, __, ___) =>
                              ColoredBox(color: AppTheme.backgroundOlive),
                        ),
                        Center(child: _playButton(40, 28)),
                      ],
                    ),
                  ),
                )
              else
                _playButton(52, 34),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      subtitle,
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

  Widget _playButton(double size, double iconSize) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: AppTheme.accentMustard,
        shape: BoxShape.circle,
      ),
      child: Icon(
        Icons.play_arrow_rounded,
        size: iconSize,
        color: Colors.black,
      ),
    );
  }
}
