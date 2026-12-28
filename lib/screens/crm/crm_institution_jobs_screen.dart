import 'dart:convert';
import 'dart:math';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../features/products/pdf_picker.dart';
import '../../features/products/product_marketplace_models.dart';
import '../../features/products/widgets/product_ui.dart';
import '../../models/staff_model.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';

/// One request to the `institutionJobs` callable; replaced in widget tests.
typedef InstitutionCall = Future<Map<String, dynamic>> Function(Map<String, dynamic> data);

Future<Map<String, dynamic>> _callServer(Map<String, dynamic> data) async {
  final result = await FirebaseFunctions.instanceFor(region: 'us-central1').httpsCallable('institutionJobs').call(data);
  return Map<String, dynamic>.from(result.data as Map);
}

/// The steps in order, by server name (institution_jobs_core.ts).
const _stageTitles = {
  'usta_price': 'Usta fiyatı',
  'bid': 'Teklif',
  'contract': 'Sözleşme',
  'work': 'İş ve kabul',
  'invoice': 'Fatura',
  'money': 'Kurumdan para',
  'payout': 'Ustaya ödeme',
};
const _closedTitles = {'paid': 'Tamamlandı', 'lost': 'Kaybedildi', 'cancelled': 'İptal'};

const _documentTitles = {
  'contract': 'Sözleşme ya da sipariş yazısı',
  'subcontractor_approval': 'Alt yüklenici onayı',
  'acceptance': 'Kabul belgesi',
  'our_invoice': 'Bizim faturamız',
  'usta_invoice': 'Ustanın faturası',
  'incoming_receipt': 'Gelen para dekontu',
  'payout_receipt': 'Usta ödeme dekontu',
};

enum _Kind { money, date, text, tenths, basis }

class _Field {
  const _Field(this.key, this.label, this.kind, {this.optional = false, this.future = false});
  final String key;
  final String label;
  final _Kind kind;
  final bool optional;
  final bool future;
}

class _Step {
  const _Step({required this.button, this.documents = const [], this.fields = const []});
  final String button;
  final List<String> documents;
  final List<_Field> fields;
}

const _steps = {
  'usta_price': _Step(
    button: 'Fiyatı kaydet',
    fields: [_Field('ustaNetMinor', 'Ustanın fiyatı (KDV hariç, TL)', _Kind.money)],
  ),
  'bid': _Step(
    button: 'Teklif verildi',
    fields: [
      _Field('shareMinor', 'Cleanza payı (KDV hariç, TL)', _Kind.money),
      _Field('extraCostMinor', 'Masraf: damga vergisi, teminat (TL)', _Kind.money, optional: true),
      _Field('customerWithholdingTenths', 'Kurumun KDV tevkifatı', _Kind.tenths),
      _Field('ustaWithholdingTenths', 'Ustaya KDV tevkifatı', _Kind.tenths),
      _Field('bidDate', 'Teklif tarihi', _Kind.date),
    ],
  ),
  'contract': _Step(
    button: 'Sözleşme tamam',
    documents: ['contract', 'subcontractor_approval'],
    fields: [
      _Field('ustaBasis', 'Usta hangi izinle çalışacak?', _Kind.basis),
      _Field('contractDate', 'Sözleşme tarihi', _Kind.date),
    ],
  ),
  'work': _Step(
    button: 'İş kabul edildi',
    documents: ['acceptance'],
    fields: [_Field('acceptanceDate', 'Kabul tarihi', _Kind.date)],
  ),
  'invoice': _Step(
    button: 'Faturalar tamam',
    documents: ['our_invoice', 'usta_invoice'],
    fields: [
      _Field('ourInvoiceNo', 'Bizim fatura numaramız', _Kind.text),
      _Field('ourInvoiceDate', 'Bizim fatura tarihimiz', _Kind.date),
      _Field('ustaInvoiceNo', 'Ustanın fatura numarası', _Kind.text),
      _Field('ustaInvoiceDate', 'Ustanın fatura tarihi', _Kind.date),
      _Field('expectedPaymentDate', 'Beklenen ödeme günü', _Kind.date, future: true),
    ],
  ),
  'money': _Step(
    button: 'Para geldi',
    documents: ['incoming_receipt'],
    fields: [
      _Field('receivedMinor', 'Hesaba gelen tutar (TL)', _Kind.money),
      _Field('receivedDate', 'Geldiği gün', _Kind.date),
      _Field('differenceNote', 'Tutar farklıysa nedeni', _Kind.text, optional: true),
    ],
  ),
  'payout': _Step(
    button: 'Ustaya ödendi',
    documents: ['payout_receipt'],
    fields: [_Field('paidDate', 'Ödeme günü', _Kind.date)],
  ),
};

