import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../products/widgets/product_ui.dart';
import 'fixed_price_models.dart';
import 'fixed_price_service.dart';
import 'my_fixed_prices_screen.dart';

/// Per usta, kept while the app is open so that changing tabs asks nothing.
final fixedPriceReminderProvider =
    AsyncNotifierProvider.family<FixedPriceReminderNotifier, FixedPriceReminder, String>(
  FixedPriceReminderNotifier.new,
);

class FixedPriceReminderNotifier extends FamilyAsyncNotifier<FixedPriceReminder, String> {
  bool _shownReported = false;

  @override
  Future<FixedPriceReminder> build(String arg) async {
    Timer? again;
    ref.onDispose(() => again?.cancel());
    try {
      final reminder = await ref.watch(fixedPriceServiceProvider).reminder();
      final wait = reminder.againIn;
      if (wait != null) again = Timer(wait, ref.invalidateSelf);
      return reminder;
    } catch (e) {
      // The card is a reminder only: without an answer the home page goes on without it.
      debugPrint('[FixedPriceReminder] load failed: $e');
      return const FixedPriceReminder();
    }
  }

  void shown() {
    if (_shownReported) return;
    _shownReported = true;
    unawaited(_report('shown'));
  }

  void opened() => unawaited(_report('opened'));

  /// Hidden at once. The server keeps the 24 hours; the answer brings the wait.
  Future<void> dismiss() async {
    state = const AsyncData(FixedPriceReminder());
    if (await _report('dismissed')) ref.invalidateSelf();
  }

  Future<bool> _report(String event) async {
    try {
      await ref.read(fixedPriceServiceProvider).reportReminder(event);
      return true;
    } catch (e) {
      debugPrint('[FixedPriceReminder] $event not recorded: $e');
      return false;
    }
  }
}

/// Usta home page (İlanlar): asks an approved usta for the fixed prices or the
/// district service fees still missing, and leaves once both have an entry.
class FixedPriceReminderCard extends ConsumerWidget {
  const FixedPriceReminderCard({super.key, required this.uid});

  final String uid;

  static const buttonLabel = 'Fiyatlarımı Belirle';

  static ({String title, String body}) textFor(FixedPriceStep step) => switch (step) {
        FixedPriceStep.start => (
            title: 'Ustam, fiyatlarını belirle.',
            body: 'Hizmet verdiğin işlerin ve ilçelerin fiyatlarını gir. '
                'Başlangıç için 3-5 iş ve en az bir ilçe yeter. Fiyatı sen belirlersin.',
          ),
        FixedPriceStep.fees => (
            title: 'Ustam, ilçe servis ücretin eksik.',
            body: 'Gittiğin en az bir ilçeye servis ücretini yaz. Ücretsiz gidiyorsan 0 yaz.',
          ),
        FixedPriceStep.jobs => (
            title: 'Ustam, iş fiyatların eksik.',
            body: 'Yaptığın 3-5 işe fiyat yazarak başla. Fiyatı sen belirlersin.',
          ),
        FixedPriceStep.confirm => (
            title: 'Ustam, fiyatların hâlâ geçerli mi?',
            body: 'Fiyatlarına bak, gerekirse değiştir ve Kaydet’e bas. 60 gün onaylanmayan fiyat müşteriye gösterilmez.',
          ),
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final reminder = ref.watch(fixedPriceReminderProvider(uid)).valueOrNull;
    final step = reminder?.step;
    if (reminder == null || step == null) return const SizedBox.shrink();
    final notifier = ref.read(fixedPriceReminderProvider(uid).notifier);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (context.mounted) notifier.shown();
    });
    final text = textFor(step);
    return Padding(
      key: const Key('fixed_price_reminder'),
      padding: const EdgeInsets.only(bottom: 16),
      child: SectionCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.sell_outlined, color: AppTheme.accentMustard, size: 26),
                const SizedBox(width: 12),
                Expanded(child: titleText(text.title)),
                IconButton(
                  tooltip: 'Kapat',
                  visualDensity: VisualDensity.compact,
                  onPressed: notifier.dismiss,
                  icon: Icon(Icons.close, color: AppTheme.textCream, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 4),
            mutedText(text.body),
            const SizedBox(height: 12),
            _StepLine(
              label: 'İş fiyatları',
              value: reminder.jobCount == 0 ? 'Eksik' : '${reminder.jobCount} iş yazıldı',
              done: reminder.jobCount > 0,
            ),
            const SizedBox(height: 6),
            _StepLine(
              label: 'İlçe servis ücreti',
              value: reminder.feeCount == 0 ? 'Eksik' : '${reminder.feeCount} ilçe yazıldı',
              done: reminder.feeCount > 0,
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () {
                notifier.opened();
                Navigator.of(context).push(
                  MaterialPageRoute<void>(builder: (_) => const MyFixedPricesScreen()),
                );
              },
              child: const Text(buttonLabel),
            ),
          ],
        ),
      ),
    );
  }
}

class _StepLine extends StatelessWidget {
  const _StepLine({required this.label, required this.value, required this.done});

  final String label;
  final String value;
  final bool done;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          Icon(
            done ? Icons.check_circle : Icons.radio_button_unchecked,
            color: done ? AppTheme.accentMustard : AppTheme.textCream,
            size: 20,
          ),
          const SizedBox(width: 8),
          Expanded(child: Text('$label: $value', style: TextStyle(color: AppTheme.textCream))),
        ],
      );
}
