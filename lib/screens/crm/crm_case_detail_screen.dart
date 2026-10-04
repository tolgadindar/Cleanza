import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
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

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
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

  Future<void> _resolve() async {
    await _service.resolveCase(
      caseId: widget.caseId,
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  Future<void> _reopen() async {
    await _service.reopenCase(
      caseId: widget.caseId,
      testRunId: widget.staff.testRunId,
    );
    _reload();
  }

  Future<void> _waitCustomer() async {
    await _service.updateCase({
      'caseId': widget.caseId,
      'status': 'waiting_for_customer',
      'testRunId': widget.staff.testRunId,
    });
    _reload();
  }

  static const _academyLabels = {
    'complete': 'Tamamlandı',
    'incomplete': 'Eksik',
    'overdue': 'Süresi geçti',
    'pending': 'Beklemede',
    'not_started': 'Başlamadı',
  };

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
          future: _service.getProvider360(
            providerId: providerId,
            testRunId: widget.staff.testRunId,
          ),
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
              Text(
                '${caseRow['caseNumber'] ?? ''} • ${caseRow['status'] ?? ''} • ${caseRow['priority'] ?? ''}',
                style: TextStyle(color: AppTheme.secondaryGrey),
              ),
              const SizedBox(height: 8),
              Text(
                caseRow['description']?.toString() ?? '',
                style: TextStyle(color: AppTheme.textCream),
              ),
              if (caseRow['caseType'] == 'provider_request' &&
                  (caseRow['providerId']?.toString().isNotEmpty ?? false))
                _buildProviderStatusPanel(caseRow['providerId'].toString()),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                children: [
                  if (CrmPermissionGuard.canManageCases(widget.staff))
                    OutlinedButton(
                      onPressed: _waitCustomer,
                      child: const Text('Müşteri bekleniyor'),
                    ),
                  if (CrmPermissionGuard.canManageCases(widget.staff))
                    OutlinedButton(
                      onPressed: _resolve,
                      child: const Text('Çöz'),
                    ),
                  if (widget.staff.hasPermission('cases.reopen'))
                    OutlinedButton(
                      onPressed: _reopen,
                      child: const Text('Yeniden aç'),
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
                    entry['action']?.toString() ?? '',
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
