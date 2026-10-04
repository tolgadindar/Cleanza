import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/ai_service.dart';
import '../../widgets/assistant/cleanza_assistant_actions.dart';

class ProviderAiAssistantScreen extends StatefulWidget {
  const ProviderAiAssistantScreen({
    super.key,
    this.testRunId,
    this.jobId,
    this.embedded = false,
    this.initialAction,
  });

  final String? testRunId;
  final String? jobId;
  final bool embedded;
  final ProviderAssistantAction? initialAction;

  @override
  State<ProviderAiAssistantScreen> createState() =>
      _ProviderAiAssistantScreenState();
}

class _ProviderAiAssistantScreenState extends State<ProviderAiAssistantScreen> {
  final _service = AiService();
  bool _loading = true;
  String? _error;
  ProviderAiBrief? _brief;
  String? _messageDraft;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ProviderAiAssistantScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialAction != widget.initialAction && !_loading) {
      _applyInitialAction();
    }
  }

  void _applyInitialAction() {
    final action = widget.initialAction;
    if (action == null || _brief == null) return;
    switch (action) {
      case ProviderAssistantAction.draftMessage:
        _draftMessage();
      case ProviderAssistantAction.draftOffer:
        setState(() {
          _highlight =
              _brief!.messageDraftHint ?? 'Teklif için iş detayını inceleyin.';
        });
      case ProviderAssistantAction.checkEvidence:
        setState(() => _highlight = _brief!.evidenceReminder);
      case ProviderAssistantAction.educationAdvice:
        setState(
          () => _highlight =
              _brief!.eligibilityNote ??
              'Cleanza Akademi modüllerini inceleyin.',
        );
      case ProviderAssistantAction.whyNotFit:
        setState(
          () => _highlight =
              'Uygunluk, belge, eğitim ve kapasite kriterlerine göre değerlendirilir.',
        );
      case ProviderAssistantAction.nextStep:
        setState(() => _highlight = _brief!.nextAction);
      case ProviderAssistantAction.summarizeJob:
        setState(() => _highlight = _brief!.todaySummary);
    }
  }

  String? _highlight;

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final brief = await _service.getProviderBrief(
        testRunId: widget.testRunId,
      );
      setState(() {
        _brief = brief;
        _loading = false;
      });
      _applyInitialAction();
    } catch (e) {
      setState(() {
        _loading = false;
        _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        );
      });
    }
  }

  Future<void> _draftMessage() async {
    final jobId = widget.jobId;
    if (jobId == null || jobId.isEmpty) {
      setState(
        () =>
            _messageDraft = 'Aktif iş seçildiğinde mesaj taslağı oluşturulur.',
      );
      return;
    }
    try {
      final result = await _service.createProviderMessageDraft(jobId: jobId);
      setState(() => _messageDraft = result['draftText'] as String?);
    } catch (e) {
      setState(
        () => _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final content = _buildContent();
    if (widget.embedded) return content;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Usta Asistanı',
      ),
      body: content,
    );
  }

  Widget _buildContent() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error != null)
          Text(_error!, style: const TextStyle(color: Colors.orange)),
        if (_brief != null) ...[
          if (_highlight != null) ...[
            Card(
              color: AppTheme.accentMustard.withValues(alpha: 0.15),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Text(
                  _highlight!,
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
          _tile('Bugün', _brief!.todaySummary),
          _tile('Sıradaki iş', _brief!.nextAction),
          _tile(
            'Teklif önerisi',
            _brief!.messageDraftHint ?? 'İş detayını inceleyin.',
          ),
          _tile('Kanıt / OTP / kapanış', _brief!.evidenceReminder),
          if (_brief!.eligibilityNote != null)
            _tile('Eğitim / belge', _brief!.eligibilityNote!),
          const SizedBox(height: 8),
          Text(
            'Mesaj ve teklifler otomatik gönderilmez; program değişikliği onayınızla yapılır.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: _draftMessage,
            child: const Text('Müşteriye mesaj taslağı'),
          ),
          if (_messageDraft != null) ...[
            const SizedBox(height: 8),
            Card(
              color: AppTheme.surfaceOlive,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      _messageDraft!,
                      style: TextStyle(color: AppTheme.textCream),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Göndermeden önce kontrol edin. Otomatik gönderilmez.',
                      style: TextStyle(
                        fontSize: 11,
                        color: AppTheme.secondaryGrey,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ],
    );
  }

  Widget _tile(String title, String body) => Card(
    color: AppTheme.surfaceOlive,
    margin: const EdgeInsets.only(bottom: 10),
    child: ListTile(
      title: Text(title, style: TextStyle(color: AppTheme.accentMustard)),
      subtitle: Text(body, style: TextStyle(color: AppTheme.textCream)),
    ),
  );
}
