import 'package:flutter/material.dart';

import '../../core/marketplace/provider_rating_resolver.dart';
import '../../core/theme/app_theme.dart';

class ProviderStarRating extends StatelessWidget {
  const ProviderStarRating({
    super.key,
    required this.rating,
    this.sublabel,
    this.starSize = 16,
    this.showScore = true,
  });

  final ProviderRatingView rating;
  final String? sublabel;
  final double starSize;
  final bool showScore;

  @override
  Widget build(BuildContext context) {
    final filledStars = rating.average.round().clamp(0, 5);
    final label = sublabel ?? rating.sublabel;

    return Row(
      children: [
        ...List.generate(5, (index) {
          final filled = index < filledStars;
          return Icon(
            filled ? Icons.star_rounded : Icons.star_outline_rounded,
            size: starSize,
            color: filled ? AppTheme.accentMustard : AppTheme.secondaryGrey.withValues(alpha: 0.55),
          );
        }),
        if (showScore) ...[
          const SizedBox(width: 6),
          Text(
            ProviderRatingResolver.formatScore(rating.average),
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 14,
            ),
          ),
        ],
        if (label != null) ...[
          const SizedBox(width: 8),
          Text(
            label,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
        ],
      ],
    );
  }
}
