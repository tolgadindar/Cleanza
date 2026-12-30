import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

typedef SellerQueueLoader = Future<Map<String, dynamic>> Function();
typedef SellerOutcomeRecorder =
    Future<Map<String, dynamic>> Function({
      required String prospectId,
      required String outcome,
      int? recallAtMs,
      String? reason,
      String? note,
      String? linkPhone,
    });

/// Work-list order, as the server returns it (seller_prospect_queue.ts).
const sellerQueueBuckets = ['hot', 'recall', 'warm', 'cold'];
const sellerQueueBucketLabels = {
  'hot': 'Sıcak',
  'recall': 'Saatli',
  'warm': 'Ilık',
  'cold': 'Soğuk',
};

/// The firms are in Türkiye and say "yarın 14:00" in their own time; the
/// caller may sit in another time zone (owner, 2026-12-12: the sales caller
/// rings from Belgium). Every time on this screen is Türkiye time (UTC+3, no
/// daylight saving), whatever the device clock says.
const _turkeyOffset = Duration(hours: 3);

DateTime sellerTurkeyClock(int epochMs) =>
    DateTime.fromMillisecondsSinceEpoch(epochMs, isUtc: true).add(_turkeyOffset);

int sellerEpochFromTurkeyClock(int year, int month, int day, int hour, int minute) =>
    DateTime.utc(year, month, day, hour, minute).subtract(_turkeyOffset).millisecondsSinceEpoch;

String _two(int n) => n.toString().padLeft(2, '0');

String sellerTurkeyTimeLabel(int epochMs) {
  final d = sellerTurkeyClock(epochMs);
  return '${_two(d.day)}.${_two(d.month)}.${d.year} ${_two(d.hour)}:${_two(d.minute)}';
}

/// +905321234567 -> 0532 123 45 67 (what the caller dials).
String sellerPhoneLabel(String e164) {
  final m = RegExp(r'^\+90(\d{3})(\d{3})(\d{2})(\d{2})$').firstMatch(e164.trim());
  if (m == null) return e164;
  return '0${m[1]} ${m[2]} ${m[3]} ${m[4]}';
}

/// A Turkish mobile as the caller types it ("0532 123 45 67", "+90 532...",
/// "532 123 45 67") -> +905321234567. Null when it is not one. Mirrors
/// `linkPhoneOf` in seller_prospect_queue.ts, which decides.
String? sellerMobileE164(String typed) {
  var digits = typed.replaceAll(RegExp(r'\D'), '');
  if (digits.startsWith('0090')) digits = digits.substring(4);
  if (digits.length == 12 && digits.startsWith('90')) digits = digits.substring(2);
  if (digits.length == 11 && digits.startsWith('0')) digits = digits.substring(1);
  return RegExp(r'^5\d{9}$').hasMatch(digits) ? '+90$digits' : null;
}

/// What the "link" outcome did about the SMS, as the server reports it.
String sellerSmsResultMessage(String sms) => switch (sms) {
  'sent' => 'Kaydedildi. Başvuru linki SMS ile gönderildi.',
  'landline' => 'Kaydedildi. Sabit hat ve cep numarası yazılmadı: SMS gönderilmedi, linki telefonda iletin.',
  'outside_hours' => 'Kaydedildi. SMS saatleri dışında: link SMS\'i gönderilmedi.',
  'already_sent' => 'Kaydedildi. Bu firmaya link SMS\'i daha önce gönderilmişti.',
  'failed' => 'Kaydedildi, ama SMS gönderilemedi.',
  _ => 'Kaydedildi.',
};

const _stateLabels = {
  'callback': 'Elif: aranmak istiyor',
  'consent': 'Elif: SMS istedi',
  'consent_no_mobile': 'Elif: SMS istedi (sabit hat)',
  'sms_sent': 'Elif: SMS gitti',
  'sms_failed': 'Elif: SMS gönderilemedi',
  'retry': 'Elif ulaşamadı',
  'unreachable': 'Elif ulaşamadı',
  'reached': 'Elif konuştu, karar yok',
  'human_no_answer': 'Ulaşılamadı',
  'recall': 'Tekrar aranacak',
  'link_sent': 'Link gönderildi, takip',
  'new': 'Henüz aranmadı',
};

