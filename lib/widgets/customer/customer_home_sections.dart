import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/marketplace/category_availability_service.dart';
import '../../core/theme/app_theme.dart';

class CustomerHomeSections {
  static Widget popularServices({
    required List<Map<String, dynamic>> categories,
    required IconData Function(String) iconResolver,
    required void Function(Map<String, dynamic>) onCategoryTap,
    Map<String, CategoryAvailabilityInfo> availabilityMap = const {},
    CategoryAvailabilityService? availabilityService,
  }) {
    final popular = categories.take(6).toList();
    if (popular.isEmpty) return const SizedBox.shrink();
    final service = availabilityService ?? CategoryAvailabilityService();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Hangi hizmete ihtiyacınız var?',
          style: TextStyle(
            fontSize: 18.sp,
            fontWeight: FontWeight.w600,
            color: AppTheme.textCream,
          ),
        ),
        SizedBox(height: 12.h),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: popular.length,
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            crossAxisSpacing: 12.w,
            mainAxisSpacing: 12.h,
            childAspectRatio: 1.35,
          ),
          itemBuilder: (context, index) {
            final category = popular[index];
            final name = category['name']?.toString() ?? 'Hizmet';
            final iconName =
                category['icon']?.toString() ?? 'category_outlined';
            final availability = service.lookupAvailability(
              availabilityMap,
              category,
            );
            final isDisabled =
                !availability.available &&
                availability.badge != CategoryAvailabilityBadge.locationMissing;
            return _ServiceCard(
              title: name,
              icon: iconResolver(iconName),
              badgeLabel:
                  availability.badge ==
                      CategoryAvailabilityBadge.locationMissing
                  ? null
                  : availability.badgeLabel,
              badgeColor: _badgeColor(availability.badge),
              disabled: isDisabled,
              onTap: () => onCategoryTap(category),
            );
          },
        ),
      ],
    );
  }

  static Color _badgeColor(CategoryAvailabilityBadge badge) {
    switch (badge) {
      case CategoryAvailabilityBadge.active:
        return const Color(0xFF7FA35A);
      case CategoryAvailabilityBadge.discoveryRequired:
        return AppTheme.accentMustard;
      case CategoryAvailabilityBadge.unavailable:
        return Colors.orange.shade300;
      case CategoryAvailabilityBadge.locationMissing:
        return AppTheme.secondaryGrey;
    }
  }

  static Widget howItWorks() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Nasıl çalışır?',
          style: TextStyle(
            fontSize: 18.sp,
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        SizedBox(height: 12.h),
        _StepCard(
          number: '1',
          title: 'İhtiyacını yaz',
          subtitle: 'Hizmeti seç, konumunu belirt.',
        ),
        SizedBox(height: 10.h),
        _StepCard(
          number: '2',
          title: 'Teklifleri karşılaştır',
          subtitle: 'Onaylı ustalar teklif verir.',
        ),
        SizedBox(height: 10.h),
        _StepCard(
          number: '3',
          title: 'Güvenle öde',
          subtitle: 'İş bitince ödemeyi onayla.',
        ),
      ],
    );
  }

  static Widget trustCards() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Cleanza güvencesi',
          style: TextStyle(
            fontSize: 18.sp,
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        SizedBox(height: 12.h),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const _TrustChip(
              icon: Icons.verified_user_outlined,
              label: 'Onaylı ustalar',
            ),
            SizedBox(height: 10.h),
            const _TrustChip(icon: Icons.lock_outline, label: 'Güvenli ödeme'),
            SizedBox(height: 10.h),
            const _TrustChip(
              icon: Icons.photo_camera_outlined,
              label: 'Fotoğraf/video kanıtlı iş süreci',
            ),
            SizedBox(height: 10.h),
            const _TrustChip(
              icon: Icons.compare_arrows_outlined,
              label: 'Teklifleri karşılaştır',
            ),
          ],
        ),
      ],
    );
  }

  static Widget priceResearchEntry({required VoidCallback onTap}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(Icons.price_change, color: AppTheme.accentMustard),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Fiyat Aralığını Öğren',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              ],
            ),
          ),
        ),
      ),
    );
  }

  /// Ürün + montaj pazaryeri girişi (Faz A: İzmir, avize).
  static Widget installedProductsEntry({required VoidCallback onTap}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(16),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Row(
              children: [
                Icon(Icons.light_outlined, color: AppTheme.accentMustard),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Montaj Dahil Ürünler',
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'İzmir · montaj dahil fiyat, ödeme montaja kadar güvende',
                        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({
    required this.title,
    required this.icon,
    required this.onTap,
    this.badgeLabel,
    this.badgeColor,
    this.disabled = false,
  });

  final String title;
  final IconData icon;
  final VoidCallback onTap;
  final String? badgeLabel;
  final Color? badgeColor;
  final bool disabled;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Opacity(
        opacity: disabled ? 0.55 : 1,
        child: Container(
          padding: EdgeInsets.all(14.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(icon, color: AppTheme.accentMustard, size: 28),
                  const Spacer(),
                  if (badgeLabel != null)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: (badgeColor ?? AppTheme.accentMustard)
                            .withValues(alpha: 0.18),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        badgeLabel!,
                        style: TextStyle(
                          color: badgeColor ?? AppTheme.accentMustard,
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                ],
              ),
              const Spacer(),
              Text(
                title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 14,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StepCard extends StatelessWidget {
  const _StepCard({
    required this.number,
    required this.title,
    required this.subtitle,
  });

  final String number;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
        ),
      ),
      child: Row(
        children: [
          CircleAvatar(
            radius: 16,
            backgroundColor: AppTheme.accentMustard,
            child: Text(
              number,
              style: TextStyle(
                color: AppTheme.backgroundOlive,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
          SizedBox(width: 12.w),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                SizedBox(height: 4.h),
                Text(
                  subtitle,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.78),
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _TrustChip extends StatelessWidget {
  const _TrustChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 12.h),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.25),
        ),
      ),
      child: Row(
        children: [
          Icon(icon, color: AppTheme.accentMustard, size: 20),
          SizedBox(width: 8.w),
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
