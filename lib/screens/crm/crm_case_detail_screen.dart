import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'crm_case_labels.dart';
import 'crm_custom_ai_call_screen.dart';
import 'crm_provider_360_screen.dart';
import 'crm_provider_capability_review_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCaseDetailScreen extends StatefulWidget {
  const CrmCaseDetailScreen({
    super.key,
    required this.staff,
    required this.caseId,
  });

  final StaffModel staff;
  final String caseId;

  @override
  State<CrmCaseDetailScreen> createState() => _CrmCaseDetailScreenState();
}

class _CrmCaseDetailScreenState extends State<CrmCaseDetailScreen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;
  Future<Map<String, dynamic>>? _providerFuture;
  String? _providerFutureId;
  bool _busy = false;

  /// The provider panel sits inside build(); creating its future there refetched
  /// getAdminProvider360 on every rebuild (34 calls in two minutes). Keep one
  /// future per provider and refresh it only with the case itself.
  Future<Map<String, dynamic>> _providerFor(String providerId) {
    if (_providerFutureId != providerId || _providerFuture == null) {
      _providerFutureId = providerId;
      _providerFuture = _service.getProvider360(
        providerId: providerId,
        testRunId: widget.staff.testRunId,
      );
    }
    return _providerFuture!;
  }

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _providerFuture = null;
      _future = _service.getCaseDetail(
        caseId: widget.caseId,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  Future<void> _addNote() async {
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('İç not ekle'),
        content: TextField(controller: controller, minLines: 3, maxLines: 6),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Kaydet'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    await _service.addCaseNote(
      caseId: widget.caseId,
      note: controller.text.trim(),
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  /// "Aradım / SMS attım / mesaj gönderdim" — AI aramaları otomatik
  /// loglanır, insan aramaları için bu gerekir (2026-10-12 red-team
  /// denetimi: "arandı mı?" sorusuna CRM'den cevap verilemiyordu).
  Future<void> _logManualContact(String kind, String label) async {
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('$label olarak işaretle'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Not (isteğe bağlı — ne konuşuldu/yazıldı)'),
            const SizedBox(height: 8),
            TextField(controller: controller, minLines: 2, maxLines: 4),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('İşaretle'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    final done = await _runAction(
      () => _service.logManualContact(
        caseId: widget.caseId,
        kind: kind,
        note: controller.text.trim(),
        testRunId: widget.staff.testRunId,
      ),
      '$label olarak işaretlendi.',
    );
    if (done) _reload();
  }

  /// Owner request 2026-10-18: opening the free-form AI call screen from a
  /// case should carry the case's contact over automatically instead of
  /// staff retyping phone/name — `applicantPhone`/`applicantName` come from
  /// `getCrmCaseDetail`'s join onto `users/{customerId or providerId}`.
  Future<void> _openCustomAiCall(Map<String, dynamic> caseRow) async {
    // CrmCustomAiCallScreen is normally a bare shell-section body (the CRM
    // shell's own Scaffold supplies the Material ancestor its TextFormFields
    // need) — pushed as its own route here, it has none, so it needs its own
    // Scaffold/AppBar rather than relying on one it won't get this way.
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          backgroundColor: AppTheme.backgroundOlive,
          appBar: CleanzaWorkspaceAppBar(
            workspace: WorkspaceKind.admin,
            title: 'Özel AI Araması',
          ),
          body: CrmCustomAiCallScreen(
            staff: widget.staff,
            initialPhone: caseRow['applicantPhone']?.toString(),
            initialName: caseRow['applicantName']?.toString(),
            customerId: caseRow['customerId']?.toString(),
            providerId: caseRow['providerId']?.toString(),
          ),
        ),
      ),
    );
  }

  Future<void> _openRecording(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  /// Runs one status action. While it runs every action button is disabled, so
  /// a second tap cannot write a duplicate resolution entry. Returns true on
  /// success; failures are shown, never swallowed.
  Future<bool> _runAction(Future<void> Function() action, String doneMessage) async {
    if (_busy) return false;
    setState(() => _busy = true);
    try {
      await action();
      if (!mounted) return true;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(doneMessage)));
      return true;
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('İşlem yapılamadı: $e')),
        );
      }
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resolve() async {
    final controller = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Kaydı çözüldü olarak kapat'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Ne yapıldı? (isteğe bağlı, kayıtta saklanır)'),
            const SizedBox(height: 8),
            TextField(controller: controller, minLines: 2, maxLines: 4),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Çözüldü'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    final note = controller.text.trim();
    final done = await _runAction(() async {
      if (note.isNotEmpty) {
        await _service.addCaseNote(
          caseId: widget.caseId,
          note: note,
          testRunId: widget.staff.testRunId,
        );
      }
      await _service.resolveCase(
        caseId: widget.caseId,
        testRunId: widget.staff.testRunId,
      );
    }, 'Kayıt çözüldü.');
    // Back to the list: it reloads on return, so the resolved case drops out of
    // the open count immediately.
    if (done && mounted) Navigator.of(context).pop(true);
  }

  Future<void> _reopen() async {
    final done = await _runAction(
      () => _service.reopenCase(
        caseId: widget.caseId,
        testRunId: widget.staff.testRunId,
      ),
      'Kayıt yeniden açıldı.',
    );
    if (done) _reload();
  }

  Future<void> _waitCustomer() async {
    final done = await _runAction(
      () => _service.updateCase({
        'caseId': widget.caseId,
        'status': 'waiting_for_customer',
        'testRunId': widget.staff.testRunId,
      }),
      'Kayıt "bekleniyor" durumuna alındı.',
    );
    if (done) _reload();
  }

  static const _academyLabels = {
    'complete': 'Tamamlandı',
    'incomplete': 'Eksik',
    'overdue': 'Süresi geçti',
    'pending': 'Beklemede',
    'not_started': 'Başlamadı',
  };

  Widget _pill(String text, Color color) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.16),
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: color.withValues(alpha: 0.6)),
    ),
    child: Text(
      text,
      style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700),
    ),
  );

  Widget _statusChip(String label, String value, {bool warn = false}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: (warn ? Colors.orange : AppTheme.accentMustard)
            .withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: (warn ? Colors.orange : AppTheme.accentMustard)
              .withValues(alpha: 0.4),
        ),
      ),
      child: Text(
        '$label: $value',
        style: TextStyle(
          color: warn ? Colors.orange.shade200 : AppTheme.textCream,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _buildProviderStatusPanel(String providerId) {
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: AppTheme.accentMustard.withValues(alpha: 0.35),
          ),
        ),
        child: FutureBuilder<Map<String, dynamic>>(
          future: _providerFor(providerId),
          builder: (context, snapshot) {
            if (snapshot.connectionState == ConnectionState.waiting) {
              return const Padding(
                padding: EdgeInsets.symmetric(vertical: 12),
                child: Center(
                  child: SizedBox(
                    height: 18,
                    width: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
              );
            }
            if (snapshot.hasError) {
              return Text(
                'Usta durumu yüklenemedi: ${snapshot.error}',
                style: const TextStyle(color: Colors.redAccent, fontSize: 12),
              );
            }
            final p = snapshot.data ?? {};
            final documentsApproved = p['documentReviewStatus'] == 'approved';
            final hasTrustProfile = p['hasTrustProfile'] == true;
            final academyStatus = p['academyStatus']?.toString() ?? 'not_started';
            final academyOk = academyStatus == 'complete';
            final isDiscovery = p['acceptsDiscoveryJobs'] == true;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      Icons.badge_outlined,
                      color: AppTheme.accentMustard,
                      size: 18,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      isDiscovery ? 'Usta Durumu (Keşif Operatörü)' : 'Usta Durumu',
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.bold,
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _statusChip(
                      'Onay',
                      p['approvalStatus']?.toString() ?? '—',
                    ),
                    _statusChip(
                      'Belge',
                      documentsApproved ? 'Onaylı' : 'Eksik/Bekliyor',
                      warn: !documentsApproved,
                    ),
                    _statusChip(
                      'Akademi',
                      _academyLabels[academyStatus] ?? academyStatus,
                      warn: !academyOk,
                    ),
                    _statusChip(
                      'Profil',
                      hasTrustProfile
                          ? (p['trustLevel']?.toString() ?? '—')
                          : 'Yeni / henüz değerlendirilmedi',
                      warn: !hasTrustProfile,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => CrmProvider360Screen(
                            staff: widget.staff,
                            providerId: providerId,
                          ),
                        ),
                      ),
                      icon: const Icon(Icons.person_search_outlined, size: 16),
                      label: const Text('Usta Profiline Git'),
                    ),
                    if (!documentsApproved)
                      OutlinedButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => CrmProviderCapabilityReviewScreen(
                              staff: widget.staff,
                            ),
                          ),
                        ),
                        icon: const Icon(Icons.fact_check_outlined, size: 16),
                        label: const Text('Belge Onayına Git'),
                      ),
                  ],
                ),
              ],
            );
          },
        ),
      ),
    );
  }

  /// "Hangi ustaya/müşteriye ne yapıldı — arandı mı, SMS atıldı mı, orijinal
  /// talebi neydi, ses kaydı var mı" sorularına tek bakışta cevap —
  /// 2026-10-12 red-team denetimi sonrası eklendi.
  Widget _buildContactHistorySection(
    Map<String, dynamic> caseRow,
    List<Map<String, dynamic>> contactHistory,
    Map<String, dynamic>? originalRequest,
  ) {
    final source = caseRow['source']?.toString() ?? '';
    final wasCalledByAi =
        source == 'voice_ai' ||
        source == 'voice_ai_outbound' ||
        caseRow['outboundCallTriggered'] == true;
    final lastManualKind = caseRow['lastManualContactKind']?.toString();
    final wasCalled = wasCalledByAi || lastManualKind == 'call';
    final recordingUrl = caseRow['recordingUrl']?.toString();

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.support_agent_outlined, color: AppTheme.accentMustard, size: 18),
              const SizedBox(width: 6),
              Text(
                'İletişim Durumu',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _statusChip(
                'Arandı mı',
                wasCalled
                    ? (wasCalledByAi ? 'Evet (yapay zeka)' : 'Evet (elle işaretlendi)')
                    : 'Hayır',
                warn: !wasCalled,
              ),
              if (lastManualKind != null && lastManualKind.isNotEmpty)
                _statusChip(
                  'Son elle işaretleme',
                  crmCaseManualContactKindLabel(lastManualKind),
                ),
              _statusChip(
                'Gönderilen bildirim',
                '${contactHistory.length}',
                warn: contactHistory.isEmpty,
              ),
            ],
          ),
          if (recordingUrl != null && recordingUrl.isNotEmpty) ...[
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => _openRecording(recordingUrl),
              icon: const Icon(Icons.play_circle_outline, size: 16),
              label: const Text('Ses Kaydını Dinle'),
            ),
          ],
          if (originalRequest != null) ...[
            const Divider(height: 24),
            Text(
              'Orijinal Müşteri Talebi',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 12.5,
              ),
            ),
            const SizedBox(height: 6),
            if ((originalRequest['categoryLabelTr']?.toString() ?? '').isNotEmpty)
              Text(
                'Kategori: ${originalRequest['categoryLabelTr']}',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
            Text(
              originalRequest['preferredCallback'] == true
                  ? 'Geri arama istendi: ${originalRequest['callbackPhone'] ?? '—'}'
                  : 'Geri arama istenmedi',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
            if ((originalRequest['description']?.toString() ?? '').isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  originalRequest['description'].toString(),
                  style: TextStyle(color: AppTheme.textCream, fontSize: 12.5),
                ),
              ),
          ],
          if (contactHistory.isNotEmpty) ...[
            const Divider(height: 24),
            Text(
              'Bildirim / SMS Geçmişi',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
                fontSize: 12.5,
              ),
            ),
            const SizedBox(height: 6),
            for (final n in contactHistory.take(10))
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.circle,
                      size: 6,
                      color: AppTheme.secondaryGrey,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        n['title']?.toString() ?? n['eventKey']?.toString() ?? '—',
                        style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Destek kaydı',
        actions: [
          if (CrmPermissionGuard.canManageCases(widget.staff))
            IconButton(
              onPressed: _addNote,
              icon: const Icon(Icons.note_add_outlined),
            ),
        ],
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          if (snapshot.hasError) {
            return CrmQueryErrorCard(
              queryName: 'Kayıt detayı',
              error: snapshot.error!,
              onRetry: _reload,
            );
          }
          final data = snapshot.data ?? {};
          final caseRow = Map<String, dynamic>.from(data['case'] as Map? ?? {});
          final timeline = (data['timeline'] as List? ?? [])
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList();
          final contactHistory = (data['contactHistory'] as List? ?? [])
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList();
          final originalRequest = data['originalRequest'] == null
              ? null
              : Map<String, dynamic>.from(data['originalRequest'] as Map);
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                caseRow['subject']?.toString() ?? '',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    '${caseRow['caseNumber'] ?? ''}',
                    style: TextStyle(color: AppTheme.secondaryGrey),
                  ),
                  _pill(
                    crmCaseStatusLabel(caseRow['status']?.toString()),
                    crmCaseStatusColor(caseRow['status']?.toString()),
                  ),
                  _pill(
                    crmCasePriorityLabel(caseRow['priority']?.toString()),
                    crmCasePriorityColor(caseRow['priority']?.toString()),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                caseRow['description']?.toString() ?? '',
                style: TextStyle(color: AppTheme.textCream),
              ),
              if (caseRow['caseType'] == 'provider_request' &&
                  (caseRow['providerId']?.toString().isNotEmpty ?? false))
                _buildProviderStatusPanel(caseRow['providerId'].toString()),
              _buildContactHistorySection(caseRow, contactHistory, originalRequest),
              const SizedBox(height: 16),
              if (_busy) const LinearProgressIndicator(minHeight: 2),
              if (crmCaseIsClosed(caseRow['status']?.toString()))
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Icon(Icons.check_circle, color: Colors.green.shade400),
                    Text(
                      'Bu kayıt kapatıldı.',
                      style: TextStyle(color: AppTheme.textCream),
                    ),
                    if (widget.staff.hasPermission('cases.reopen'))
                      OutlinedButton(
                        onPressed: _busy ? null : _reopen,
                        child: const Text('Yeniden aç'),
                      ),
                  ],
                )
              else if (CrmPermissionGuard.canManageCases(widget.staff))
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    FilledButton.icon(
                      onPressed: _busy ? null : _resolve,
                      icon: const Icon(Icons.check),
                      label: const Text('Çözüldü olarak kapat'),
                    ),
                    if (caseRow['status'] != 'waiting_for_customer')
                      OutlinedButton(
                        onPressed: _busy ? null : _waitCustomer,
                        child: const Text('Müşteri / aday bekleniyor'),
                      ),
                    OutlinedButton.icon(
                      onPressed: _busy
                          ? null
                          : () => _logManualContact('call', 'Arandı'),
                      icon: const Icon(Icons.call_outlined, size: 16),
                      label: const Text('Aradım'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _busy
                          ? null
                          : () => _logManualContact('sms', 'SMS attım'),
                      icon: const Icon(Icons.sms_outlined, size: 16),
                      label: const Text('SMS Attım'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _busy
                          ? null
                          : () => _logManualContact('message', 'Mesaj gönderdim'),
                      icon: const Icon(Icons.chat_outlined, size: 16),
                      label: const Text('Mesaj Gönderdim'),
                    ),
                    OutlinedButton.icon(
                      onPressed: _busy ? null : () => _openCustomAiCall(caseRow),
                      icon: const Icon(Icons.phone_in_talk_outlined, size: 16),
                      label: const Text('Özel AI Araması'),
                    ),
                  ],
                ),
              const SizedBox(height: 24),
              Text(
                'Zaman çizelgesi',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              for (final entry in timeline)
                ListTile(
                  dense: true,
                  title: Text(
                    crmCaseActionLabel(entry['action']?.toString()),
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 13,
                    ),
                  ),
                  subtitle: Text(
                    '${entry['actorRole'] ?? ''} • ${entry['actorStaffId']?.toString().substring(0, 6) ?? ''}…',
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
