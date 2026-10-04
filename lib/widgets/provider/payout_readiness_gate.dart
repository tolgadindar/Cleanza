import 'package:flutter/material.dart';

import '../../screens/tax_settings_screen.dart';
import '../../services/provider_finance_service.dart';

/// One-time prompt before a usta sends an offer: the customer can only pay a
/// usta whose payout profile (IBAN + identity/tax data) has been filled in, so
/// without it an accepted offer ends in a payment dead end. Not nagging: it
/// stays silent once the profile is saved (awaiting staff review is enough) and
/// it never blocks on a lookup failure - the server still enforces payout
/// readiness at checkout.
class PayoutReadinessGate {
  PayoutReadinessGate._();

  static const _inReviewStatuses = {
    'pending_document_review',
    'pending_accounting_review',
  };

  static bool isReady(ProviderFinanceProfile profile) =>
      profile.paymentEligible ||
      _inReviewStatuses.contains(profile.reviewStatus);

  /// True when the offer may go ahead; false when the usta was sent to fill in
  /// (or dismissed) the payout form and should retry afterwards.
  static Future<bool> ensure(BuildContext context) async {
    ProviderFinanceProfile profile;
    try {
      profile = await ProviderFinanceService().loadMaskedProfile();
    } catch (_) {
      return true;
    }
    if (isReady(profile)) return true;
    if (!context.mounted) return false;

    final goFill = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Ödemeni almak için tek seferlik bilgi'),
        content: const Text(
          'Müşteri teklifini onayladığında paran doğrudan IBAN\'ına geçer. '
          'Bunun için IBAN ve kimlik/vergi bilgilerini bir kez girmen '
          'gerekiyor (yaklaşık 2 dakika). Bu bilgiler gizli kalır; müşteriye '
          'veya diğer ustalara gösterilmez, yalnızca ödeme ve fatura için '
          'kullanılır.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Şimdi değil'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Bilgilerimi gir'),
          ),
        ],
      ),
    );
    if (goFill == true && context.mounted) {
      await Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => const TaxSettingsScreen()));
    }
    return false;
  }
}