const _humanOutcomeLabels = {
  'no_answer': 'Ulaşılamadı',
  'recall': 'Tekrar ara',
  'interested_link': 'İlgileniyor, link gönder',
  'declined': 'İstemiyor',
  'do_not_call': 'Aramayın',
  'not_suitable': 'Uygun değil',
};

enum SellerOutcome {
  noAnswer('no_answer', 'Ulaşılamadı', Icons.phone_missed_outlined),
  recall('recall', 'Tekrar ara', Icons.schedule_outlined),
  link('interested_link', 'İlgileniyor, link gönder', Icons.link),
  declined('declined', 'İstemiyor', Icons.thumb_down_outlined),
  doNotCall('do_not_call', 'Aramayın', Icons.phone_disabled_outlined),
  notSuitable('not_suitable', 'Uygun değil', Icons.block_outlined);

  const SellerOutcome(this.code, this.label, this.icon);
  final String code;
  final String label;
  final IconData icon;

  /// Reason codes the server accepts (DECLINE_REASONS / NOT_SUITABLE_REASONS).
  Map<String, String> get reasons => switch (this) {
    SellerOutcome.declined => const {
      'kategori_yok': 'Kategori yok',
      'komisyon': 'Komisyon',
      'ilgisiz': 'İlgisiz',
      'guven': 'Güven',
      'diger': 'Diğer',
    },
    SellerOutcome.notSuitable => const {
      'servis': 'Servis',
      'yanlis_numara': 'Yanlış numara',
      'sahis': 'Şahıs',
      'kapanmis': 'Kapanmış',
      'diger': 'Diğer',
    },
    _ => const {},
  };
}

int _int(Object? v) => v is num ? v.toInt() : 0;
String _str(Object? v) => (v ?? '').toString().trim();

/// CRM "Satıcı Adayları" (owner, 2026-12-12): the firms the office found and
/// Elif opened, for a person to ring back. Server order: hot (said "yes, call
/// me") -> timed recalls -> warm -> cold. One outcome is recorded per call
/// (`recordSellerProspectOutcome`); the server decides the firm's next state
/// and whether the approved link SMS goes out.
class CrmSellerProspectsScreen extends StatefulWidget {
  const CrmSellerProspectsScreen({
    super.key,
    required this.staff,
    this.loadQueue,
    this.recordOutcome,
    this.dial,
  });

  final StaffModel staff;

  /// Test seams; the callables are used when these are null.
  final SellerQueueLoader? loadQueue;
  final SellerOutcomeRecorder? recordOutcome;
  final Future<void> Function(String phone)? dial;

  @override
  State<CrmSellerProspectsScreen> createState() => _CrmSellerProspectsScreenState();
}

class _CrmSellerProspectsScreenState extends State<CrmSellerProspectsScreen> {
  CrmWorkspaceService? _service;
  Map<String, dynamic>? _data;
  String? _error;
  bool _loading = false;
  String _bucket = 'hot';
  bool _bucketChosen = false;
  String? _busyId;

  CrmWorkspaceService get _crm => _service ??= CrmWorkspaceService();

  bool get _allowed => CrmPermissionGuard.canWorkSellerProspects(widget.staff);

