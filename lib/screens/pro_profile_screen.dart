import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import '../core/services/service_catalog.dart';
import '../core/users/public_display_name.dart';
import '../models/review_model.dart';
import '../utils/feedback_utils.dart';
import 'chat_detail_screen.dart';
import 'provider_reviews_screen.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/products/widgets/provider_products_section.dart';

/// Müşterinin usta profiline baktığı ekran.
/// Tüm bilgiler Firestore'dan gelen gerçek kullanıcı verisiyle doldurulur.
class ProProfileScreen extends ConsumerWidget {
  final String providerId;
  const ProProfileScreen({super.key, required this.providerId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerAsync = ref.watch(userByIdProvider(providerId));

    return providerAsync.when(
      data: (provider) {
        if (provider == null) {
          return Scaffold(
            backgroundColor: AppTheme.backgroundOlive,
            appBar: const CleanzaWorkspaceAppBar(title: 'Usta Bulunamadı'),
            body: Center(
              child: Text(
                "Usta bilgisi bulunamadı",
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }

        final name = PublicDisplayName.forProvider(provider);
        final ratingText = provider.rating != null
            ? provider.rating!.toStringAsFixed(1)
            : "--";
        final jobsText = provider.totalJobs?.toString() ?? "--";
        final services = provider.serviceCategories ?? [];
        final bio = provider.bio ?? "";

        return Scaffold(
          backgroundColor: AppTheme.backgroundOlive,
          appBar: const CleanzaWorkspaceAppBar(title: 'Usta Profili'),
          body: CustomScrollView(
            slivers: [
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 200,
                  child: Container(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          AppTheme.backgroundOlive,
                          AppTheme.surfaceOlive,
                        ],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                    ),
                    child: Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          SizedBox(height: 40.h),
                          CircleAvatar(
                            radius: 45,
                            backgroundColor: AppTheme.surfaceOlive,
                            backgroundImage: provider.photoUrl != null
                                ? NetworkImage(provider.photoUrl!)
                                : null,
                            child: provider.photoUrl == null
                                ? Icon(
                                    Icons.person,
                                    size: 45,
                                    color: AppTheme.textCream.withOpacity(0.7),
                                  )
                                : null,
                          ),
                          SizedBox(height: 12.h),
                          Text(
                            name,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 22,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          if (ProviderPermissionResolver.isBadged(
                            provider,
                          )) ...[
                            SizedBox(height: 6.h),
                            Container(
                              padding: EdgeInsets.symmetric(
                                horizontal: 10.w,
                                vertical: 4.h,
                              ),
                              decoration: BoxDecoration(
                                color: AppTheme.accentMustard.withOpacity(0.18),
                                borderRadius: BorderRadius.circular(20),
                                border: Border.all(
                                  color: AppTheme.accentMustard.withOpacity(
                                    0.6,
                                  ),
                                ),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.verified_rounded,
                                    size: 14,
                                    color: AppTheme.accentMustard,
                                  ),
                                  SizedBox(width: 4.w),
                                  Text(
                                    'Rozetli Usta',
                                    style: TextStyle(
                                      color: AppTheme.accentMustard,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.all(24.w),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceAround,
                        children: [
                          _buildStat(
                            ratingText,
                            "Puan",
                            AppTheme.accentMustard,
                            Icons.star_rounded,
                          ),
                          _buildStat(
                            jobsText,
                            "İş",
                            AppTheme.textCream,
                            Icons.work_outline_rounded,
                          ),
                          _buildStat(
                            "-",
                            "Deneyim",
                            AppTheme.textCream,
                            Icons.history_rounded,
                          ),
                        ],
                      ),
                      SizedBox(height: 32.h),
                      Divider(color: AppTheme.secondaryGrey.withOpacity(0.25)),
                      SizedBox(height: 24.h),
                      Text(
                        "Hakkında",
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textCream,
                        ),
                      ),
                      SizedBox(height: 12.h),
                      Text(
                        bio.isNotEmpty ? bio : "Usta henüz kendini tanıtmadı.",
                        style: TextStyle(
                          color: AppTheme.textCream.withOpacity(0.75),
                          height: 1.5,
                          fontSize: 14,
                        ),
                      ),
                      SizedBox(height: 32.h),
                      Text(
                        "Hizmetler",
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textCream,
                        ),
                      ),
                      SizedBox(height: 12.h),
                      services.isNotEmpty
                          ? Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: services
                                  .map((s) => _buildChip(s))
                                  .toList(),
                            )
                          : Text(
                              "Hizmet alanı belirtilmedi",
                              style: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.7),
                              ),
                            ),
                      if ((provider.approvedCapabilityCategories ?? [])
                          .isNotEmpty) ...[
                        SizedBox(height: 32.h),
                        Text(
                          "Belgeler",
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textCream,
                          ),
                        ),
                        SizedBox(height: 12.h),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children:
                              (provider.approvedCapabilityCategories ?? [])
                                  .map(
                                    (id) => _buildBadgeChip(
                                      ServiceCatalog.byServiceId(
                                            id,
                                          )?.serviceName ??
                                          id,
                                      Icons.verified_outlined,
                                    ),
                                  )
                                  .toList(),
                        ),
                      ],
                      if ((provider.equipmentCapabilities ?? [])
                          .isNotEmpty) ...[
                        SizedBox(height: 32.h),
                        Text(
                          "Ekipmanlar",
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textCream,
                          ),
                        ),
                        SizedBox(height: 12.h),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: (provider.equipmentCapabilities ?? [])
                              .map(
                                (item) => _buildBadgeChip(
                                  item,
                                  Icons.build_circle_outlined,
                                ),
                              )
                              .toList(),
                        ),
                      ],
                      SizedBox(height: 32.h),
                      Text(
                        "Öncesi / Sonrası İş Örnekleri",
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textCream,
                        ),
                      ),
                      SizedBox(height: 12.h),
                      _PortfolioSection(providerId: providerId),
                      ProviderProductsSection(providerId: providerId),
                      SizedBox(height: 32.h),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            "Müşteri Yorumları",
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: AppTheme.textCream,
                            ),
                          ),
                          TextButton(
                            onPressed: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => ProviderReviewsScreen(
                                  providerId: providerId,
                                ),
                              ),
                            ),
                            child: const Text('Tümünü Gör'),
                          ),
                        ],
                      ),
                      SizedBox(height: 4.h),
                      _ReviewsPreviewSection(providerId: providerId),
                      SizedBox(height: 80.h),
                    ],
                  ),
                ),
              ),
            ],
          ),
          // İletişim butonları kaldırıldı (Gizlilik ve Akış gereği)
          // bottomNavigationBar: Container(...),
        );
      },
      loading: () =>
          const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (err, _) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(title: 'Usta Profili'),
        body: Center(
          child: Text(
            "Hata: $err",
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
    );
  }

  Widget _buildStat(String value, String label, Color color, IconData icon) {
    return Column(
      children: [
        Container(
          padding: EdgeInsets.all(10.w),
          decoration: BoxDecoration(
            color: color.withOpacity(0.1),
            shape: BoxShape.circle,
          ),
          child: Icon(icon, color: color, size: 22),
        ),
        SizedBox(height: 8.h),
        Text(
          value,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        Text(
          label,
          style: TextStyle(
            fontSize: 12,
            color: AppTheme.textCream.withOpacity(0.7),
          ),
        ),
      ],
    );
  }

  Widget _buildBadgeChip(String text, IconData icon) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withOpacity(0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.4)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: AppTheme.accentMustard),
          SizedBox(width: 6.w),
          Text(
            text,
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildChip(String text) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _PortfolioSection extends ConsumerWidget {
  const _PortfolioSection({required this.providerId});
  final String providerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final portfolioAsync = ref.watch(providerPortfolioProvider(providerId));
    return portfolioAsync.when(
      data: (items) {
        if (items.isEmpty) {
          return Text(
            "Henüz iş örneği paylaşılmadı.",
            style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
          );
        }
        return SizedBox(
          height: 120.h,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: items.length,
            separatorBuilder: (_, __) => SizedBox(width: 10.w),
            itemBuilder: (context, index) {
              final item = items[index];
              final imageUrl = item['imageUrl']?.toString() ?? '';
              final title = item['title']?.toString() ?? '';
              return ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Stack(
                  children: [
                    SizedBox(
                      width: 120.w,
                      height: 120.h,
                      child: imageUrl.isNotEmpty
                          ? Image.network(imageUrl, fit: BoxFit.cover)
                          : Container(color: AppTheme.surfaceOlive),
                    ),
                    if (title.isNotEmpty)
                      Positioned(
                        left: 0,
                        right: 0,
                        bottom: 0,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 4,
                          ),
                          color: Colors.black.withOpacity(0.55),
                          child: Text(
                            title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, __) => Text(
        "Portfolyo yüklenemedi.",
        style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
      ),
    );
  }
}

class _ReviewsPreviewSection extends ConsumerWidget {
  const _ReviewsPreviewSection({required this.providerId});
  final String providerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reviewsAsync = ref.watch(providerReviewsProvider(providerId));
    return reviewsAsync.when(
      data: (reviews) {
        if (reviews.isEmpty) {
          return Center(
            child: Padding(
              padding: EdgeInsets.all(20.w),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.reviews_outlined,
                    size: 50,
                    color: AppTheme.textCream.withOpacity(0.7),
                  ),
                  SizedBox(height: 12.h),
                  Text(
                    "Henüz yorum yok",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.85),
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            ),
          );
        }
        final preview = reviews.take(3).toList();
        return Column(
          children: preview.map((r) => _ReviewPreviewTile(review: r)).toList(),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, __) => Text(
        "Yorumlar yüklenemedi.",
        style: TextStyle(color: AppTheme.textCream.withOpacity(0.7)),
      ),
    );
  }
}

class _ReviewPreviewTile extends ConsumerWidget {
  const _ReviewPreviewTile({required this.review});
  final ReviewModel review;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final customerAsync = ref.watch(userByIdProvider(review.customerId));
    final customerName = customerAsync.maybeWhen(
      data: (c) => PublicDisplayName.forUser(c, fallback: 'Anonim'),
      orElse: () => 'Anonim',
    );
    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  customerName,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Row(
                children: List.generate(
                  5,
                  (i) => Icon(
                    i < review.rating ? Icons.star : Icons.star_border,
                    size: 14,
                    color: Colors.amber,
                  ),
                ),
              ),
            ],
          ),
          if (review.dimensionRatings != null) ...[
            SizedBox(height: 6.h),
            Wrap(
              spacing: 10,
              runSpacing: 2,
              children: _reviewDimensionLabels.entries.map((entry) {
                final value = review.dimensionRatings![entry.key];
                if (value == null) return const SizedBox.shrink();
                return Text(
                  '${entry.value}: $value★',
                  style: TextStyle(
                    color: AppTheme.textCream.withOpacity(0.6),
                    fontSize: 11,
                  ),
                );
              }).toList(),
            ),
          ],
          if (review.comment.isNotEmpty) ...[
            SizedBox(height: 6.h),
            Text(
              review.comment,
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.85),
                fontSize: 13,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

const _reviewDimensionLabels = <String, String>{
  'quality': 'Kalite',
  'punctuality': 'Zamanlama',
  'communication': 'İletişim',
  'tidiness': 'Temizlik',
};
