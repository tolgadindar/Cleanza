import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../screens/pro_profile_screen.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../auth/controller/auth_provider.dart';
import '../products/product_install_areas.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import 'fixed_price_models.dart';
import 'fixed_price_reminder_card.dart';
import 'fixed_price_service.dart';

String _errorText(Object e) =>
    e is FirebaseFunctionsException ? (e.message ?? 'İşlem tamamlanamadı.') : SafeUserError.messageFor(e);

const _numberKeyboard = TextInputType.number;

/// Usta: "Fiyatlarım". One price per defined job and one service fee per
/// district, both typed as what the usta is paid.
class MyFixedPricesScreen extends ConsumerStatefulWidget {
  const MyFixedPricesScreen({super.key});

  @override
  ConsumerState<MyFixedPricesScreen> createState() => _MyFixedPricesScreenState();
}

class _MyFixedPricesScreenState extends ConsumerState<MyFixedPricesScreen> {
  MyFixedPrices? _mine;
  String? _loadError;
  String _city = '';
  final Map<String, TextEditingController> _prices = {};

  /// One field per district of [_city], the province the usta works in.
  final Map<String, TextEditingController> _fees = {};
  final _bulkFee = TextEditingController();
  bool _termsAccepted = false;
  bool _busy = false;
  bool _dirty = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [..._prices.values, ..._fees.values, _bulkFee]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loadError = null);
    try {
      // Both are needed: a list shown without the saved amounts would wipe
      // them at the next save.
      final loaded = await Future.wait<Object>([
        ProductInstallAreas.load(),
        ref.read(fixedPriceServiceProvider).load(),
      ]);
      final areas = loaded[0] as Map<String, List<String>>;
      final mine = loaded[1] as MyFixedPrices;
      if (!mounted) return;
      setState(() {
        _city = mine.city;
        for (final job in mine.services.expand((s) => s.jobs)) {
          _prices[job.id] = TextEditingController(text: '${mine.prices[job.id] ?? ''}');
        }
        for (final d in [...?areas[mine.city]]..sort(ProductInstallAreas.compareTurkish)) {
          _fees[d] = TextEditingController(text: '${mine.fees[d] ?? ''}');
        }
        _termsAccepted = mine.termsAccepted;
        _mine = mine;
      });
    } catch (e) {
      if (mounted) setState(() => _loadError = _errorText(e));
    }
  }

  void _changed(String _) => setState(() => _dirty = true);

  void _warn(String text) => showThemedSnackBar(context, text, type: FeedbackType.warning);

  /// The filled-in fields as whole lira, or null after telling what is wrong.
  Map<String, int>? _read(Map<String, TextEditingController> fields, String Function(String) label) {
    final out = <String, int>{};
    for (final e in fields.entries) {
      if (e.value.text.trim().isEmpty) continue;
      final amount = parseWholeLira(e.value.text);
      if (amount == null) {
        _warn('${label(e.key)}: tutarı kuruşsuz, rakamla yazın (ör. 400).');
        return null;
      }
      out[e.key] = amount;
    }
    return out;
  }

  String _jobTitle(String id) =>
      _mine!.services.expand((s) => s.jobs).firstWhere((job) => job.id == id).title;

  Future<void> _save() async {
    final prices = _read(_prices, _jobTitle);
    if (prices == null) return;
    final fees = _read(_fees, (d) => d);
    if (fees == null) return;
    if (!_termsAccepted) return _warn('Kaydetmek için kuralları onaylayın.');

    setState(() => _busy = true);
    try {
      final service = ref.read(fixedPriceServiceProvider);
      Future<List<String>> send(List<String> confirmed) => service.save(
            city: _city,
            prices: prices,
            fees: fees,
            acceptedTermsVersion: _mine!.termsVersion,
            confirmedJobIds: confirmed,
          );
      final ask = await send(const []);
      if (ask.isNotEmpty) {
        if (!mounted || !await _confirmPrices(ask, prices)) return;
        await send(ask);
      }
      if (!mounted) return;
      ref.invalidate(fixedPriceReminderProvider);
      setState(() => _dirty = false);
      showThemedSnackBar(
        context,
        prices.isNotEmpty && fees.isEmpty
            ? 'Kaydedildi. Fiyatların görünmesi için en az bir ilçeye servis ücreti yazın.'
            : 'Fiyatlarınız kaydedildi.',
        type: prices.isNotEmpty && fees.isEmpty ? FeedbackType.warning : FeedbackType.success,
      );
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e), type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool> _ask({required String title, required String body, required String yes, required String no}) async =>
      await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: titleText(title),
          content: SingleChildScrollView(child: mutedText(body)),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context, false), child: Text(no)),
            FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(yes)),
          ],
        ),
      ) ??
      false;

  Future<bool> _confirmPrices(List<String> ids, Map<String, int> prices) => _ask(
        title: 'Fiyatlar doğru mu?',
        body: 'Bu tutarlar alışılmışın dışında görünüyor:\n\n'
            '${[for (final id in ids) '${_jobTitle(id)}: ${formatTry(prices[id]!)}'].join('\n')}',
        yes: 'Evet, doğru',
        no: 'Düzelt',
      );

  Future<void> _suggestJob() async {
    final text = await showDialog<String>(context: context, builder: (_) => const _SuggestJobDialog());
    if (text == null || !mounted) return;
    try {
      await ref.read(fixedPriceServiceProvider).suggestJob(text);
      if (mounted) showThemedSnackBar(context, 'Öneriniz ekibe iletildi.', type: FeedbackType.success);
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e), type: FeedbackType.error);
    }
  }

  void _preview() {
    final uid = ref.read(currentUserModelProvider).valueOrNull?.uid;
    if (uid == null) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ProProfileScreen(providerId: uid, initialTab: ProProfileTab.prices, isPreview: true),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final mine = _mine;
    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final leave = await _ask(
          title: 'Kaydetmeden çıkılsın mı?',
          body: 'Yazdığınız değişiklikler kaybolur.',
          yes: 'Çık',
          no: 'Geri dön',
        );
        if (!leave || !context.mounted) return;
        setState(() => _dirty = false);
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (context.mounted) Navigator.of(context).pop();
        });
      },
      child: Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(title: 'Fiyatlarım'),
        bottomNavigationBar: mine == null || !mine.eligible
            ? null
            : SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                  child: FilledButton(
                    onPressed: _busy ? null : _save,
                    child: Text(_busy ? 'Kaydediliyor…' : 'Kaydet'),
                  ),
                ),
              ),
        body: _loadError != null
            ? _Message(text: _loadError!, action: 'Tekrar dene', onTap: _load)
            : mine == null
                ? const Center(child: CircularProgressIndicator())
                : !mine.eligible
                    ? const _Message(
                        text: 'Sabit fiyat yazabilmek için hesabınız onaylı olmalı ve hizmet alanlarınızda '
                            'sabit fiyat yazılabilen bir hizmet bulunmalı.',
                      )
                    : _form(mine),
      ),
    );
  }

  List<Widget> _jobCards(FixedPriceServiceGroup service) => [
        for (final job in service.jobs)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: _JobPriceCard(job: job, controller: _prices[job.id]!, onChanged: _changed),
          ),
      ];

  Widget _form(MyFixedPrices mine) {
    final fees = _fees;
    final style = Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream);
    // Not a lazy list: a phone form of this size builds at once, and a field
    // scrolled away keeps its focus.
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (mine.stale || mine.seen > 0) ...[
            SectionCard(
              key: const Key('fixed_price_activity'),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (mine.seen > 0)
                    titleText('Son 30 günde fiyatlarınız ${mine.seen} kez gösterildi, ${mine.orders} sipariş geldi'),
                  if (mine.shouldReview)
                    mutedText('Sipariş gelmiyorsa iş fiyatlarınızı ve ilçe servis ücretlerinizi gözden geçirin. '
                        'Profilinize iş fotoğrafı eklemek de yardımcı olur.'),
                  if (mine.stale)
                    mutedText('Fiyatlarınız 60 gündür onaylanmadığı için müşteriye gösterilmiyor. '
                        'Kontrol edip Kaydet’e basın.'),
                ],
              ),
            ),
            const SizedBox(height: 16),
          ],
          if (mine.tier case final tier?) ...[_TierCard(tier: tier), const SizedBox(height: 16)],
          mutedText('Yaptığınız işlere size ödenecek tutarı yazın. Boş bıraktığınız iş listede görünmez. '
              'İstediğiniz zaman değiştirebilirsiniz.'),
          for (final service in mine.services) ...[
            const SizedBox(height: 16),
            if (mine.services.length == 1) ...[
              titleText(service.name),
              ..._jobCards(service),
            ] else
              Material(
                type: MaterialType.transparency,
                child: ExpansionTile(
                  // Not a PageStorageKey: the text fields inside would restore its bool.
                  key: ValueKey('fixed-price-${service.name}'),
                  // Closed groups keep their amounts: Kaydet reads all of them.
                  maintainState: true,
                  initiallyExpanded: service == mine.services.first,
                  tilePadding: EdgeInsets.zero,
                  shape: const Border(),
                  iconColor: AppTheme.accentMustard,
                  collapsedIconColor: AppTheme.accentMustard,
                  title: titleText(service.name),
                  subtitle: mutedText('${service.jobs.length} işten '
                      '${service.jobs.where((j) => _prices[j.id]!.text.trim().isNotEmpty).length} tanesine fiyat yazdınız'),
                  children: _jobCards(service),
                ),
              ),
          ],
          const SizedBox(height: 8),
          TextButton.icon(
            onPressed: _suggestJob,
            icon: const Icon(Icons.add),
            label: const Text('Yaptığım iş listede yok'),
          ),
          const SizedBox(height: 16),
          titleText('İlçelere göre servis ücreti'),
          const SizedBox(height: 4),
          mutedText('Gidiş için size ödenecek tutar. Bir siparişte kaç iş olursa olsun bir kez eklenir. '
              'Ücretsiz gidiyorsanız 0 yazın, gitmediğiniz ilçeyi boş bırakın.'),
          const SizedBox(height: 12),
          mutedText('Hizmet iliniz: $_city. İlinizi Çalışma Bölgeleri ekranından değiştirebilirsiniz.'),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _bulkFee,
                  style: style,
                  keyboardType: _numberKeyboard,
                  decoration: const InputDecoration(
                    labelText: 'Boş ilçelere yaz (TL)',
                    border: OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                onPressed: () => setState(() {
                  if (_bulkFee.text.trim().isEmpty) return;
                  for (final c in fees.values) {
                    if (c.text.trim().isEmpty) c.text = _bulkFee.text.trim();
                  }
                  _dirty = true;
                }),
                child: const Text('Uygula'),
              ),
            ],
          ),
          const SizedBox(height: 12),
          for (final e in fees.entries)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(e.key, style: style),
                        Text(
                          switch (parseWholeLira(e.value.text)) {
                            null => e.value.text.trim().isEmpty ? 'Gitmiyorum' : 'Tutar okunamadı',
                            0 => 'Ücretsiz gidiyorum',
                            _ => 'Servis ücreti alıyorum',
                          },
                          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.65), fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                  _AmountField(key: ValueKey('fee-${e.key}'), controller: e.value, onChanged: _changed),
                ],
              ),
            ),
          if (!mine.termsAccepted) ...[
            const SizedBox(height: 8),
            SectionCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  titleText('Sabit fiyat kuralları'),
                  for (final item in mine.terms)
                    Padding(padding: const EdgeInsets.only(top: 8), child: mutedText('• $item')),
                  Material(
                    type: MaterialType.transparency,
                    child: CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: _termsAccepted,
                      onChanged: (v) => setState(() => _termsAccepted = v ?? false),
                      title: Text('Okudum, kabul ediyorum', style: style),
                    ),
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: _dirty ? null : _preview,
            icon: const Icon(Icons.visibility_outlined),
            label: Text(_dirty ? 'Önizleme için önce kaydedin' : 'Müşterinin göreceği sayfa'),
          ),
        ],
      ),
    );
  }
}

