import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../job_create/job_intake_wizard_screen.dart';
import '../job_create/models/job_intake_models.dart';
import '../job_create/widgets/intake_question_field.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import 'fixed_price_models.dart';
import 'fixed_price_order.dart';
import 'fixed_price_service.dart';

/// The basket at one usta's fixed prices: jobs, quantities and the scope
/// questions. The photo, address, login and legal steps are the job form's.
class FixedPriceOrderScreen extends ConsumerStatefulWidget {
  const FixedPriceOrderScreen({
    super.key,
    required this.providerId,
    required this.prices,
    required this.district,
    required this.firstJobId,
    this.onContinue,
  });

  final String providerId;

  /// With a non-null [PublicProviderPrices.order].
  final PublicProviderPrices prices;
  final String district;
  final String firstJobId;

  /// Replaces the job form in tests.
  final void Function(FixedPriceOrderDraft draft)? onContinue;

  @override
  ConsumerState<FixedPriceOrderScreen> createState() => _FixedPriceOrderScreenState();
}

class _FixedPriceOrderScreenState extends ConsumerState<FixedPriceOrderScreen> {
  late final FixedPriceOrderOptions _order = widget.prices.order!;

  /// Every orderable job this usta has a price for, with its service name.
  late final Map<String, ({FixedPriceJob job, String service})> _jobs = {
    for (final group in widget.prices.services)
      for (final job in group.jobs)
        if (_order.questions.containsKey(job.id)) job.id: (job: job, service: group.name),
  };
  late final Map<String, int> _quantities = {widget.firstJobId: 1};
  final Map<String, Map<String, String>> _answers = {};
  late String _district = widget.district;

  num? _total;
  FixedPriceFeeConsent? _feeConsent;
  bool _feeAccepted = false;
  String? _error;

  /// Only the newest quote may write the total.
  int _quoteRound = 0;
  bool _sent = false;

  @override
  void initState() {
    super.initState();
    _quote();
  }

  Future<void> _quote() async {
    final round = ++_quoteRound;
    setState(() {
      _total = null;
      _error = null;
    });
    FixedPriceQuote? quote;
    String? error;
    try {
      quote = await ref.read(fixedPriceServiceProvider).quoteOrder(
            providerId: widget.providerId,
            district: _district,
            quantities: Map.of(_quantities),
          );
    } catch (e) {
      error = (e is FirebaseFunctionsException && e.code == 'failed-precondition' ? e.message : null) ??
          SafeUserError.messageFor(e, fallback: 'Tutar şu an hesaplanamadı.');
    }
    if (!mounted || round != _quoteRound) return;
    setState(() {
      _total = quote?.total;
      _error = error;
      // Another fee needs another yes.
      if (quote != null) {
        if (!(quote.feeConsent?.sameAs(_feeConsent) ?? false)) _feeAccepted = false;
        _feeConsent = quote.feeConsent;
      }
    });
  }

  void _setQuantity(String jobId, int quantity) {
    if (quantity < 1) {
      _quantities.remove(jobId);
      _answers.remove(jobId);
    } else {
      _quantities[jobId] = quantity;
    }
    _quote();
  }

  OrderAnswerOption? _answer(String jobId, OrderQuestion question) =>
      question.options.where((o) => o.id == _answers[jobId]?[question.id]).firstOrNull;

  Iterable<OrderAnswerOption?> get _allAnswers => [
        for (final id in _quantities.keys)
          for (final question in _order.questions[id]!) _answer(id, question),
      ];

