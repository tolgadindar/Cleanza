import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../screens/crm/widgets/crm_cleanza_invite.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import 'cleanza_quote.dart';

/// Staff side of cleanza_quote_requests.ts: ask ustas, compare, pick one.
/// Pops with true once a price is picked.
class CrmCleanzaQuotesDialog extends StatefulWidget {
  const CrmCleanzaQuotesDialog({
    super.key,
    required this.job,
    this.loadCandidates = loadCrmInviteCandidates,
  });

  final JobCard job;
  final Future<List<CrmInviteCandidate>> Function() loadCandidates;

  @override
  State<CrmCleanzaQuotesDialog> createState() => _CrmCleanzaQuotesDialogState();
}

class _CrmCleanzaQuotesDialogState extends State<CrmCleanzaQuotesDialog> {
  late final _quotes = CleanzaQuoteService.instance.watchForJob(widget.job.id);
  bool _busy = false;

  /// Shown inside the dialog: a snack bar would sit behind it.
  String? _message;

  Future<void> _run(Future<String?> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    String? message;
    try {
      message = await action();
    } catch (e) {
      message =
          (e is FirebaseFunctionsException ? e.message : null) ??
          SafeUserError.messageFor(e);
    }
    if (mounted) {
      setState(() {
        _busy = false;
        _message = message;
      });
    }
  }

  Future<void> _ask(List<CleanzaQuote> quotes) => _run(() async {
    final open = {for (final q in quotes) if (q.isOpen) q.providerId};
    final candidates = [
      for (final c in await widget.loadCandidates())
        if (!open.contains(c.provider.uid)) c,
    ];
    if (!mounted) return null;
    final picked = await showDialog<List<String>>(
      context: context,
      builder: (_) => CrmInviteProviderDialog(
        job: widget.job,
        candidates: candidates,
        maxSelected: CleanzaQuote.maxOpen - open.length,
        title: 'Fiyat İstenecek Ustalar',
        description:
            'Ustalar işi adres ve müşteri bilgisi olmadan görür, '
            'birbirlerinin fiyatını görmez.',
        confirmLabel: 'Fiyat İste',
      ),
    );
    if (picked == null) return null;
    final problems = await CleanzaQuoteService.instance.request(
      widget.job.id,
      picked,
    );
    final names = {for (final c in candidates) c.provider.uid: c.name};
    return problems.isEmpty
        ? '${picked.length} ustadan fiyat istendi.'
        : [
            for (final p in problems.entries) '${names[p.key]}: ${p.value}',
          ].join('\n');
  });

  Future<void> _pick(CleanzaQuote quote) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Bu fiyatı seç'),
        content: Text(
          '${quote.providerName}\n'
          'Ustanın alacağı: ${formatTry(quote.price!)}\n'
          'Müşterinin ödeyeceği: ${formatTry(quote.customerTotal ?? 0)}\n\n'
          'Müşteriye teklif SMS ile gider, usta bu işe ayrılır. '
          'Diğer fiyatlar kapanır.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Seç ve müşteriye gönder'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    await _run(() async {
      await CleanzaQuoteService.instance.select(quote);
      if (mounted) Navigator.pop(context, true);
      return null;
    });
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<CleanzaQuote>>(
      stream: _quotes,
      builder: (context, snap) {
        final quotes = snap.data ?? const <CleanzaQuote>[];
        final open = quotes.where((q) => q.isOpen).length;
        return AlertDialog(
          title: const Text('Ustalardan Fiyat Topla'),
          content: SizedBox(
            width: 460,
            height: 440,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  [
                    widget.job.title,
                    widget.job.district ?? '',
                    widget.job.city ?? '',
                  ].where((s) => s.isNotEmpty).join(', '),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: snap.hasError
                      ? const Center(child: Text('Fiyatlar yüklenemedi.'))
                      : !snap.hasData
                      ? const Center(child: CircularProgressIndicator())
                      : quotes.isEmpty
                      ? const Center(
                          child: Text(
                            'Henüz fiyat istenmedi. En çok 5 ustadan '
                            'aynı anda fiyat isteyebilirsiniz.',
                            textAlign: TextAlign.center,
                          ),
                        )
                      : ListView(
                          children: [for (final q in quotes) _row(q)],
                        ),
                ),
                if (_message != null)
                  Text(
                    _message!,
                    style: TextStyle(
                      color: AppTheme.accentMustard,
                      fontSize: 12,
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Kapat'),
            ),
            FilledButton(
              onPressed: _busy || !snap.hasData || open >= CleanzaQuote.maxOpen
                  ? null
                  : () => _ask(quotes),
              child: const Text('Usta Ekle'),
            ),
          ],
        );
      },
    );
  }

  Widget _row(CleanzaQuote quote) {
    final note = quote.note ?? '';
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(quote.providerName),
      subtitle: Text(
        quote.isQuoted
            ? 'Usta ${formatTry(quote.price!)}, müşteri '
                  '${formatTry(quote.customerTotal ?? 0)}'
                  '${note.isEmpty ? '' : '\n$note'}'
            : switch (quote.status) {
                'requested' => 'Fiyat bekleniyor',
                'declined' => 'Bu işi yapamayacağını bildirdi',
                'selected' => 'Seçildi',
                'not_selected' => 'Seçilmedi',
                _ => 'Kapandı',
              },
      ),
      trailing: quote.isQuoted
          ? OutlinedButton(
              onPressed: _busy ? null : () => _pick(quote),
              child: const Text('Seç'),
            )
          : null,
    );
  }
}
