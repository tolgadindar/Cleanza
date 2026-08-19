import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../utils/feedback_utils.dart';

/// İş kapanıp ödeme ustaya serbest bırakıldıktan sonra müşterinin ustayı
/// değerlendirmesi için giriş noktası. Sunucu tarafı doğrulama (iş sahibi
/// müşteri mi, iş gerçekten tamamlanmış mı, iş başına tek yorum) — bkz.
/// functions/src/marketplace/job_reviews.ts (submitJobReview).
class CustomerJobReviewSection extends ConsumerWidget {
  const CustomerJobReviewSection({
    super.key,
    required this.jobId,
    required this.providerId,
  });

  final String jobId;
  final String providerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (providerId.isEmpty) return const SizedBox.shrink();
    final reviewsAsync = ref.watch(jobReviewsProvider(jobId));

    return reviewsAsync.when(
      data: (reviews) {
        if (reviews.isNotEmpty) {
          final review = reviews.first;
          return Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: AppTheme.secondaryGrey.withOpacity(0.35),
              ),
            ),
            child: Row(
              children: [
                Row(
                  children: List.generate(
                    5,
                    (i) => Icon(
                      i < review.rating ? Icons.star : Icons.star_border,
                      size: 16,
                      color: Colors.amber,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Değerlendirmeniz için teşekkürler.',
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.85),
                      fontSize: 13,
                    ),
                  ),
                ),
              ],
            ),
          );
        }
        return SizedBox(
          width: double.infinity,
          child: OutlinedButton.icon(
            onPressed: () => _openReviewSheet(context, ref),
            icon: const Icon(Icons.star_outline),
            label: const Text('Ustayı Değerlendir'),
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.accentMustard,
              side: BorderSide(
                color: AppTheme.accentMustard.withOpacity(0.6),
              ),
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
          ),
        );
      },
      loading: () => const SizedBox.shrink(),
      error: (_, __) => const SizedBox.shrink(),
    );
  }

  Future<void> _openReviewSheet(BuildContext context, WidgetRef ref) async {
    final result = await showModalBottomSheet<_ReviewSubmission>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (_) => const _ReviewSheetContent(),
    );
    if (result == null || !context.mounted) return;
    try {
      await ref
          .read(firestoreServiceProvider)
          .createReview(
            jobId: jobId,
            rating: result.overallRating,
            comment: result.comment,
            dimensionRatings: result.dimensionRatings,
          );
      ref.invalidate(jobReviewsProvider(jobId));
      if (context.mounted) {
        showThemedSnackBar(
          context,
          'Değerlendirmeniz gönderildi, teşekkürler!',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (context.mounted) {
        showThemedSnackBar(
          context,
          'Değerlendirme gönderilemedi: $e',
          type: FeedbackType.error,
        );
      }
    }
  }
}

class _ReviewSubmission {
  const _ReviewSubmission({
    required this.overallRating,
    required this.dimensionRatings,
    required this.comment,
  });
  final int overallRating;
  final Map<String, int> dimensionRatings;
  final String comment;
}

const _reviewDimensions = <String, String>{
  'quality': 'İş Kalitesi',
  'punctuality': 'Zamanlama',
  'communication': 'İletişim',
  'tidiness': 'Temizlik/Düzen',
};

class _ReviewSheetContent extends StatefulWidget {
  const _ReviewSheetContent();

  @override
  State<_ReviewSheetContent> createState() => _ReviewSheetContentState();
}

class _ReviewSheetContentState extends State<_ReviewSheetContent> {
  final Map<String, int> _ratings = {
    for (final key in _reviewDimensions.keys) key: 0,
  };
  final _commentController = TextEditingController();

  bool get _allRated => _ratings.values.every((v) => v > 0);

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Widget _dimensionRow(String key, String label) {
    final value = _ratings[key]!;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        children: [
          SizedBox(
            width: 110,
            child: Text(
              label,
              style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
            ),
          ),
          ...List.generate(5, (i) {
            final starIndex = i + 1;
            return IconButton(
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
              onPressed: () => setState(() => _ratings[key] = starIndex),
              icon: Icon(
                starIndex <= value ? Icons.star : Icons.star_border,
                color: Colors.amber,
                size: 22,
              ),
            );
          }),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Ustayı Değerlendir',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 18,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 16),
          for (final entry in _reviewDimensions.entries)
            _dimensionRow(entry.key, entry.value),
          const SizedBox(height: 8),
          TextField(
            controller: _commentController,
            maxLines: 4,
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              hintText: 'Deneyiminizi kısaca anlatın (opsiyonel)',
              hintStyle: TextStyle(
                color: AppTheme.textCream.withOpacity(0.5),
              ),
              filled: true,
              fillColor: AppTheme.backgroundOlive,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
                borderSide: BorderSide.none,
              ),
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: !_allRated
                  ? null
                  : () => Navigator.pop(
                      context,
                      _ReviewSubmission(
                        overallRating:
                            (_ratings.values.reduce((a, b) => a + b) /
                                    _ratings.length)
                                .round(),
                        dimensionRatings: Map.of(_ratings),
                        comment: _commentController.text.trim(),
                      ),
                    ),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              child: const Text('Gönder'),
            ),
          ),
        ],
      ),
    );
  }
}
