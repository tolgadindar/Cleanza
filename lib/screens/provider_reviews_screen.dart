import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/review_model.dart';
import '../core/theme/app_theme.dart';
import '../core/users/public_display_name.dart';

class ProviderReviewsScreen extends ConsumerWidget {
  final String? providerId; // Eğer null ise, current user'ın yorumlarını göster

  const ProviderReviewsScreen({super.key, this.providerId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    final targetProviderId = providerId ?? currentUser?.uid;

    if (targetProviderId == null) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.provider,
          title: 'Değerlendirmeler',
        ),
        body: Center(
          child: Text(
            'Giriş yapmalısınız',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final reviewsAsync = ref.watch(providerReviewsProvider(targetProviderId));
    final averageRatingAsync = ref.watch(
      providerAverageRatingProvider(targetProviderId),
    );

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Değerlendirmeler',
      ),
      body: reviewsAsync.when(
        data: (reviews) {
          return ListView(
            padding: EdgeInsets.all(20.w),
            children: [
              // Özet Kartı
              averageRatingAsync.when(
                data: (avgRating) => Container(
                  padding: EdgeInsets.all(20.w),
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: AppTheme.secondaryGrey.withOpacity(0.35),
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        avgRating.toStringAsFixed(1),
                        style: const TextStyle(
                          fontSize: 48,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.textCream,
                        ),
                      ),
                      SizedBox(width: 16.w),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: List.generate(5, (index) {
                              return const Icon(
                                Icons.star,
                                color: Colors.amber,
                                size: 20,
                              );
                            }),
                          ),
                          SizedBox(height: 4.h),
                          Text(
                            "Toplam ${reviews.length} Değerlendirme",
                            style: TextStyle(
                              color: AppTheme.textCream.withOpacity(0.8),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                loading: () => Center(
                  child: CircularProgressIndicator(color: AppTheme.textCream),
                ),
                error: (_, __) => const SizedBox.shrink(),
              ),
              SizedBox(height: 24.h),
              const Text(
                "Son Yorumlar",
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.textCream,
                ),
              ),
              SizedBox(height: 16.h),

              if (reviews.isEmpty)
                Center(
                  child: Padding(
                    padding: EdgeInsets.all(40.w),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.reviews_outlined,
                          size: 60,
                          color: AppTheme.textCream,
                        ),
                        SizedBox(height: 16),
                        Text(
                          "Henüz yorum yok",
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 16,
                          ),
                        ),
                        SizedBox(height: 8),
                        Text(
                          "Müşteri yorumları burada görünecek",
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 12,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                  ),
                )
              else
                ...reviews.map<Widget>(
                  (ReviewModel review) =>
                      _buildReviewItem(context, ref, review),
                ),
            ],
          );
        },
        loading: () =>
            Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (err, stack) => Center(
          child: Text(
            'Yorumlar yüklenemedi: $err',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
    );
  }

  Widget _buildReviewItem(
    BuildContext context,
    WidgetRef ref,
    ReviewModel review,
  ) {
    final customerAsync = ref.watch(userByIdProvider(review.customerId));

    return customerAsync.when(
      data: (customer) {
        final customerName = PublicDisplayName.forUser(
          customer,
          fallback: 'Anonim',
        );
        final dateText =
            '${review.createdAt.day}/${review.createdAt.month}/${review.createdAt.year}';

        return Container(
          margin: const EdgeInsets.only(bottom: 16),
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    customerName,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      color: AppTheme.textCream,
                    ),
                  ),
                  Text(
                    dateText,
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.8),
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
              SizedBox(height: 4.h),
              Row(
                children: List.generate(
                  5,
                  (index) => Icon(
                    index < review.rating ? Icons.star : Icons.star_border,
                    size: 16,
                    color: Colors.amber,
                  ),
                ),
              ),
              SizedBox(height: 8.h),
              Text(
                review.comment,
                style: const TextStyle(color: AppTheme.textCream),
              ),
            ],
          ),
        );
      },
      loading: () => const ListTile(
        leading: CircularProgressIndicator(color: AppTheme.textCream),
        title: Text(
          'Yükleniyor...',
          style: TextStyle(color: AppTheme.textCream),
        ),
      ),
      error: (_, __) => Container(
        margin: const EdgeInsets.only(bottom: 16),
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.3)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Anonim',
              style: TextStyle(
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            SizedBox(height: 4.h),
            Row(
              children: List.generate(
                5,
                (index) => Icon(
                  index < review.rating ? Icons.star : Icons.star_border,
                  size: 16,
                  color: Colors.amber,
                ),
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              review.comment,
              style: const TextStyle(color: AppTheme.textCream),
            ),
          ],
        ),
      ),
    );
  }

  // NOT: Firestore entegrasyonu yapıldığında _reviewItem metodu tekrar kullanılabilir
  /*
  Widget _reviewItem(String name, int stars, String comment, String date) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        border: Border.all(color: Colors.grey.shade200),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(name, style: const TextStyle(fontWeight: FontWeight.bold)),
              Text(date, style: TextStyle(color: Colors.grey[400], fontSize: 12)),
            ],
          ),
          SizedBox(height: 4.h),
          Row(
            children: List.generate(5, (index) => Icon(
              index < stars ? Icons.star : Icons.star_border, 
              size: 16, 
              color: Colors.amber
            )),
          ),
          SizedBox(height: 8.h),
          Text(comment, style: TextStyle(color: Colors.grey[700])),
        ],
      ),
    );
  }
  */
}
