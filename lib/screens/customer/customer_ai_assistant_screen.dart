import 'package:flutter/material.dart';

import '../../core/crm/ai_assistance_data.dart';
import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_wizard_screen.dart';
import '../../services/ai_service.dart';
import '../../widgets/assistant/cleanza_assistant_actions.dart';
import 'customer_price_research_screen.dart';

class CustomerAiAssistantScreen extends StatefulWidget {
  const CustomerAiAssistantScreen({
    super.key,
    this.testRunId,
    this.embedded = false,
    this.initialAction,
  });

  final String? testRunId;
  final bool embedded;
  final CustomerAssistantAction? initialAction;

  @override
  State<CustomerAiAssistantScreen> createState() =>
      _CustomerAiAssistantScreenState();
}

class _CustomerAiAssistantScreenState extends State<CustomerAiAssistantScreen> {
  final _service = AiService();
  final _input = TextEditingController();
  final _answer = TextEditingController();
  bool _loading = false;
  String? _error;
  CustomerAiDraftResult? _result;
  String? _conversationId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _applyInitialAction());
  }

  void _applyInitialAction() {
    final action = widget.initialAction;
    if (action == null) return;
    if (action == CustomerAssistantAction.createRequest) {
      _openStandardForm();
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
    _input.text = action.promptTr;
    setState(() {});
  }

  @override
  void dispose() {
    _input.dispose();
    _answer.dispose();
    super.dispose();
  }

  Future<void> _submitDescription() async {
    final text = _input.text.trim();
    if (text.length < 8) {
      setState(
        () => _error = 'Lütfen hizmet ihtiyacınızı biraz daha açıklayın.',
      );
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final draft = await _service.createCustomerDraft(
        description: text,
        city: 'İzmir',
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

  void _openStandardForm() {
    final route = MaterialPageRoute(
      builder: (_) => const JobIntakeWizardScreen(categoryName: 'Temizlik'),
    );
    if (widget.embedded) {
      Navigator.pop(context);
      Navigator.push(context, route);
      return;
    }
    Navigator.pushReplacement(context, route);
  }

  @override
  Widget build(BuildContext context) {
    final content = _buildContent();
    if (widget.embedded) return content;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Akıllı Asistan'),
        actions: [
          TextButton(
            onPressed: _openStandardForm,
            child: const Text('Standart form'),
          ),
        ],
      ),
      body: content,
    );
  }

  Widget _buildContent() {
    final draft = _result?.draft ?? {};
    final category = draft['category'] as String? ?? '—';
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
          const Text(
            'Hizmet ihtiyacınızı kısaca yazın.',
            style: TextStyle(color: AppTheme.textCream),
          ),
          const SizedBox(height: 6),
          const Text(
            'Kategori, aciliyet ve keşif ihtiyacı için yönlendirme alırsınız.',
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _input,
            maxLines: 4,
            decoration: const InputDecoration(
              hintText: 'Örn: 3+1 ev temizliği, Bornova',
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
                : const Text('Taslak oluştur'),
          ),
        ] else ...[
          _section('Önerilen kategori', category),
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
            const Text(
              'Gösterilen fiyat bağlayıcı değildir.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _loading ? null : _confirmDraft,
            child: const Text('Taslağı onayla ve talep oluştur'),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: _openStandardForm,
            child: const Text('Standart form ile devam et'),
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
          style: const TextStyle(
            fontWeight: FontWeight.bold,
            color: AppTheme.accentMustard,
          ),
        ),
        const SizedBox(height: 4),
        Text(body, style: const TextStyle(color: AppTheme.textCream)),
      ],
    ),
  );
}