  Future<void> _continue() async {
    final ids = _quantities.keys;
    final draft = FixedPriceOrderDraft(
      providerId: widget.providerId,
      providerName: widget.prices.name,
      city: widget.prices.city,
      district: _district,
      categoryName: ids.every((id) => _jobs[id]!.service == 'Elektrik') ? 'Elektrik' : 'Montaj',
      title: [
        for (final id in ids)
          _quantities[id] == 1 ? _jobs[id]!.job.title : '${_jobs[id]!.job.title} (${_quantities[id]} adet)',
      ].join(', '),
      quantities: Map.of(_quantities),
      answers: {
        for (final e in _answers.entries) e.key: Map.of(e.value),
      },
      answerLines: {
        for (final id in ids)
          for (final question in _order.questions[id]!)
            ids.length == 1 ? question.text : '${_jobs[id]!.job.title}: ${question.text}': _answer(id, question)!.label,
      },
      total: _total!,
      feeConsent: _feeConsent,
    );
    final onContinue = widget.onContinue;
    if (onContinue != null) return onContinue(draft);
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => JobIntakeWizardScreen(
          categoryName: draft.categoryName,
          fixedPriceOrder: draft,
          onPublished: (_) {
            if (mounted) setState(() => _sent = true);
          },
        ),
      ),
    );
    // The usta may have changed the price meanwhile.
    if (mounted && !_sent) unawaited(_quote());
  }

  @override
  Widget build(BuildContext context) {
    final blocked = _allAnswers.any((a) => a?.blocks != null);
    final complete = _allAnswers.every((a) => a != null);
    final more = [for (final id in _jobs.keys) if (!_quantities.containsKey(id)) id];
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
        title: const Text('Hazır fiyattan sipariş'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 640),
            child: _sent
                ? Padding(
                    padding: const EdgeInsets.all(24),
                    child: mutedText('Siparişiniz ustaya iletildi. İşlerim bölümünden takip edebilirsiniz.'),
                  )
                : Column(
                    children: [
                      Expanded(
                        child: ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            if (widget.prices.name.isNotEmpty) titleText(widget.prices.name),
                            const SizedBox(height: 12),
                            DropdownButtonFormField<String>(
                              initialValue: _district,
                              isExpanded: true,
                              dropdownColor: AppTheme.surfaceOlive,
                              style: Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream),
                              decoration:
                                  const InputDecoration(labelText: 'İşin yapılacağı ilçe', border: OutlineInputBorder()),
                              items: [for (final d in _order.districts) DropdownMenuItem(value: d, child: Text(d))],
                              onChanged: (d) {
                                _district = d!;
                                _quote();
                              },
                            ),
                            for (final id in _quantities.keys) ...[const SizedBox(height: 12), _jobCard(id)],
                            if (more.isNotEmpty) ...[
                              const SizedBox(height: 16),
                              mutedText('Aynı gelişte yapılacak başka iş ekleyin. Servis ücreti bir kez alınır.'),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                children: [
                                  for (final id in more)
                                    ActionChip(
                                      avatar: const Icon(Icons.add, size: 18),
                                      label: Text(_jobs[id]!.job.title),
                                      onPressed: () => _setQuantity(id, 1),
                                    ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                      _footer(canContinue: complete && !blocked && _total != null && (_feeConsent == null || _feeAccepted), blocked: blocked),
                    ],
                  ),
          ),
        ),
      ),
    );
  }

  Widget _jobCard(String id) {
    final job = _jobs[id]!.job;
    final quantity = _quantities[id]!;
    return SectionCard(
      key: ValueKey('order_job_$id'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: titleText(job.title)),
              IconButton(
                tooltip: quantity == 1 ? 'Çıkar' : 'Azalt',
                color: AppTheme.textCream,
                onPressed: quantity == 1 && _quantities.length == 1 ? null : () => _setQuantity(id, quantity - 1),
                icon: Icon(quantity == 1 ? Icons.delete_outline : Icons.remove_circle_outline),
              ),
              Text('$quantity', style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
              IconButton(
                tooltip: 'Artır',
                color: AppTheme.textCream,
                onPressed: quantity >= _order.maxQuantity ? null : () => _setQuantity(id, quantity + 1),
                icon: const Icon(Icons.add_circle_outline),
              ),
            ],
          ),
          mutedText('Dahil: ${job.includes}'),
          mutedText('Hariç: ${job.excludes}'),
          for (final question in _order.questions[id]!) ...[
            const SizedBox(height: 16),
            IntakeOptionPicker(
              label: question.text,
              options: [for (final o in question.options) IntakeOption(id: o.id, label: o.label)],
              selectedId: _answers[id]?[question.id],
              onSelected: (answer) => setState(() => (_answers[id] ??= {})[question.id] = answer),
            ),
            if (_answer(id, question)?.blocks case final reason?)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(reason, style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w600)),
              ),
          ],
        ],
      ),
    );
  }

  Widget _footer({required bool canContinue, required bool blocked}) => Material(
        color: AppTheme.surfaceOlive,
        child: Padding(padding: const EdgeInsets.all(16), child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_error != null)
              Row(
                children: [
                  Expanded(child: Text(_error!, style: TextStyle(color: AppTheme.textCream))),
                  TextButton(onPressed: _quote, child: const Text('Tekrar dene')),
                ],
              )
            else
              Row(
                children: [
                  Expanded(
                    child: Text('Toplam', style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700)),
                  ),
                  _total == null
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : Text(
                          formatTry(_total!),
                          style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 22),
                        ),
                ],
              ),
            const SizedBox(height: 4),
            mutedText('Servis ücreti, Cleanza hizmet bedeli ve KDV’si içindedir. '
                'Şimdi ödeme alınmaz; usta fotoğrafınıza bakıp onaylayınca ödersiniz.'),
            if (_feeConsent case final consent? when !blocked)
              CheckboxListTile(
                key: const Key('fee_consent'),
                value: _feeAccepted,
                onChanged: (value) => setState(() => _feeAccepted = value ?? false),
                controlAffinity: ListTileControlAffinity.leading,
                contentPadding: EdgeInsets.zero,
                dense: true,
                activeColor: AppTheme.accentMustard,
                title: Text(consent.text, style: TextStyle(color: AppTheme.textCream, fontSize: 13)),
              ),
            const SizedBox(height: 12),
            blocked
                ? FilledButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => JobIntakeWizardScreen(categoryName: _blockedService()),
                      ),
                    ),
                    child: const Text('Talep oluştur'),
                  )
                : FilledButton(
                    onPressed: canContinue ? _continue : null,
                    child: const Text('Fotoğraf ve adrese geç'),
                  ),
          ],
        )),
      );

  /// The service of the first job that does not fit the fixed price.
  String _blockedService() => _jobs[_quantities.keys.firstWhere(
        (id) => _order.questions[id]!.any((q) => _answer(id, q)?.blocks != null),
      )]!
          .service;
}