  @override
  void initState() {
    super.initState();
    if (_allowed) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await (widget.loadQueue ?? _crm.listSellerProspectQueue)();
      if (!mounted) return;
      setState(() {
        _data = data;
        // Open on the first list that has work, once; later reloads keep the tab.
        if (!_bucketChosen) {
          _bucket = sellerQueueBuckets.firstWhere(
            (b) => _total(data, b) > 0,
            orElse: () => 'hot',
          );
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = _message(e, 'Liste yüklenemedi.'));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _message(Object e, String fallback) =>
      e is FirebaseFunctionsException ? (e.message ?? fallback) : fallback;

  static int _total(Map<String, dynamic> data, String bucket) =>
      _int((data['totals'] as Map?)?[bucket]);

  List<Map<String, dynamic>> get _rows => [
    for (final r in (_data?['rows'] as List? ?? const []))
      if (r is Map && _str(r['bucket']) == _bucket) Map<String, dynamic>.from(r),
  ];

  void _snack(String message) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));

  Future<void> _dial(String phone) async {
    if (widget.dial != null) return widget.dial!(phone);
    final ok = await launchUrl(Uri(scheme: 'tel', path: phone));
    if (!ok && mounted) _snack('Arama uygulaması açılamadı. Numarayı kopyalayın.');
  }

  Future<void> _copy(String phone) async {
    await Clipboard.setData(ClipboardData(text: sellerPhoneLabel(phone).replaceAll(' ', '')));
    if (mounted) _snack('Numara kopyalandı.');
  }

  Future<void> _record(Map<String, dynamic> row, SellerOutcome outcome) async {
    if (_busyId != null) return;
    final input = await showDialog<_OutcomeInput>(
      context: context,
      builder: (_) => _OutcomeDialog(
        outcome: outcome,
        firmName: _str(row['name']),
        mobile: row['mobile'] == true,
      ),
    );
    if (input == null || !mounted) return;
    final id = _str(row['id']);
    setState(() => _busyId = id);
    try {
      final result = await (widget.recordOutcome ?? _crm.recordSellerProspectOutcome)(
        prospectId: id,
        outcome: outcome.code,
        recallAtMs: input.recallAtMs,
        reason: input.reason,
        note: input.note,
        linkPhone: input.linkPhone,
      );
      if (!mounted) return;
      _snack(
        outcome == SellerOutcome.link
            ? sellerSmsResultMessage(_str(result['sms']))
            : 'Kaydedildi: ${outcome.label}.',
      );
      _bucketChosen = true;
      await _load();
    } catch (e) {
      if (mounted) _snack(_message(e, 'Kaydedilemedi.'));
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_allowed) {
      return const Center(
        child: CrmEmptyState(message: 'Bu bölüm için yetkiniz yok.', icon: Icons.lock_outline),
      );
    }
    final data = _data;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        key: const Key('crm_seller_prospects_list'),
        padding: const EdgeInsets.all(16),
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Satıcı Adayları',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 20,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Yenile',
                onPressed: _loading ? null : _load,
                icon: _loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Icon(Icons.refresh, color: AppTheme.textCream),
              ),
            ],
          ),
          Text(
            'Elif\'in açılış aramasından sonra firmaları siz ararsınız. Önce '
            'Sıcak, sonra Saatli, sonra Ilık ve Soğuk. Her aramadan sonra bir '
            'sonuç seçin. Saatler Türkiye saatidir. Ara tuşu arama uygulamanızı '
            'açmazsa numarayı kopyalayıp Netsipp\'e yapıştırın.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
          ),
          const SizedBox(height: 14),
          if (_error != null) ...[
            CrmEmptyState(message: _error!, icon: Icons.error_outline),
            const SizedBox(height: 12),
          ],
          if (data == null && _error == null)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 40),
              child: Center(child: CircularProgressIndicator()),
            ),
          if (data != null) ...[
            _SummaryCard(data: data),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final b in sellerQueueBuckets)
                  ChoiceChip(
                    key: Key('seller_bucket_$b'),
                    label: Text('${sellerQueueBucketLabels[b]} (${_total(data, b)})'),
                    selected: _bucket == b,
                    onSelected: (_) => setState(() {
                      _bucket = b;
                      _bucketChosen = true;
                    }),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            if (_bucket == 'recall' && _int(data['upcomingRecalls']) > 0)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Text(
                  'Saati henüz gelmemiş ${_int(data['upcomingRecalls'])} firma daha var; '
                  'zamanı gelince burada görünür.',
                  style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                ),
              ),
            ..._buildRows(data),
          ],
        ],
      ),
    );
  }

  List<Widget> _buildRows(Map<String, dynamic> data) {
    final rows = _rows;
    if (rows.isEmpty) {
      return [
        CrmEmptyState(
          message: switch (_bucket) {
            'hot' => 'Şu anda aranacak sıcak firma yok.',
            'recall' => 'Saati gelmiş geri arama yok.',
            'warm' => 'Şu anda aranacak ılık firma yok.',
            _ => 'Aranmamış firma kalmadı.',
          },
        ),
      ];
    }
    final total = _total(data, _bucket);
    return [
      for (final row in rows)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: _ProspectCard(
            row: row,
            busy: _busyId == _str(row['id']),
            disabled: _busyId != null,
            onDial: () => _dial(_str(row['phone'])),
            onCopy: () => _copy(_str(row['phone'])),
            onOutcome: (o) => _record(row, o),
          ),
        ),
      if (total > rows.length)
        Text(
          'İlk ${rows.length} firma gösteriliyor (toplam $total). '
          'Sonuç girdikçe sıradakiler gelir.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
    ];
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.data});

  final Map<String, dynamic> data;

  @override
  Widget build(BuildContext context) {
    final funnel = Map<String, dynamic>.from(data['funnel'] as Map? ?? const {});
    final today = _int(data['humanCallsToday']);
    final steps = [
      ('Bulunan', _int(funnel['found'])),
      ('Elif aradı', _int(funnel['aiCalled'])),
      ('Sıcak', _int(funnel['hot'])),
      ('Link', _int(funnel['linkSent'])),
      ('Başvurdu', _int(funnel['applied'])),
    ];
    return CrmSectionCard(
      title: 'Bugün yapılan arama: $today',
      subtitle: 'Günlük hedef 20–30 arama (ekibin aramaları; Elif\'in aramaları sayılmaz)',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: (today / 20).clamp(0, 1).toDouble(),
              minHeight: 8,
              backgroundColor: AppTheme.secondaryGrey.withValues(alpha: 0.2),
              color: today >= 20 ? Colors.green : AppTheme.accentMustard,
            ),
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 6,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              // The arrow travels with the step it points at, so a narrow
              // screen never leaves one dangling at the end of a line.
              for (var i = 0; i < steps.length; i++)
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (i > 0) ...[
                      Icon(Icons.chevron_right, size: 18, color: AppTheme.secondaryGrey),
                      const SizedBox(width: 6),
                    ],
                    _FunnelStep(
                      key: Key('seller_funnel_$i'),
                      label: steps[i].$1,
                      value: steps[i].$2,
                    ),
                  ],
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _FunnelStep extends StatelessWidget {
  const _FunnelStep({super.key, required this.label, required this.value});

  final String label;
  final int value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.25)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '$value',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 18,
              fontWeight: FontWeight.w800,
            ),
          ),
          Text(label, style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 11)),
        ],
      ),
    );
  }
}