/// The usta's tier, what the next one takes and the jobs it opens.
class _TierCard extends StatelessWidget {
  const _TierCard({required this.tier});
  final MyUstaTier tier;

  @override
  Widget build(BuildContext context) => SectionCard(
        key: const Key('usta_tier_card'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            titleText('Kademeniz: ${tier.label}'),
            if (tier.nextLabel != null) ...[
              const SizedBox(height: 8),
              mutedText('${tier.nextLabel} olmak için:'),
              for (final step in tier.steps)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        step.done ? Icons.check_circle : Icons.radio_button_unchecked,
                        size: 18,
                        color: AppTheme.accentMustard,
                        semanticLabel: step.done ? 'Tamam' : 'Eksik',
                      ),
                      const SizedBox(width: 8),
                      Expanded(child: Text(step.text, style: TextStyle(color: AppTheme.textCream))),
                    ],
                  ),
                ),
            ],
            for (final group in tier.locked) ...[
              const SizedBox(height: 12),
              mutedText('${group.label} olunca fiyat yazabileceğiniz işler: ${group.jobs.join(', ')}'),
            ],
          ],
        ),
      );
}

class _JobPriceCard extends StatelessWidget {
  const _JobPriceCard({required this.job, required this.controller, required this.onChanged});
  final FixedPriceJob job;
  final TextEditingController controller;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final total = customerTotalFor(parseWholeLira(controller.text));
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  job.title,
                  style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
                ),
              ),
              const SizedBox(width: 8),
              _AmountField(key: ValueKey('price-${job.id}'), controller: controller, onChanged: onChanged),
            ],
          ),
          const SizedBox(height: 8),
          mutedText('Dahil: ${job.includes}'),
          mutedText('Hariç: ${job.excludes}'),
          if (total != null) ...[
            const SizedBox(height: 8),
            Text(
              'Müşteri öder: ${formatTry(total)} (servis ücreti ayrıca eklenir)',
              style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700),
            ),
          ],
        ],
      ),
    );
  }
}