const _bases = {
  'institution_approved': 'Kurum ustayı yazılı onayladı',
  'contract_allows': 'Sözleşme alt yükleniciye izin veriyor',
};

String _day(DateTime d) => '${d.year}-${'${d.month}'.padLeft(2, '0')}-${'${d.day}'.padLeft(2, '0')}';

String _dayTr(Object? day) {
  final parts = '${day ?? ''}'.split('-');
  return parts.length == 3 ? '${parts[2]}.${parts[1]}.${parts[0]}' : '—';
}

int _minor(Object? v) => v is num ? v.toInt() : 0;

String _tl(Object? minor) {
  final value = _minor(minor);
  return value < 0 ? '-${formatTry(-value / 100)}' : formatTry(value / 100);
}

String _errorText(Object e) =>
    e is FirebaseFunctionsException ? (e.message ?? 'İşlem yapılamadı.') : SafeUserError.messageFor(e);

/// Kurum işleri (TCDD gibi): teklif, sözleşme, fatura, IBAN'a gelen para ve
/// ustaya ödeme. Yalnız ekip görür; sistem para göndermez, kaydını tutar.
class CrmInstitutionJobsScreen extends StatefulWidget {
  const CrmInstitutionJobsScreen({super.key, required this.staff, this.call = _callServer});

  final StaffModel staff;
  final InstitutionCall call;

  @override
  State<CrmInstitutionJobsScreen> createState() => _CrmInstitutionJobsScreenState();
}

class _CrmInstitutionJobsScreenState extends State<CrmInstitutionJobsScreen> {
  // Kept while reloading, so a half-filled step is not thrown away.
  List<Map<String, dynamic>>? _jobs;
  String? _error;
  bool _includeTest = false;

  bool get _allowed => CrmPermissionGuard.canViewAccounting(widget.staff);

  @override
  void initState() {
    super.initState();
    if (_allowed) _load();
  }

  Future<void> _load() async {
    final includeTest = _includeTest;
    try {
      final result = await widget.call({'action': 'list', 'includeTest': includeTest});
      if (!mounted || includeTest != _includeTest) return;
      setState(() {
        _error = null;
        _jobs = [for (final j in result['jobs'] as List) Map<String, dynamic>.from(j as Map)];
      });
    } catch (e) {
      if (mounted && includeTest == _includeTest) setState(() => _error = _errorText(e));
    }
  }

  Future<void> _create() async {
    final created = await showDialog<bool>(
      context: context,
      builder: (_) => _NewJobDialog(call: widget.call, includeTest: _includeTest),
    );
    if (created == true) await _load();
  }

