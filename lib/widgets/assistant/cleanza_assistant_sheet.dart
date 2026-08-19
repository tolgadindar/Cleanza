import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../screens/crm/crm_rehber_chat_screen.dart';
import '../../screens/customer/cleanza_rehber_chat_screen.dart';
import '../../screens/customer/customer_ai_assistant_screen.dart';
import '../../screens/provider/provider_ai_assistant_screen.dart';
import '../../screens/provider/provider_rehber_chat_screen.dart';
import '../../models/staff_model.dart';
import 'cleanza_assistant_actions.dart';
import 'cleanza_assistant_icon.dart';
import 'cleanza_assistant_role.dart';

/// Opens the role-aware assistant as a bottom sheet panel.
class CleanzaAssistantSheet {
  CleanzaAssistantSheet._();

  static Future<void> show(
    BuildContext context, {
    required CleanzaAssistantRole role,
    String? jobId,
    String? testRunId,
    StaffModel? staff,
    String? caseId,
    CustomerAssistantAction? customerAction,
    ProviderAssistantAction? providerAction,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) {
        // showModalBottomSheet does not shrink/reposition its content for the
        // keyboard on its own — without this, the fixed-height sheet below
        // stays anchored to the top of the screen and the input row at its
        // bottom ends up hidden behind the keyboard while typing.
        final viewInsets = MediaQuery.viewInsetsOf(ctx);
        final maxHeight = MediaQuery.sizeOf(ctx).height * 0.88;
        final height = (maxHeight - viewInsets.bottom).clamp(280.0, maxHeight);
        return Padding(
          padding: EdgeInsets.only(bottom: viewInsets.bottom),
          child: SafeArea(
          child: SizedBox(
            height: height,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: 8),
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.6),
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 8, 4),
                  child: Row(
                    children: [
                      const CleanzaAssistantIcon(size: 28),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              role.sheetTitleTr,
                              style: const TextStyle(
                                color: AppTheme.textCream,
                                fontWeight: FontWeight.w700,
                                fontSize: 17,
                              ),
                            ),
                            Text(
                              role.sheetSubtitleTr,
                              style: const TextStyle(
                                color: AppTheme.secondaryGrey,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Kapat',
                        onPressed: () => Navigator.pop(ctx),
                        icon: const Icon(
                          Icons.close,
                          color: AppTheme.textCream,
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Text(
                    role.safetyNoteTr,
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 12,
                      height: 1.35,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                _quickActions(ctx, role, customerAction, providerAction),
                const Divider(height: 1, color: AppTheme.secondaryGrey),
                Expanded(
                  child: _panelBody(
                    role,
                    jobId,
                    testRunId,
                    staff,
                    caseId,
                    customerAction,
                    providerAction,
                  ),
                ),
              ],
            ),
          ),
          ),
        );
      },
    );
  }

  static Widget _quickActions(
    BuildContext context,
    CleanzaAssistantRole role,
    CustomerAssistantAction? selectedCustomer,
    ProviderAssistantAction? selectedProvider,
  ) {
    return switch (role) {
      CleanzaAssistantRole.customer => _actionChips<CustomerAssistantAction>(
        context: context,
        actions: customerAssistantActions(),
        label: (a) => a.labelTr,
        selected: selectedCustomer,
        onSelected: (action) {
          Navigator.pop(context);
          show(context, role: role, customerAction: action);
        },
      ),
      CleanzaAssistantRole.provider => _actionChips<ProviderAssistantAction>(
        context: context,
        actions: providerAssistantActions(),
        label: (a) => a.labelTr,
        selected: selectedProvider,
        onSelected: (action) {
          Navigator.pop(context);
          show(context, role: role, providerAction: action);
        },
      ),
      _ => const SizedBox.shrink(),
    };
  }

  static Widget _actionChips<T>({
    required BuildContext context,
    required List<T> actions,
    required String Function(T) label,
    required void Function(T) onSelected,
    T? selected,
  }) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
      child: Row(
        children: [
          for (final action in actions)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Semantics(
                button: true,
                label: label(action),
                child: FilterChip(
                  label: Text(
                    label(action),
                    style: TextStyle(
                      fontSize: 11,
                      color: action == selected
                          ? AppTheme.backgroundOlive
                          : AppTheme.textCream,
                    ),
                  ),
                  selected: action == selected,
                  selectedColor: AppTheme.accentMustard,
                  backgroundColor: AppTheme.backgroundOlive,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.5),
                  ),
                  onSelected: (_) => onSelected(action),
                ),
              ),
            ),
        ],
      ),
    );
  }

  static Widget _panelBody(
    CleanzaAssistantRole role,
    String? jobId,
    String? testRunId,
    StaffModel? staff,
    String? caseId,
    CustomerAssistantAction? customerAction,
    ProviderAssistantAction? providerAction,
  ) {
    return switch (role) {
      CleanzaAssistantRole.customer => customerAction == null
          ? CleanzaRehberChatScreen(embedded: true, testRunId: testRunId)
          : CustomerAiAssistantScreen(
              embedded: true,
              testRunId: testRunId,
              initialAction: customerAction,
            ),
      CleanzaAssistantRole.provider => providerAction == null
          ? ProviderRehberChatScreen(embedded: true, testRunId: testRunId)
          : ProviderAiAssistantScreen(
              embedded: true,
              testRunId: testRunId,
              jobId: jobId,
              initialAction: providerAction,
            ),
      CleanzaAssistantRole.crm || CleanzaAssistantRole.admin =>
        staff != null
            ? CrmRehberChatScreen(staff: staff, caseId: caseId, testRunId: testRunId, embedded: true)
            : const Center(
                child: Text(
                  'CRM asistanı için oturum gerekli.',
                  style: TextStyle(color: AppTheme.secondaryGrey),
                ),
              ),
    };
  }
}

/// Backward-compatible alias.
typedef CleanzaAssistantPanel = CleanzaAssistantSheet;
