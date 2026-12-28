import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/marketplace/provider_rating_resolver.dart';
import '../auth/controller/firestore_provider.dart';
import '../products/widgets/product_ui.dart';

/// "4,7 puan · 3 yorum", averaged from the reviews themselves: only the server
/// can write those. Empty until they are read.
class ProviderReviewSummary extends ConsumerWidget {
  const ProviderReviewSummary({super.key, required this.providerId});
  final String providerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reviews = ref.watch(providerReviewsProvider(providerId)).valueOrNull;
    if (reviews == null) return const SizedBox.shrink();
    if (reviews.isEmpty) return mutedText('Yeni usta, henüz yorum yok');
    final average = reviews.fold<int>(0, (sum, r) => sum + r.rating) / reviews.length;
    return Row(
      children: [
        const Icon(Icons.star_rounded, color: Colors.amber, size: 20),
        const SizedBox(width: 4),
        Expanded(
          child: mutedText('${ProviderRatingResolver.formatScore(average)} puan · ${reviews.length} yorum'),
        ),
      ],
    );
  }
}