  @override
  Widget build(BuildContext context) {
    if (!_allowed) return const Center(child: Text('Muhasebe görüntüleme yetkisi gerekli.'));
    final jobs = _jobs;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Kurum İşleri',
        actions: [IconButton(onPressed: _load, tooltip: 'Yenile', icon: const Icon(Icons.refresh))],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          mutedText('Kurum bizim IBAN’a öder, ustanın parası aynı gün gönderilir. '
              'Sistem para göndermez; havaleyi bankadan siz yaparsınız.'),
          const SizedBox(height: 12),
          Wrap(
            spacing: 12,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              FilledButton.icon(onPressed: _create, icon: const Icon(Icons.add), label: const Text('Yeni kurum işi')),
              FilterChip(
                label: const Text('Test kayıtları'),
                selected: _includeTest,
                onSelected: (v) {
                  setState(() {
                    _includeTest = v;
                    _jobs = null;
                  });
                  _load();
                },
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(_error!, style: TextStyle(color: CleanzaColors.error)),
            ),
          if (jobs == null && _error == null) const Center(child: CircularProgressIndicator()),
          if (jobs != null && jobs.isEmpty) mutedText('Henüz kurum işi yok.'),
          for (final job in jobs ?? const <Map<String, dynamic>>[]) ...[
            // A new stage is a new form.
            InstitutionJobCard(
              key: ValueKey('${job['id']}_${job['stage']}'),
              job: job,
              call: widget.call,
              onChanged: _load,
            ),
            const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class _NewJobDialog extends StatefulWidget {
  const _NewJobDialog({required this.call, required this.includeTest});
  final InstitutionCall call;
  final bool includeTest;

  @override
  State<_NewJobDialog> createState() => _NewJobDialogState();
}

class _NewJobDialogState extends State<_NewJobDialog> {
  final _institution = TextEditingController();
  final _title = TextEditingController();
  // One id per form: a repeated tap cannot open the job twice.
  final _requestId = List.generate(20, (_) => Random.secure().nextInt(36).toRadixString(36)).join();
  List<Map<String, dynamic>>? _providers;
  String? _providerId;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    widget.call({'action': 'providers', 'includeTest': widget.includeTest}).then((result) {
      if (!mounted) return;
      setState(() => _providers = [
            for (final p in result['providers'] as List) Map<String, dynamic>.from(p as Map),
          ]);
    }).catchError((Object e) {
      if (mounted) setState(() => _error = _errorText(e));
    });
  }

  @override
  void dispose() {
    _institution.dispose();
    _title.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.call({
        'action': 'create',
        'requestId': _requestId,
        'institutionName': _institution.text.trim(),
        'title': _title.text.trim(),
        'providerId': _providerId ?? '',
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = _errorText(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Yeni kurum işi'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(controller: _institution, decoration: const InputDecoration(labelText: 'Kurum (ör. TCDD)')),
              const SizedBox(height: 8),
              TextField(controller: _title, decoration: const InputDecoration(labelText: 'Yapılacak iş')),
              const SizedBox(height: 16),
              if (_providers == null && _error == null)
                const Center(child: CircularProgressIndicator())
              else
                DropdownMenu<String>(
                  expandedInsets: EdgeInsets.zero,
                  enableFilter: true,
                  requestFocusOnTap: true,
                  menuHeight: 260,
                  label: const Text('Usta (adını yazarak arayın)'),
                  dropdownMenuEntries: [
                    for (final p in _providers ?? const <Map<String, dynamic>>[])
                      DropdownMenuEntry(value: '${p['id']}', label: '${p['name']}'),
                  ],
                  onSelected: (id) => _providerId = id,
                ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: TextStyle(color: CleanzaColors.error)),
              ],
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: _busy ? null : () => Navigator.pop(context, false), child: const Text('Vazgeç')),
        FilledButton(onPressed: _busy ? null : _save, child: const Text('Kaydet')),
      ],
    );
  }
}

/// One job: what is known so far and the form of the step it waits for.
class InstitutionJobCard extends StatefulWidget {
  const InstitutionJobCard({super.key, required this.job, required this.call, required this.onChanged});

  final Map<String, dynamic> job;
  final InstitutionCall call;
  final Future<void> Function() onChanged;

  @override
  State<InstitutionJobCard> createState() => _InstitutionJobCardState();
}

class _InstitutionJobCardState extends State<InstitutionJobCard> {
  final _controllers = <String, TextEditingController>{};
  final _values = <String, Object?>{};
  Map<String, dynamic>? _preview;
  bool _busy = false;

  Map<String, dynamic> get _job => widget.job;
  String get _stage => '${_job['stage']}';
  _Step? get _step => _steps[_stage];
  Set<String> get _documents => {for (final d in _job['documents'] as List? ?? const []) '$d'};

  TextEditingController _controller(String key) => _controllers.putIfAbsent(key, TextEditingController.new);

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<bool> _run(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
      return true;
    } catch (e) {
      if (mounted) showThemedSnackBar(context, _errorText(e), type: FeedbackType.error);
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Map<String, dynamic> _request(String action) => {'action': action, 'id': _job['id'], 'stage': _stage};

  /// The step's fields as the server expects them; throws a plain message for
  /// an amount that cannot be read.
  Map<String, dynamic>? _formData() {
    final data = <String, dynamic>{};
    for (final f in _step!.fields) {
      switch (f.kind) {
        case _Kind.money:
          final raw = _controller(f.key).text.trim();
          if (raw.isEmpty && f.optional) continue;
          final amount = parseTlAmount(raw);
          if (amount == null) {
            showThemedSnackBar(context, '${f.label}: tutarı yazın (ör. 1.500,50).', type: FeedbackType.error);
            return null;
          }
          data[f.key] = (amount * 100).round();
        case _Kind.text:
          data[f.key] = _controller(f.key).text.trim();
        case _Kind.date || _Kind.tenths || _Kind.basis:
          data[f.key] = _values[f.key];
      }
    }
    return data;
  }

  Future<void> _calculate() async {
    final form = _formData();
    if (form == null) return;
    await _run(() async {
      final result = await widget.call({..._request('preview'), ...form});
      if (mounted) setState(() => _preview = Map<String, dynamic>.from(result['amounts'] as Map));
    });
  }

  Future<void> _complete() async {
    final form = _formData();
    if (form == null) return;
    await _run(() async {
      await widget.call({..._request('complete'), ...form});
      await widget.onChanged();
    });
  }

  Future<void> _upload(String kind) async {
    final bytes = await pickPdf(accept: 'application/pdf,image/jpeg,image/png');
    if (bytes == null || !mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      showThemedSnackBar(context, 'Dosya 5 MB’tan büyük olamaz.', type: FeedbackType.error);
      return;
    }
    await _run(() async {
      await widget.call({..._request('upload'), 'kind': kind, 'fileBase64': base64Encode(bytes)});
      await widget.onChanged();
    });
  }

  Future<void> _open(String kind) => _run(() async {
        final result = await widget.call({..._request('document'), 'kind': kind});
        await launchUrl(Uri.parse('${result['url']}'), mode: LaunchMode.externalApplication);
      });

  Future<DateTime?> _pickDay({bool future = false}) {
    final now = DateTime.now();
    return showDatePicker(
      context: context,
      initialDate: now,
      firstDate: DateTime(2026),
      lastDate: future ? DateTime(now.year + 1, now.month, now.day) : now,
    );
  }

  Future<void> _taxClearance() async {
    final picked = await _pickDay();
    if (picked == null || !mounted) return;
    await _run(() async {
      await widget.call({..._request('taxClearance'), 'taxClearanceDate': _day(picked)});
      await widget.onChanged();
    });
  }

  Future<void> _withReason(String title, Map<String, dynamic> request) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: TextField(controller: controller, autofocus: true, decoration: const InputDecoration(labelText: 'Neden')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Vazgeç')),
          FilledButton(onPressed: () => Navigator.pop(ctx, controller.text.trim()), child: const Text('Onayla')),
        ],
      ),
    );
    if (reason == null || !mounted) return;
    await _run(() async {
      await widget.call({...request, 'reason': reason});
      await widget.onChanged();
    });
  }

