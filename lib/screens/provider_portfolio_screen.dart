import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/errors/safe_user_error.dart';
import '../core/shell/workspace_destinations.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/products/widgets/product_ui.dart';
import '../features/provider_profile/add_portfolio_item_screen.dart';
import '../features/provider_profile/portfolio_item.dart';
import '../features/provider_profile/portfolio_photos.dart';
import '../features/provider_profile/portfolio_service.dart';
import '../utils/feedback_utils.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

/// The usta's own work samples: add and delete.
class ProviderPortfolioScreen extends ConsumerWidget {
  const ProviderPortfolioScreen({super.key, this.providerId});

  /// Defaults to the signed-in usta.
  final String? providerId;

  Future<void> _delete(BuildContext context, WidgetRef ref, PortfolioItem item) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: titleText('Bu fotoğraf silinsin mi?'),
        content: mutedText('Silinen fotoğraf geri getirilemez.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Sil')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await ref.read(portfolioServiceProvider).delete(item);
      if (context.mounted) showThemedSnackBar(context, 'Silindi.', type: FeedbackType.success);
    } catch (e) {
      if (context.mounted) showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = providerId ?? FirebaseAuth.instance.currentUser?.uid;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(workspace: WorkspaceKind.provider, title: 'İş fotoğraflarım'),
      floatingActionButton: uid == null
          ? null
          : FloatingActionButton.extended(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const AddPortfolioItemScreen()),
              ),
              icon: const Icon(Icons.add_a_photo_outlined),
              label: const Text('Fotoğraf ekle'),
            ),
      body: uid == null
          ? Center(child: mutedText('Giriş yapmalısınız.'))
          : ref.watch(providerPortfolioProvider(uid)).when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (e, _) => Center(child: mutedText('Fotoğraflar yüklenemedi. Lütfen tekrar deneyin.')),
                data: (rows) => Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 560),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                      children: [
                        mutedText(rows.isEmpty
                            ? 'Henüz fotoğraf eklemediniz. Yaptığınız işlerin fotoğrafları müşterinin sizi '
                                'seçmesine yardım eder.'
                            : 'Müşteriler bu fotoğrafları profilinizde görür.'),
                        for (final row in rows) ...[
                          const SizedBox(height: 12),
                          Builder(builder: (context) {
                            final item = PortfolioItem.fromMap(row);
                            return PortfolioCard(item: item, onDelete: () => _delete(context, ref, item));
                          }),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
    );
  }
}