class _AmountField extends StatelessWidget {
  const _AmountField({super.key, required this.controller, required this.onChanged});
  final TextEditingController controller;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 120,
        child: TextField(
          controller: controller,
          onChanged: onChanged,
          style: TextStyle(color: AppTheme.textCream),
          keyboardType: _numberKeyboard,
          decoration: const InputDecoration(isDense: true, suffixText: 'TL', border: OutlineInputBorder()),
        ),
      );
}

class _SuggestJobDialog extends StatefulWidget {
  const _SuggestJobDialog();

  @override
  State<_SuggestJobDialog> createState() => _SuggestJobDialogState();
}

class _SuggestJobDialogState extends State<_SuggestJobDialog> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: titleText('Hangi işi ekleyelim?'),
        content: TextField(
          controller: _text,
          autofocus: true,
          maxLength: 200,
          maxLines: 3,
          onChanged: (_) => setState(() {}),
          style: TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(hintText: 'Ör. duşakabin montajı', border: OutlineInputBorder()),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Vazgeç')),
          FilledButton(
            onPressed: _text.text.trim().length < 5 ? null : () => Navigator.pop(context, _text.text.trim()),
            child: const Text('Gönder'),
          ),
        ],
      );
}

class _Message extends StatelessWidget {
  const _Message({required this.text, this.action, this.onTap});
  final String text;
  final String? action;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              mutedText(text),
              if (action != null) ...[
                const SizedBox(height: 12),
                FilledButton(onPressed: onTap, child: Text(action!)),
              ],
            ],
          ),
        ),
      );
}
