import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_config.dart';
import '../../features/job_create/job_intake_wizard_screen.dart';
import '../../features/job_create/models/job_intake_models.dart';
import '../../features/job_create/widgets/intake_question_field.dart';
import '../../widgets/assistant/job_intake_chat_controller.dart';
import '../../widgets/guide/category_picker_sheet.dart';

/// Cleanza Rehber'in "Talep Oluştur" sohbet akışı — kategoriye uygun
/// sorular tek tek sorulur, ardından adres/zamanlama/medya/gönderim için
/// kanıtlanmış [JobIntakeWizardScreen] akışına devredilir.
class CustomerAiAssistantChatScreen extends StatefulWidget {
  const CustomerAiAssistantChatScreen({
    super.key,
    this.initialCategoryLabel,
    this.initialDescription,
  });

  final String? initialCategoryLabel;
  final String? initialDescription;

  @override
  State<CustomerAiAssistantChatScreen> createState() =>
      _CustomerAiAssistantChatScreenState();
}

class _CustomerAiAssistantChatScreenState
    extends State<CustomerAiAssistantChatScreen> {
  // Çoklu seçim sorularında seçimler önce burada tutulur — doğrudan
  // controller.state.answers'a yazılırsa, o soru "cevaplanmış" sayılıp
  // kullanıcı "Devam Et"e basmadan bir sonraki soruya atlanırdı (bkz.
  // JobIntakeChatController.currentQuestion, boş olmayan her değeri
  // "cevaplanmış" kabul eder).
  String? _pendingMultiChoiceQuestionId;
  List<String> _pendingMultiChoiceValues = const [];
  final _controller = JobIntakeChatController();
  final _scrollController = ScrollController();
  final _textAnswerController = TextEditingController();
  bool _handedOff = false;

  @override
  void initState() {
    super.initState();
    _controller.addListener(_onChanged);
    final initial = widget.initialCategoryLabel?.trim();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (initial != null && initial.isNotEmpty) {
        _controller.selectCategory(JobIntakeConfig.resolveCategory(initial));
      } else {
        _pickCategory();
      }
    });
  }

  @override
  void dispose() {
    _controller.removeListener(_onChanged);
    _controller.dispose();
    _scrollController.dispose();
    _textAnswerController.dispose();
    super.dispose();
  }

  void _onChanged() {
    setState(() {});
    WidgetsBinding.instance.addPostFrameCallback((_) => _scrollToEnd());
    if (_controller.isReadyForHandoff && !_handedOff) {
      _handedOff = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _handOffToWizard());
    }
  }

  void _scrollToEnd() {
    if (!_scrollController.hasClients) return;
    _scrollController.animateTo(
      _scrollController.position.maxScrollExtent + 120,
      duration: const Duration(milliseconds: 200),
      curve: Curves.easeOut,
    );
  }

  Future<void> _pickCategory() async {
    final label = await CategoryPickerSheet.show(context);
    if (!mounted || label == null || label.trim().isEmpty) {
      if (mounted) Navigator.of(context).maybePop();
      return;
    }
    _controller.selectCategory(JobIntakeConfig.resolveCategory(label));
  }

  Future<void> _handOffToWizard() async {
    final state = _controller.state;
    if (state == null) return;
    final route = MaterialPageRoute(
      builder: (_) => JobIntakeWizardScreen(
        categoryName: state.categoryConfig.label,
        initialServiceType: state.selectedServiceType,
        initialAnswers: Map<String, dynamic>.from(state.answers),
        initialDescription: widget.initialDescription,
      ),
    );
    await Navigator.of(context).pushReplacement(route);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Cleanza Rehber',
      ),
      body: Column(
        children: [
          Expanded(
            child: ListView(
              controller: _scrollController,
              padding: const EdgeInsets.all(16),
              children: [
                for (final bubble in _controller.transcript) _bubble(bubble),
                if (_controller.hasCategory &&
                    _controller.needsServiceType == false &&
                    _controller.currentQuestion != null)
                  _bubble(
                    ChatBubble(
                      author: ChatBubbleAuthor.assistant,
                      text: _controller.currentQuestion!.label,
                    ),
                  ),
                if (_controller.isReadyForHandoff)
                  _bubble(
                    const ChatBubble(
                      author: ChatBubbleAuthor.assistant,
                      text:
                          'Teşekkürler! Şimdi adres, zamanlama ve fotoğraf '
                          'bilgilerinizi alacağım.',
                    ),
                  ),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: _buildInputArea(),
            ),
          ),
        ],
      ),
    );
  }

  Widget _bubble(ChatBubble bubble) {
    final isAssistant = bubble.author == ChatBubbleAuthor.assistant;
    return Align(
      alignment: isAssistant ? Alignment.centerLeft : Alignment.centerRight,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        constraints: const BoxConstraints(maxWidth: 320),
        decoration: BoxDecoration(
          color: isAssistant
              ? AppTheme.surfaceOlive
              : AppTheme.accentMustard.withValues(alpha: 0.85),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Text(
          bubble.text,
          style: TextStyle(
            color: isAssistant ? AppTheme.textCream : Colors.black,
          ),
        ),
      ),
    );
  }

  Widget _buildInputArea() {
    if (!_controller.hasCategory) {
      return OutlinedButton(
        onPressed: _pickCategory,
        child: const Text('Kategori seç'),
      );
    }
    if (_controller.needsServiceType) {
      final config = _controller.state!.categoryConfig;
      return Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
        ),
        constraints: const BoxConstraints(maxHeight: 320),
        child: SingleChildScrollView(
          child: IntakeServiceTypePicker(
            serviceTypes: config.serviceTypes,
            selected: _controller.state!.selectedServiceType,
            onSelected: _controller.selectServiceType,
          ),
        ),
      );
    }
    final question = _controller.currentQuestion;
    if (question != null) {
      if (question.type == IntakeQuestionType.text ||
          question.type == IntakeQuestionType.number) {
        return _textAnswerInput(question);
      }
      final isMultiChoice = question.type == IntakeQuestionType.multiChoice;
      if (isMultiChoice && _pendingMultiChoiceQuestionId != question.id) {
        _pendingMultiChoiceQuestionId = question.id;
        _pendingMultiChoiceValues = const [];
      }
      final pendingValue = isMultiChoice
          ? _pendingMultiChoiceValues
          : _controller.state!.answers[question.id];
      return Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(12),
        ),
        constraints: const BoxConstraints(maxHeight: 400),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              IntakeQuestionField(
                question: question,
                value: pendingValue,
                onChanged: (value) {
                  if (isMultiChoice) {
                    setState(
                      () => _pendingMultiChoiceValues =
                          (value as List?)?.cast<String>() ?? const [],
                    );
                    return;
                  }
                  _controller.answerCurrent(value);
                },
              ),
              if (isMultiChoice)
                FilledButton(
                  onPressed: (pendingValue is List && pendingValue.isNotEmpty)
                      ? () => _controller.answerCurrent(pendingValue)
                      : null,
                  child: const Text('Devam Et'),
                ),
            ],
          ),
        ),
      );
    }
    if (_controller.isReadyForHandoff) {
      final hasMultiPending = _controller.state!.answers.values.any(
        (v) => v is List && v.isEmpty,
      );
      return FilledButton(
        onPressed: hasMultiPending
            ? null
            : () {
                if (!_handedOff) {
                  _handedOff = true;
                  _handOffToWizard();
                }
              },
        child: const Text('Devam Et'),
      );
    }
    return const SizedBox.shrink();
  }

  String? _textInputForQuestionId;

  Widget _textAnswerInput(IntakeQuestion question) {
    if (_textInputForQuestionId != question.id) {
      _textInputForQuestionId = question.id;
      _textAnswerController.clear();
    }
    void submit() {
      final v = _textAnswerController.text.trim();
      if (v.isEmpty) return;
      _textAnswerController.clear();
      _controller.answerCurrent(v);
    }

    return Row(
      children: [
        Expanded(
          child: TextField(
            controller: _textAnswerController,
            keyboardType: question.type == IntakeQuestionType.number
                ? TextInputType.number
                : TextInputType.text,
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              hintText: question.placeholder ?? question.label,
              filled: true,
              fillColor: AppTheme.surfaceOlive,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(10),
              ),
            ),
            onSubmitted: (_) => submit(),
          ),
        ),
        const SizedBox(width: 8),
        IconButton(
          onPressed: submit,
          icon: const Icon(Icons.send, color: AppTheme.accentMustard),
        ),
      ],
    );
  }
}
