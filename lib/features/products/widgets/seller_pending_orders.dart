import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_theme.dart';
import '../../auth/controller/auth_provider.dart';
import '../product_marketplace_service.dart';
import '../screens/seller_product_orders_screen.dart';
import 'product_ui.dart';

/// A paid order waits 24 hours for the seller and is then cancelled. The only
/// way to it was Ürünlerim -> Siparişlerim, with nothing on the way saying an
/// order was waiting. These two widgets put the count where the usta looks.

/// Red count on the "Ürünlerim" tab icon while paid orders wait for an answer.
class SellerPendingOrdersBadge extends ConsumerWidget {
  const SellerPendingOrdersBadge({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uid = ref.watch(currentUserModelProvider).valueOrNull?.uid;
    final count = uid == null ? 0 : (ref.watch(sellerPendingOrderCountProvider(uid)).valueOrNull ?? 0);
    if (count <= 0) return child;
    return Badge(label: Text('$count'), backgroundColor: Colors.red, child: child);
  }
}

/// Banner at the top of the products hub; hidden when nothing is waiting.
class SellerPendingOrdersBanner extends ConsumerWidget {
  const SellerPendingOrdersBanner({super.key, required this.uid});
  final String uid;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(sellerPendingOrderCountProvider(uid)).valueOrNull ?? 0;
    if (count <= 0) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: SectionCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Onayınızı bekleyen $count sipariş var',
                style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 16)),
            const SizedBox(height: 4),
            mutedText('Ödemesi alındı. 24 saat içinde onaylamazsanız sipariş iptal olur.'),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('seller_pending_orders_open'),
              onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
                builder: (_) => const SellerProductOrdersScreen(),
              )),
              child: const Text('Siparişleri aç'),
            ),
          ],
        ),
      ),
    );
  }
}
