import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/ai_service.dart';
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
            style: const TextStyle(color: AppTheme.secondaryGrey),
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
    );
  }
}