  Widget _amount(String label, Object? minor, {bool strong = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 2),
        child: Row(
          children: [
            Expanded(child: mutedText(label)),
            const SizedBox(width: 8),
            Text(
              _tl(minor),
              style: TextStyle(
                color: strong ? AppTheme.accentMustard : AppTheme.textCream,
                fontWeight: strong ? FontWeight.w800 : FontWeight.w500,
              ),
            ),
          ],
        ),
      );

  Widget _amounts(Map<dynamic, dynamic> a) {
    final credit = _minor(a['vatCreditMinor']);
    return Column(
      children: [
        _amount('Kuruma teklif (KDV hariç)', a['bidNetMinor']),
        _amount('Kuruma fatura (KDV dahil)', a['bidTotalMinor']),
        _amount('IBAN’a gelecek', a['expectedIncomingMinor'], strong: true),
        _amount('Ustaya ödenecek', a['ustaPayableMinor'], strong: true),
        _amount('Elimizde kalan nakit', a['cashLeftMinor']),
        _amount(credit < 0 ? 'Ayrıca ödenecek KDV' : 'KDV alacağı olarak bekleyen', credit.abs()),
      ],
    );
  }

  Widget _field(_Field f) {
    switch (f.kind) {
      case _Kind.money || _Kind.text:
        return TextField(
          controller: _controller(f.key),
          keyboardType: f.kind == _Kind.money ? const TextInputType.numberWithOptions(decimal: true) : null,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(labelText: f.label, border: const OutlineInputBorder()),
          // A changed number makes the shown totals wrong.
          onChanged: (_) {
            if (_preview != null) setState(() => _preview = null);
          },
        );
      case _Kind.date:
        final value = _values[f.key];
        return OutlinedButton.icon(
          onPressed: _busy
              ? null
              : () async {
                  final picked = await _pickDay(future: f.future);
                  if (picked != null && mounted) setState(() => _values[f.key] = _day(picked));
                },
          icon: const Icon(Icons.event),
          label: Text('${f.label}: ${value == null ? 'seçin' : _dayTr(value)}'),
        );
      case _Kind.tenths:
        return DropdownButtonFormField<int>(
          initialValue: _values[f.key] as int?,
          isExpanded: true,
          dropdownColor: AppTheme.surfaceOlive,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(labelText: f.label, border: const OutlineInputBorder()),
          items: [
            for (var i = 0; i <= 10; i++) DropdownMenuItem(value: i, child: Text(i == 0 ? 'Yok' : '$i/10')),
          ],
          onChanged: (v) => setState(() {
            _values[f.key] = v;
            _preview = null;
          }),
        );
      case _Kind.basis:
        return DropdownButtonFormField<String>(
          initialValue: _values[f.key] as String?,
          isExpanded: true,
          dropdownColor: AppTheme.surfaceOlive,
          style: TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(labelText: f.label, border: const OutlineInputBorder()),
          items: [for (final b in _bases.entries) DropdownMenuItem(value: b.key, child: Text(b.value))],
          onChanged: (v) => setState(() => _values[f.key] = v),
        );
    }
  }

