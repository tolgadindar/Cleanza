import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/usta_tier.dart';
import '../../core/theme/app_theme.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import '../provider_profile/provider_review_summary.dart';
import 'fixed_price_models.dart';
import 'open_usta_prices.dart';

/// A card that opens the usta's prices for [district].
class UstaPriceCard extends ConsumerWidget {
  const UstaPriceCard({
    super.key,
    required this.providerId,
    required this.name,
    required this.district,
    required this.child,
  });
  final String providerId;
  final String name;
  final String district;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) => Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () => openUstaPrices(context, ref, providerId: providerId, name: name, district: district),
          child: SectionCard(child: child),
        ),
      );
}

class UstaAvatar extends StatelessWidget {
  const UstaAvatar({super.key, required this.photoUrl});
  final String? photoUrl;

  @override
  Widget build(BuildContext context) => CircleAvatar(
        radius: 24,
        backgroundColor: AppTheme.backgroundOlive,
        foregroundImage: photoUrl == null ? null : NetworkImage(photoUrl!),
        onForegroundImageError: photoUrl == null ? null : (_, __) {},
        child: Icon(Icons.person, color: AppTheme.accentMustard),
      );
}

/// An usta of the district with the first few of their prices.
class DistrictUstaCard extends StatelessWidget {
  const DistrictUstaCard({super.key, required this.usta, required this.district});
  final DistrictUsta usta;
  final String district;

  static const _shownJobs = 3;

  @override
  Widget build(BuildContext context) => UstaPriceCard(
        providerId: usta.providerId,
        name: usta.name,
        district: district,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                UstaAvatar(photoUrl: usta.photoUrl),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(usta.name, style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                      UstaTierBadge(usta.tier),
                      mutedText(usta.services.join(' · ')),
                      ProviderReviewSummary(providerId: usta.providerId),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              ],
            ),
            for (final job in usta.jobs.take(_shownJobs)) ...[
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(child: Text(job.title, style: TextStyle(color: AppTheme.textCream))),
                  const SizedBox(width: 8),
                  Text(
                    formatTry(job.total),
                    style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800),
                  ),
                ],
              ),
            ],
            if (usta.jobs.length > _shownJobs) ...[
              const SizedBox(height: 8),
              mutedText('${usta.jobs.length - _shownJobs} iş fiyatı daha var, görmek için dokunun.'),
            ],
          ],
        ),
      );
}
