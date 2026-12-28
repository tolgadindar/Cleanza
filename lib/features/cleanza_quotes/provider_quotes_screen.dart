import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/jobs/job_media_display_item.dart';
import '../../core/jobs/job_media_resolver.dart';
import '../../core/legal/legal_acceptance_matrix.dart';
import '../../core/legal/legal_prerequisite_gate.dart';
import '../../core/pricing/tl_amount.dart';
import '../../core/theme/app_theme.dart';
import '../../models/user_model.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/marketplace/emergency_badge.dart';
import '../../widgets/phone_verification_gate.dart';
import '../../widgets/provider/job_media_thumbnail.dart';
import '../../widgets/provider/payout_readiness_gate.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../auth/controller/auth_provider.dart';
import '../auth/controller/firestore_provider.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import 'cleanza_quote.dart';

/// The usta's side of cleanza_quote_requests.ts: jobs Cleanza asks a price for.
class ProviderQuotesScreen extends ConsumerStatefulWidget {
  const ProviderQuotesScreen({super.key});

  @override
  ConsumerState<ProviderQuotesScreen> createState() =>
      _ProviderQuotesScreenState();
}

class _ProviderQuotesScreenState extends ConsumerState<ProviderQuotesScreen> {
  String? _uid;
  Stream<List<CleanzaQuote>>? _quotes;

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider);
    final uid = user.valueOrNull?.uid;
    if (uid != _uid) {
      _uid = uid;
      _quotes = uid == null
          ? null
          : CleanzaQuoteService.instance.watchForProvider(uid);
    }
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Fiyat İstekleri'),
      body: uid == null
          ? Center(
              child: user.isLoading
                  ? const CircularProgressIndicator()
                  : mutedText('Usta hesabınızla giriş yapın.'),
            )
          : StreamBuilder<List<CleanzaQuote>>(
              stream: _quotes,
              builder: (context, snap) {
                if (snap.hasError) {
                  return Center(child: mutedText('Liste yüklenemedi.'));
                }
                if (!snap.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final quotes = snap.data!;
                if (quotes.isEmpty) {
                  return Center(
                    child: mutedText('Şu an sizden fiyat istenen iş yok.'),
                  );
                }
                return Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 640),
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        mutedText(
                          'İşi inceleyip almak istediğiniz tutarı yazın. '
                          'Müşteri gelen fiyatlardan birini seçer, sonucu '
                          'size haber veririz. Ödeme yapılınca adres açılır.',
                        ),
                        const SizedBox(height: 12),
                        for (final quote in quotes) ...[
                          ProviderQuoteCard(
                            key: ValueKey(quote.jobId),
                            quote: quote,
                          ),
                          const SizedBox(height: 12),
                        ],
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}

class ProviderQuoteCard extends ConsumerStatefulWidget {
  const ProviderQuoteCard({super.key, required this.quote});

  final CleanzaQuote quote;

  @override
  ConsumerState<ProviderQuoteCard> createState() => _ProviderQuoteCardState();
}

class _ProviderQuoteCardState extends ConsumerState<ProviderQuoteCard> {
  late final _price = TextEditingController(
    text: widget.quote.price == null ? '' : tlInputText(widget.quote.price!),
  );
  late final _note = TextEditingController(text: widget.quote.note ?? '');
  bool _busy = false;

  @override
  void dispose() {
    _price.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String done) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) {
        showThemedSnackBar(context, done, type: FeedbackType.success);
      }
    } catch (e) {
      if (!mounted) return;
      final message = e is FirebaseFunctionsException ? e.message : null;
      showThemedSnackBar(
        context,
        message ?? SafeUserError.messageFor(e),
        type: FeedbackType.error,
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() async {
    final price = parseTlAmount(_price.text);
    if (price == null || price <= 0) {
      showThemedSnackBar(
        context,
        'Geçerli bir fiyat yazın.',
        type: FeedbackType.error,
      );
      return;
    }
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null || !await _requirementsMet(user) || !mounted) return;
    await _run(
      () => CleanzaQuoteService.instance.submit(
        widget.quote.jobId,
        price,
        _note.text.trim(),
      ),
      'Fiyatınız bize ulaştı.',
    );
  }

  /// The same questions as a normal offer (provider_job_detail_screen.dart).
  Future<bool> _requirementsMet(UserModel user) async {
    final legal = await LegalPrerequisiteGate.satisfy(
      context,
      ref,
      actionKey: LegalProtectedAction.providerOfferSubmit,
      personaRole: 'provider',
      workspace: 'provider',
      scope: {'jobId': widget.quote.jobId},
      placeholderData: {
        'provider.fullName': user.legalFullName,
        'offer.customerTotal': _price.text.trim(),
        'workPackage.title': widget.quote.jobTitle,
      },
    );
    if (!mounted) return false;
    if (legal != LegalGateOutcome.alreadySatisfied &&
        legal != LegalGateOutcome.justAccepted) {
      showThemedSnackBar(
        context,
        'Fiyat göndermek için gerekli sözleşmeleri kabul edin.',
        type: FeedbackType.warning,
      );
      return false;
    }
    final phoneOk = await requireVerifiedPhoneBefore(
      context: context,
      ref: ref,
      user: user,
      debugPrefix: 'CleanzaQuote',
      candidatePhone: user.phoneNumber,
    );
    if (!phoneOk || !mounted) return false;
    return PayoutReadinessGate.ensure(context);
  }

  @override
  Widget build(BuildContext context) {
    final quote = widget.quote;
    final statusText = switch (quote.status) {
      'quoted' =>
        'Fiyatınızı aldık. Müşteriye sunulana kadar buradan değiştirebilirsiniz.',
      'presented' =>
        'Fiyatınız müşteriye sunuldu. "Teklifler" bölümünden değiştirebilirsiniz.',
      'selected' =>
        'Müşteri sizi seçti. İşi "Aktif İş" bölümünde görebilirsiniz.',
      'not_selected' => 'Bu iş için başka bir teklif seçildi.',
      'declined' => 'Bu iş için fiyat vermediniz.',
      'closed' => 'Bu iş kapandı.',
      _ => null,
    };
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: titleText(quote.jobTitle)),
              if (quote.isEmergency) const EmergencyBadge(),
            ],
          ),
          const SizedBox(height: 4),
          mutedText(quote.location),
          if (quote.isOpen) ...[
            if (quote.jobDescription.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                quote.jobDescription,
                style: TextStyle(color: AppTheme.textCream, height: 1.4),
              ),
            ],
            const SizedBox(height: 8),
            _QuotePhotos(jobId: quote.jobId),
          ],
          if (statusText != null) ...[
            const SizedBox(height: 8),
            Text(
              statusText,
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          if (!quote.isOpen && quote.price != null) ...[
            const SizedBox(height: 4),
            mutedText('Verdiğiniz fiyat: ${formatTry(quote.price!)}'),
          ],
          if (quote.isOpen) ...[
            const SizedBox(height: 12),
            TextField(
              controller: _price,
              enabled: !_busy,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              style: TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Elinize geçecek tutar (TL)',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _note,
              enabled: !_busy,
              maxLength: 500,
              minLines: 1,
              maxLines: 3,
              style: TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Notunuz',
                helperText: 'Malzeme dahil mi, ne zaman?',
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 4),
            FilledButton(
              onPressed: _busy ? null : _send,
              child: Text(quote.isQuoted ? 'Fiyatı güncelle' : 'Fiyatı gönder'),
            ),
            TextButton(
              onPressed: _busy
                  ? null
                  : () => _run(
                      () => CleanzaQuoteService.instance.decline(quote.jobId),
                      'Bu işi listeden çıkardık.',
                    ),
              child: const Text('Bu işi yapamam'),
            ),
          ],
        ],
      ),
    );
  }
}

class _QuotePhotos extends ConsumerWidget {
  const _QuotePhotos({required this.jobId});

  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final job = ref.watch(jobByIdProvider(jobId)).valueOrNull;
    if (job == null || !job.hasMedia) return const SizedBox.shrink();
    return FutureBuilder<List<JobMediaDisplayItem>>(
      future: JobMediaResolver.resolve(job),
      builder: (context, snap) => (snap.data ?? const []).isEmpty
          ? const SizedBox.shrink()
          : JobMediaGallery(items: snap.data!, jobId: jobId),
    );
  }
}