  Widget _payoutAccount() {
    final blocker = '${_job['payoutBlocker'] ?? ''}';
    final account = _job['payoutAccount'] as Map?;
    if (account == null) return Text(blocker, style: TextStyle(color: CleanzaColors.error));
    final amount = _tl((_job['amounts'] as Map?)?['ustaPayableMinor']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        mutedText('Alıcı'),
        SelectableText('${account['title']}', style: TextStyle(color: AppTheme.textCream)),
        mutedText('IBAN'),
        SelectableText('${account['iban']}', style: TextStyle(color: AppTheme.textCream)),
        TextButton.icon(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: '${account['iban']}'));
            if (mounted) showThemedSnackBar(context, 'IBAN kopyalandı.', type: FeedbackType.success);
          },
          icon: const Icon(Icons.copy_all),
          label: const Text('IBAN’ı kopyala'),
        ),
        Text('Gönderilecek tutar: $amount', style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final step = _step;
    final amounts = _job['amounts'] as Map?;
    final documents = _documents;
    final order = _stageTitles.keys.toList();
    final at = order.indexOf(_stage);
    final blocker = '${_job['payoutBlocker'] ?? ''}';
    final canClose = step != null && _stage != 'payout';
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: titleText('${_job['institutionName']}: ${_job['title']}')),
              if (step != null)
                PopupMenuButton<VoidCallback>(
                  enabled: !_busy,
                  tooltip: 'Diğer işlemler',
                  iconColor: AppTheme.textCream,
                  onSelected: (run) => run(),
                  itemBuilder: (_) => [
                    if (at > 0)
                      PopupMenuItem(
                        value: () => _withReason('Önceki aşamaya dön', _request('undo')),
                        child: const Text('Önceki aşamaya dön'),
                      ),
                    if (canClose) ...[
                      PopupMenuItem(value: _taxClearance, child: const Text('Vergi borcu yoktur yazısının tarihi')),
                      PopupMenuItem(
                        value: () => _withReason('İş kaybedildi', {..._request('close'), 'result': 'lost'}),
                        child: const Text('Kaybedildi'),
                      ),
                      PopupMenuItem(
                        value: () => _withReason('İş iptal', {..._request('close'), 'result': 'cancelled'}),
                        child: const Text('İptal et'),
                      ),
                    ],
                  ],
                ),
            ],
          ),
          mutedText('Usta: ${_job['providerName']}'),
          const SizedBox(height: 6),
          Text(
            step == null ? (_closedTitles[_stage] ?? _stage) : 'Aşama ${at + 1}/${order.length}: ${_stageTitles[_stage]}',
            style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800),
          ),
          if (step != null) ...[
            const SizedBox(height: 6),
            LinearProgressIndicator(value: at / order.length, color: AppTheme.accentMustard),
          ],
          // Said early, while there is still time to complete the usta's record.
          if (step != null && _stage != 'payout' && blocker.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('$blocker Ödeme gününden önce tamamlanmalı.', style: TextStyle(color: CleanzaColors.error)),
          ],
          const SizedBox(height: 10),
          if (_job['ustaNetMinor'] != null) _amount('Ustanın fiyatı (KDV hariç)', _job['ustaNetMinor']),
          if (amounts != null && _stage != 'bid') _amounts(amounts),
          if (_job['receivedMinor'] != null && at != order.indexOf('money'))
            _amount('Hesaba gelen (${_dayTr(_job['receivedDate'])})', _job['receivedMinor']),
          if (_stage == 'money') mutedText('Beklenen gün: ${_dayTr(_job['expectedPaymentDate'])}'),
          if (_job['taxClearanceDate'] != null) mutedText('Vergi borcu yoktur yazısı: ${_dayTr(_job['taxClearanceDate'])}'),
          if (_stage == 'paid') mutedText('Ustaya ödendi: ${_dayTr(_job['paidDate'])}'),
          if (_job['closeReason'] != null) mutedText('Neden: ${_job['closeReason']}'),
          if (documents.isNotEmpty)
            Wrap(
              spacing: 8,
              children: [
                for (final d in _documentTitles.entries)
                  if (documents.contains(d.key))
                    TextButton.icon(
                      onPressed: _busy ? null : () => _open(d.key),
                      icon: const Icon(Icons.description_outlined),
                      label: Text(d.value),
                    ),
              ],
            ),
          if (step != null) ...[
            const Divider(height: 24),
            if (_stage == 'payout') ...[_payoutAccount(), const SizedBox(height: 12)],
            for (final kind in step.documents) ...[
              if (canPickPdf)
                OutlinedButton.icon(
                  onPressed: _busy ? null : () => _upload(kind),
                  icon: Icon(documents.contains(kind) ? Icons.check_circle : Icons.upload_file),
                  label: Text('${_documentTitles[kind]}${documents.contains(kind) ? ' (değiştir)' : ' yükle'}'),
                )
              else
                mutedText('${_documentTitles[kind]}: belge yüklemek için CRM’yi tarayıcıda açın.'),
              const SizedBox(height: 10),
            ],
            for (final f in step.fields) ...[_field(f), const SizedBox(height: 10)],
            if (_stage == 'bid') ...[
              if (_preview != null) ...[_amounts(_preview!), const SizedBox(height: 10)],
              OutlinedButton(onPressed: _busy ? null : _calculate, child: const Text('Hesapla')),
              const SizedBox(height: 10),
            ],
            FilledButton(
              // The totals must be seen before the bid is recorded.
              onPressed: _busy || (_stage == 'bid' && _preview == null) ? null : _complete,
              child: Text(step.button),
            ),
          ],
        ],
      ),
    );
  }
}
