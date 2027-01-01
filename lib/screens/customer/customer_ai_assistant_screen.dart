import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/guide/customer_category_intent_resolver.dart';
import '../../core/marketplace/job_status_mapper.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../features/job_create/job_intake_wizard_screen.dart';
import '../../models/job_card.dart';
import '../../services/ai_service.dart';
import '../../widgets/assistant/cleanza_assistant_actions.dart';
import '../../widgets/guide/category_picker_sheet.dart';
import 'customer_ai_assistant_chat_screen.dart';
import 'customer_price_research_screen.dart';
import 'customer_support_request_screen.dart';

class CustomerAiAssistantScreen extends ConsumerStatefulWidget {
  const CustomerAiAssistantScreen({
    super.key,
    this.testRunId,
    this.embedded = false,
    this.initialAction,
    this.relatedJobId,
  });

  final String? testRunId;
  final bool embedded;
  final CustomerAssistantAction? initialAction;
  final String? relatedJobId;

  @override
  ConsumerState<CustomerAiAssistantScreen> createState() =>
      _CustomerAiAssistantScreenState();
}

class _CustomerAiAssistantScreenState
    extends ConsumerState<CustomerAiAssistantScreen> {
  final _service = AiService();
  final _input = TextEditingController();
  final _answer = TextEditingController();
  bool _loading = false;
  String? _error;
  CustomerAiDraftResult? _result;
  String? _conversationId;
  CustomerCategoryIntentResult? _localIntent;
  String? _confirmedCategoryLabel;
  List<JobCard>? _activeJobsResult;
  bool _askedActiveJob = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _applyInitialAction());
  }

  Future<void> _applyInitialAction() async {
    final action = widget.initialAction;
    if (action == null) return;
    if (action == CustomerAssistantAction.createRequest) {
      await _openIntakeChat();
      return;
    }
    if (action == CustomerAssistantAction.askActiveJob) {
      await _loadActiveJobStatus();
      return;
    }
    if (action == CustomerAssistantAction.learnPriceRange) {
      final route = MaterialPageRoute(
        builder: (_) =>
            CustomerPriceResearchScreen(testRunId: widget.testRunId),
      );
      if (widget.embedded) {
        Navigator.pop(context);
        Navigator.push(context, route);
      } else {
        Navigator.pushReplacement(context, route);
      }
      return;
    }
    if (action == CustomerAssistantAction.reportIssue) {
      _openSupportRequest();
      return;
    }
    _input.text = action.promptTr;
    setState(() {});
  }

  @override
  void dispose() {
    _input.dispose();
    _answer.dispose();
    super.dispose();
  }

  Future<void> _loadActiveJobStatus() async {
    setState(() {
      _loading = true;
      _askedActiveJob = true;
      _error = null;
    });
    try {
      final uid = ref.read(currentUserModelProvider).value?.uid;
      if (uid == null || uid.isEmpty) {
        setState(() {
          _loading = false;
          _activeJobsResult = [];
        });
        return;
      }
      final jobs = await ref.read(customerJobsProvider(uid).future);
      final active = jobs
          .where(
            (job) => !JobStatusMapper.isTerminal(job.firestoreStatus, job: job),
          )
          .toList();
      if (!mounted) return;
      setState(() {
        _activeJobsResult = active;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _activeJobsResult = [];
        _error = 'Aktif iş bilgisi şu anda alınamadı.';
      });
    }
  }

  /// Cleanza Rehber'in kategoriye uygun, tek soru - tek cevap sohbet
  /// akışı (mevcut JobIntakeState/soru şeması yeniden kullanılır).
  Future<void> _openIntakeChat({String? categoryLabel}) async {
    final route = MaterialPageRoute(
      builder: (_) =>
          CustomerAiAssistantChatScreen(initialCategoryLabel: categoryLabel),
    );
    if (widget.embedded) {
      Navigator.pop(context);
      await Navigator.push(context, route);
      return;
    }
    await Navigator.pushReplacement(context, route);
  }

  Future<void> _openCategoryWizard({
    String? categoryLabel,
    String? initialDescription,
  }) async {
    var label = categoryLabel;
    if (label == null || label.trim().isEmpty) {
      label = await CategoryPickerSheet.show(context);
    }
    if (!mounted || label == null || label.trim().isEmpty) return;
    final route = MaterialPageRoute(
      builder: (_) => JobIntakeWizardScreen(
        categoryName: label!,
        initialDescription: initialDescription,
      ),
    );
    if (widget.embedded) {
      Navigator.pop(context);
      await Navigator.push(context, route);
      return;
    }
    await Navigator.pushReplacement(context, route);
  }

  void _openSupportRequest() {
    final route = MaterialPageRoute(
      builder: (_) => CustomerSupportRequestScreen(
        relatedJobId: widget.relatedJobId,
        testRunId: widget.testRunId,
      ),
    );
    if (widget.embedded) {
      Navigator.pop(context);
      Navigator.push(context, route);
      return;
    }
    Navigator.push(context, route);
  }

  Future<void> _submitDescription() async {
    final text = _input.text.trim();
    if (text.length < 8) {
      setState(
        () => _error = 'Lütfen hizmet ihtiyacınızı biraz daha açıklayın.',
      );
      return;
    }
    final local = CustomerCategoryIntentResolver.classify(text);
    final savedCity = ref.read(currentUserModelProvider).value?.city?.trim();
    setState(() {
      _loading = true;
      _error = null;
      _localIntent = local;
      _confirmedCategoryLabel = null;
    });
    try {
      final draft = await _service.createCustomerDraft(
        description: text,
        city: savedCity == null || savedCity.isEmpty ? null : savedCity,
        testRunId: widget.testRunId,
      );
      if (containsProhibitedAiProjection(draft.draft)) {
        throw StateError('projection');
      }
      setState(() {
        _result = draft;
        _conversationId = draft.conversationId;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = kCustomerAiFallbackTr;
      });
    }
  }

  Future<void> _submitAnswer() async {
    if (_conversationId == null) return;
    setState(() => _loading = true);
    try {
      final draft = await _service.continueCustomerDraft(
        conversationId: _conversationId!,
        answer: _answer.text.trim(),
      );
      setState(() {
        _result = draft;
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _loading = false;
        _error = kCustomerAiFallbackTr;
      });
    }
  }

  Future<void> _confirmDraft() async {
    if (_conversationId == null) return;
    setState(() => _loading = true);
    try {
      await _service.confirmCustomerDraft(
        conversationId: _conversationId!,
        testRunId: widget.testRunId,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Talebiniz oluşturuldu.')));
      Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _loading = false;
        _error = 'Taslak onaylanamadı. Standart formu deneyin.';
      });
    }
  }

  String? _resolvedCategoryLabel() {
    if (_confirmedCategoryLabel != null) return _confirmedCategoryLabel;
    final draftCategory = _result?.draft['category']?.toString().trim();
    if (draftCategory != null &&
        draftCategory.isNotEmpty &&
        draftCategory != 'Belirsiz') {
      return draftCategory;
    }
    return _localIntent?.primary?.intakeLabel;
  }

  Future<void> _continueWithCategory() async {
    final intent = _localIntent;
    final draftCategory = _resolvedCategoryLabel();
    final description = _input.text.trim();
    if (intent?.requiresManualPick == true && draftCategory == null) {
      await _openIntakeChatWithDescription(description);
      return;
    }
    final label = draftCategory ?? intent?.primary?.intakeLabel;
    if (label == null || label.isEmpty) {
      await _openIntakeChatWithDescription(description);
      return;
    }
    await _openIntakeChatWithDescription(description, categoryLabel: label);
  }

  Future<void> _openIntakeChatWithDescription(
    String description, {
    String? categoryLabel,
  }) async {
    final route = MaterialPageRoute(
      builder: (_) => CustomerAiAssistantChatScreen(
        initialCategoryLabel: categoryLabel,
        initialDescription: description.isEmpty ? null : description,
      ),
    );
    if (widget.embedded) {
      Navigator.pop(context);
      await Navigator.push(context, route);
      return;
    }
    await Navigator.pushReplacement(context, route);
  }

  @override
  Widget build(BuildContext context) {
    final content = _buildContent();
    if (widget.embedded) return content;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Akıllı Asistan',
        actions: [
          TextButton(
            onPressed: () => _openCategoryWizard(
              initialDescription: _input.text.trim().isNotEmpty
                  ? _input.text.trim()
                  : null,
            ),
            child: const Text('Standart form'),
          ),
        ],
      ),
      body: content,
    );
  }

  Widget _buildContent() {
    if (_askedActiveJob) return _buildActiveJobStatus();
    final draft = _result?.draft ?? {};
    final category =
        _resolvedCategoryLabel() ?? draft['category'] as String? ?? '—';
    final confidence =
        _localIntent?.primary?.confidence ??
        (draft['confidence'] as num?)?.toDouble();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error != null)
          Card(
            color: Colors.orange.shade900,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Text(_error!, style: const TextStyle(color: Colors.white)),
            ),
          ),
        if (_result == null) ...[
          Text(
            'Hizmet ihtiyacınızı kısaca yazın.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          const SizedBox(height: 6),
          Text(
            'Kategori, aciliyet ve keşif ihtiyacı için yönlendirme alırsınız.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _input,
            maxLines: 4,
            decoration: const InputDecoration(
              hintText: 'Örn: Musluk akıtıyor, Konak',
              filled: true,
            ),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _loading ? null : _submitDescription,
            child: _loading
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Kategoriyi belirle'),
          ),
        ] else ...[
          _section('Önerilen kategori', category),
          if (confidence != null)
            _section(
              'Güven',
              confidence >=
                      CustomerCategoryIntentResolver.lowConfidenceThreshold
                  ? 'Yüksek'
                  : 'Düşük — kategori seçmeniz gerekebilir',
            ),
          if (_localIntent?.alternates.isNotEmpty == true)
            _section(
              'Diğer olasılıklar',
              _localIntent!.alternates.map((a) => a.intakeLabel).join(', '),
            ),
          if (_result?.assistantMessage != null)
            _section('Yanıt', _result!.assistantMessage!),
          if (_result?.clarifyingQuestion != null) ...[
            _section('Soru', _result!.clarifyingQuestion!),
            TextField(
              controller: _answer,
              decoration: const InputDecoration(labelText: 'Yanıtınız'),
            ),
            TextButton(onPressed: _submitAnswer, child: const Text('Gönder')),
          ],
          if (draft['priceRangeReference'] != null)
            _section(
              'Fiyat aralığı',
              '${draft['priceRangeReference']} (tahmini)',
            ),
          if (_result?.isBindingPrice == false)
            Text(
              'Gösterilen fiyat bağlayıcı değildir.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
          const SizedBox(height: 16),
          if (_localIntent?.requiresManualPick == true)
            OutlinedButton(
              onPressed: () =>
                  _openCategoryWizard(initialDescription: _input.text.trim()),
              child: const Text('12 kategoriden seç'),
            ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _loading ? null : _continueWithCategory,
            child: const Text('Kategoriyi onayla ve forma devam et'),
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _loading ? null : _confirmDraft,
            child: const Text('Taslağı onayla ve talep oluştur'),
          ),
        ],
      ],
    );
  }

  Widget _buildActiveJobStatus() {
    if (_loading) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: CircularProgressIndicator(),
        ),
      );
    }
    final jobs = _activeJobsResult ?? const [];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (jobs.isEmpty) ...[
          Text(
            'Şu anda aktif bir iş talebiniz görünmüyor.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: () => _openIntakeChatWithDescription(''),
            child: const Text('Yeni Talep Oluştur'),
          ),
        ] else ...[
          Text(
            jobs.length == 1
                ? 'Aktif işiniz:'
                : 'Aktif işleriniz (${jobs.length}):',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 10),
          for (final job in jobs)
            Card(
              color: AppTheme.surfaceOlive,
              child: ListTile(
                title: Text(
                  job.serviceType?.trim().isNotEmpty == true
                      ? job.serviceType!
                      : job.category,
                  style: TextStyle(color: AppTheme.textCream),
                ),
                subtitle: Text(
                  JobStatusMapper.turkishLabelForJob(job),
                  style: TextStyle(color: AppTheme.secondaryGrey),
                ),
              ),
            ),
        ],
      ],
    );
  }

  Widget _section(String title, String body) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(
            fontWeight: FontWeight.bold,
            color: AppTheme.accentMustard,
          ),
        ),
        const SizedBox(height: 4),
        Text(body, style: TextStyle(color: AppTheme.textCream)),
      ],
    ),
  );
}
