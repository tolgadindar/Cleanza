import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/marketplace/provider_favorite_helper.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../utils/feedback_utils.dart';

class ProviderFavoriteButton extends ConsumerWidget {
  const ProviderFavoriteButton({
    super.key,
    required this.providerId,
    this.compact = false,
  });

  final String providerId;
  final bool compact;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).value;
    if (user == null) return const SizedBox.shrink();

    final isFavorite = ProviderFavoriteHelper.isFavorite(user.favoriteProviders, providerId);

    return IconButton(
      tooltip: isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle',
      onPressed: () async {
        final next = ProviderFavoriteHelper.toggle(user.favoriteProviders, providerId);
        try {
          await ref.read(firestoreServiceProvider).updateUser(
                user.copyWith(favoriteProviders: next),
              );
          ref.invalidate(currentUserModelProvider);
          if (context.mounted) {
            showThemedSnackBar(
              context,
              isFavorite ? 'Usta favorilerden çıkarıldı.' : 'Usta favorilere eklendi.',
              type: FeedbackType.success,
            );
          }
        } catch (e) {
          if (context.mounted) {
            showThemedSnackBar(
              context,
              'Favori güncellenemedi: ${SafeUserError.messageFor(e)}',
              type: FeedbackType.error,
            );
          }
        }
      },
      icon: Icon(
        isFavorite ? Icons.favorite : Icons.favorite_border,
        color: isFavorite ? AppTheme.accentMustard : AppTheme.textCream.withValues(alpha: 0.7),
        size: compact ? 20 : 24,
      ),
    );
  }
}