class _ProspectCard extends StatelessWidget {
  const _ProspectCard({
    required this.row,
    required this.busy,
    required this.disabled,
    required this.onDial,
    required this.onCopy,
    required this.onOutcome,
  });

  final Map<String, dynamic> row;
  final bool busy;
  final bool disabled;
  final VoidCallback onDial;
  final VoidCallback onCopy;
  final ValueChanged<SellerOutcome> onOutcome;

  @override
  Widget build(BuildContext context) {
    final hot = _str(row['bucket']) == 'hot';
    final phone = _str(row['phone']);
    final place = [_str(row['district']), _str(row['province'])].where((p) => p.isNotEmpty).join(', ');
    final contact = _str(row['contactName']);
    final when = _str(row['callbackWhen']);
    final recallAt = _int(row['recallAtMs']);
    final officeNote = _str(row['note']);
    final lastNote = _str(row['lastHumanNote']);
    final lastOutcome = _humanOutcomeLabels[_str(row['lastHumanOutcome'])];
    final web = _str(row['web']);
    final muted = TextStyle(color: AppTheme.secondaryGrey, fontSize: 12);
    final body = TextStyle(color: AppTheme.textCream, fontSize: 13);
    return Container(
      key: Key('seller_prospect_${_str(row['id'])}'),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: hot
              ? AppTheme.accentMustard.withValues(alpha: 0.8)
              : AppTheme.secondaryGrey.withValues(alpha: 0.35),
          width: hot ? 1.5 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _str(row['name']),
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 16,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              CrmStatusChip(label: _str(row['categoryLabel'])),
              if (place.isNotEmpty)
                CrmStatusChip(label: place, color: AppTheme.secondaryGrey),
              if (row['usedGoods'] == true)
                const CrmStatusChip(label: '2. el', color: Colors.lightBlueAccent),
              CrmStatusChip(
                label: row['mobile'] == true ? 'Cep' : 'Sabit hat',
                color: AppTheme.secondaryGrey,
              ),
              if (_stateLabels[_str(row['state'])] != null)
                CrmStatusChip(
                  label: _stateLabels[_str(row['state'])]!,
                  color: hot ? AppTheme.accentMustard : AppTheme.secondaryGrey,
                ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 4,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SelectableText(
                sellerPhoneLabel(phone),
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.4,
                ),
              ),
              IconButton(
                tooltip: 'Numarayı kopyala',
                visualDensity: VisualDensity.compact,
                onPressed: onCopy,
                icon: Icon(Icons.copy_outlined, size: 18, color: AppTheme.textCream),
              ),
              FilledButton.tonalIcon(
                onPressed: onDial,
                icon: const Icon(Icons.call, size: 18),
                label: const Text('Ara'),
              ),
            ],
          ),
          if (contact.isNotEmpty || when.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              [
                if (contact.isNotEmpty) 'Yetkili: $contact',
                if (when.isNotEmpty) 'Uygun saat: $when',
              ].join(' · '),
              style: body.copyWith(fontWeight: FontWeight.w600),
            ),
          ],
          if (recallAt > 0) ...[
            const SizedBox(height: 6),
            Text('Aranacak: ${sellerTurkeyTimeLabel(recallAt)} (Türkiye saati)', style: body),
          ],
          if (_str(row['linkPhone']).isNotEmpty) ...[
            const SizedBox(height: 6),
            SelectableText(
              'Linkin gittiği cep: ${sellerPhoneLabel(_str(row['linkPhone']))}',
              style: body,
            ),
          ],
          const SizedBox(height: 6),
          Text(
            'Elif ${_int(row['aiCalls'])} kez, ekip ${_int(row['humanCalls'])} kez aradı'
            '${_int(row['lastTouchMs']) > 0 ? ' · son: ${sellerTurkeyTimeLabel(_int(row['lastTouchMs']))}' : ''}',
            style: muted,
          ),
          if (lastOutcome != null || lastNote.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              'Son arama: ${[if (lastOutcome != null) lastOutcome, if (lastNote.isNotEmpty) lastNote].join(' · ')}',
              style: muted,
            ),
          ],
          if (officeNote.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text('Ofis notu: $officeNote', style: muted),
          ],
          if (web.isNotEmpty) ...[
            const SizedBox(height: 4),
            SelectableText(web, style: muted),
          ],
          const SizedBox(height: 12),
          if (busy)
            const LinearProgressIndicator(minHeight: 3)
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final o in SellerOutcome.values)
                  OutlinedButton.icon(
                    key: Key('seller_outcome_${_str(row['id'])}_${o.code}'),
                    onPressed: disabled ? null : () => onOutcome(o),
                    icon: Icon(o.icon, size: 16),
                    label: Text(o.label),
                    style: o == SellerOutcome.link
                        ? OutlinedButton.styleFrom(
                            foregroundColor: AppTheme.accentMustard,
                            side: BorderSide(color: AppTheme.accentMustard),
                          )
                        : null,
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

class _OutcomeInput {
  const _OutcomeInput({this.recallAtMs, this.reason, required this.note, this.linkPhone});

  final int? recallAtMs;
  final String? reason;
  final String note;
  final String? linkPhone;
}

class _OutcomeDialog extends StatefulWidget {
  const _OutcomeDialog({required this.outcome, required this.firmName, required this.mobile});

  final SellerOutcome outcome;
  final String firmName;
  final bool mobile;

  @override
  State<_OutcomeDialog> createState() => _OutcomeDialogState();
}

class _OutcomeDialogState extends State<_OutcomeDialog> {
  final _note = TextEditingController();
  final _linkPhone = TextEditingController();
  String? _reason;
  String? _error;
  // Tomorrow at 10:00, Türkiye time, until the caller picks the firm's own time.
  late DateTime _recall = () {
    final now = sellerTurkeyClock(DateTime.now().millisecondsSinceEpoch);
    return DateTime.utc(now.year, now.month, now.day + 1, 10);
  }();

  @override
  void dispose() {
    _note.dispose();
    _linkPhone.dispose();
    super.dispose();
  }

  bool get _needsReason => widget.outcome.reasons.isNotEmpty;
  bool get _valid => !_needsReason || _reason != null;

  Future<void> _pickRecall() async {
    final today = sellerTurkeyClock(DateTime.now().millisecondsSinceEpoch);
    final date = await showDatePicker(
      context: context,
      initialDate: DateTime(_recall.year, _recall.month, _recall.day),
      firstDate: DateTime(today.year, today.month, today.day),
      lastDate: DateTime(today.year, today.month, today.day + 59),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: _recall.hour, minute: _recall.minute),
    );
    if (time == null || !mounted) return;
    setState(() {
      _recall = DateTime.utc(date.year, date.month, date.day, time.hour, time.minute);
      _error = null;
    });
  }

  void _submit() {
    final isRecall = widget.outcome == SellerOutcome.recall;
    final recallAtMs = isRecall
        ? sellerEpochFromTurkeyClock(
            _recall.year,
            _recall.month,
            _recall.day,
            _recall.hour,
            _recall.minute,
          )
        : null;
    if (recallAtMs != null && recallAtMs < DateTime.now().millisecondsSinceEpoch) {
      setState(() => _error = 'Geçmiş bir saat seçilemez.');
      return;
    }
    final typedPhone = widget.outcome == SellerOutcome.link ? _linkPhone.text.trim() : '';
    final linkPhone = typedPhone.isEmpty ? null : sellerMobileE164(typedPhone);
    if (typedPhone.isNotEmpty && linkPhone == null) {
      setState(() => _error = 'Cep numarası geçersiz. 05 ile başlayan 11 haneli numarayı yazın.');
      return;
    }
    Navigator.pop(
      context,
      _OutcomeInput(
        recallAtMs: recallAtMs,
        reason: _reason,
        note: _note.text.trim(),
        linkPhone: linkPhone,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final outcome = widget.outcome;
    final hint = switch (outcome) {
      SellerOutcome.link =>
        widget.mobile
            ? 'Onaylı başvuru SMS\'i bu numaraya bir kez gönderilir. Firma iki gün sonra takip için listeye döner.'
            : 'Bu numara sabit hat. Firmanın söylediği cep numarasını aşağıya yazın: onaylı başvuru '
                  'SMS\'i o numaraya bir kez gönderilir. Cep numarası vermezse linki telefonda iletin.',
      SellerOutcome.doNotCall => 'Bu firma bir daha aranmaz. Bu işlem geri alınmaz.',
      SellerOutcome.noAnswer => 'Toplam dört cevapsız denemeden sonra firma kapanır.',
      SellerOutcome.recall => 'Firmanın söylediği saati Türkiye saatiyle girin.',
      _ => null,
    };
    return AlertDialog(
      title: Text(outcome.label),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.firmName, style: const TextStyle(fontWeight: FontWeight.w600)),
              if (hint != null) ...[const SizedBox(height: 8), Text(hint)],
              if (outcome == SellerOutcome.recall) ...[
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  key: const Key('seller_recall_pick'),
                  onPressed: _pickRecall,
                  icon: const Icon(Icons.event_outlined),
                  label: Text(
                    '${_two(_recall.day)}.${_two(_recall.month)}.${_recall.year} '
                    '${_two(_recall.hour)}:${_two(_recall.minute)} (Türkiye saati)',
                  ),
                ),
              ],
              if (outcome == SellerOutcome.link) ...[
                const SizedBox(height: 12),
                TextField(
                  key: const Key('seller_link_phone'),
                  controller: _linkPhone,
                  keyboardType: TextInputType.phone,
                  autofillHints: null,
                  decoration: InputDecoration(
                    labelText: widget.mobile
                        ? 'Başka cep numarası (isteğe bağlı)'
                        : 'Cep numarası (SMS bu numaraya gider)',
                    hintText: '05XX XXX XX XX',
                    helperText: widget.mobile
                        ? 'Boş bırakırsanız SMS listedeki numaraya gider.'
                        : null,
                  ),
                ),
              ],
              if (_needsReason) ...[
                const SizedBox(height: 12),
                const Text('Neden'),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final r in outcome.reasons.entries)
                      ChoiceChip(
                        key: Key('seller_reason_${r.key}'),
                        label: Text(r.value),
                        selected: _reason == r.key,
                        onSelected: (_) => setState(() => _reason = r.key),
                      ),
                  ],
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 8),
                Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
              ],
              const SizedBox(height: 12),
              TextField(
                key: const Key('seller_outcome_note'),
                controller: _note,
                minLines: 2,
                maxLines: 4,
                maxLength: 500,
                decoration: const InputDecoration(labelText: 'Not (isteğe bağlı)'),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Vazgeç')),
        FilledButton(
          key: const Key('seller_outcome_save'),
          onPressed: _valid ? _submit : null,
          child: const Text('Kaydet'),
        ),
      ],
    );
  }
}
