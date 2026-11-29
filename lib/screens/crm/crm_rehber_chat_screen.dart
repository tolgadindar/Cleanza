import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/ai_service.dart';
import '../../services/crm_workspace_service.dart';
import '../../widgets/assistant/llm_chat_view.dart';

/// CRM Rehber — personel/admin tarafı serbest sohbet (gerçek LLM yanıtı).
/// Her mesajda backend, personelin yetkisine göre filtrelenmiş canlı bir
/// operasyonel özet (açık anlaşmazlık/SLA riski/bekleyen onay) enjekte eder.
/// Cleanza Rehber ile aynı [LlmChatView] görünümünü kullanır; insan desteğe
/// yönlendirme yoktur çünkü muhatap zaten Cleanza personeli.
class CrmRehberChatScreen extends StatelessWidget {
  const CrmRehberChatScreen({
    super.key,
    required this.staff,
    this.caseId,
    this.testRunId,
    this.embedded = false,
  });

  final StaffModel staff;
  final String? caseId;
  final String? testRunId;
  final bool embedded;

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canUseAiCopilot(staff)) {
      final body = Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            'CRM Rehber için yetkiniz yok.',
            style: TextStyle(color: AppTheme.secondaryGrey),
          ),
        ),
      );
      if (embedded) return body;
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.admin,
          title: 'CRM Rehber',
        ),
        body: body,
      );
    }

    final service = AiService();
    final workspaceService = CrmWorkspaceService();
    return LlmChatView(
      embedded: embedded,
      title: 'CRM Rehber',
      greeting:
          'Merhaba${(staff.displayName?.isNotEmpty ?? false) ? ' ${staff.displayName}' : ''}. Bugünkü açık anlaşmazlıkları, SLA riskli işleri ve bekleyen usta onaylarını takip ediyorum. Ne üzerinde çalışmak istersin?',
      sendMessage: ({required message, conversationId}) =>
          service.sendCrmRehberMessage(
            message: message,
            conversationId: conversationId,
            caseId: caseId,
            testRunId: testRunId,
          ),
      inputHint: 'Bir vaka ya da öncelik sor...',
      // Owner request 2026-10-19: CRM Rehber may suggest a low-stakes action
      // at the end of its reply; staff press "Uygula" to actually run it —
      // these call the exact same callables the manual case-detail buttons
      // use, so the AI can never do anything staff couldn't already do.
      onApplyAction: (action) async {
        final actionCaseId = action['caseId']?.toString() ?? '';
        if (actionCaseId.isEmpty) {
          throw 'Vaka kimliği eksik';
        }
        switch (action['type']) {
          case 'add_internal_note':
            await workspaceService.addCaseNote(
              caseId: actionCaseId,
              note: action['note']?.toString() ?? '',
              testRunId: testRunId,
            );
            return;
          case 'mark_manual_contact':
            await workspaceService.logManualContact(
              caseId: actionCaseId,
              kind: action['kind']?.toString() ?? '',
              note: action['note']?.toString(),
              testRunId: testRunId,
            );
            return;
          default:
            throw 'Bilinmeyen işlem';
        }
      },
    );
  }
}
