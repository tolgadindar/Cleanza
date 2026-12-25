import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'ai_chat_consent.dart';
import 'cleanza_assistant_icon.dart';

enum _ChatAuthor { user, assistant }

class _ChatEntry {
  _ChatEntry(this.author, this.text, {this.suggestedActions = const []})
    : time = DateTime.now();
  final _ChatAuthor author;
  final String text;
  final DateTime time;
  // Owner request 2026-10-19: CRM Rehber may suggest a low-stakes action
  // (add a note, log a contact) at the end of its reply; `onApplyAction`
  // being null (the customer/provider Rehber never pass it) means this is
  // always empty for them even if a backend bug ever echoed the field back.
  final List<Map<String, dynamic>> suggestedActions;
  final Set<int> appliedActionIndexes = {};
}

String _formatTime(DateTime t) =>
    '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

/// Shared real-LLM chat UI — used by Cleanza Rehber (customer), Usta Rehber
/// (provider) and CRM Rehber (staff). Only the greeting text, the send
/// callback and the optional human-support handoff differ per role; the
/// visual design and message-list mechanics live here once. See
/// DO_NOT_DUPLICATE.md before adding a fourth near-copy of this widget.
class LlmChatView extends StatefulWidget {
  const LlmChatView({
    super.key,
    required this.greeting,
    required this.sendMessage,
    this.embedded = false,
    this.title,
    this.onHumanSupport,
    this.humanSupportLabel = 'İnsan Destek',
    this.inputHint = 'Bir şey sor...',
    this.errorReplyText =
        'Bir sorun oldu, tekrar dener misin? Acil ise 0850 303 12 35\'ten ulaşabilirsin.',
    this.onApplyAction,
    this.requiresAiConsent = false,
  });

  /// Assistant's opening message, shown before the user sends anything.
  final String greeting;

  /// Sends one turn and returns {'conversationId': ..., 'reply': ...}.
  final Future<Map<String, dynamic>> Function({
    required String message,
    String? conversationId,
  })
  sendMessage;

  /// true when shown inside a bottom sheet that already provides its own
  /// header chrome — hides the Scaffold/AppBar.
  final bool embedded;

  /// AppBar title when not embedded. Ignored when [embedded] is true.
  final String? title;

  /// Shows a "hand off to a human" chip/button when non-null. Pass null to
  /// hide it entirely (e.g. for the internal CRM Rehber, where the user is
  /// already staff).
  final VoidCallback? onHumanSupport;
  final String humanSupportLabel;

  final String inputHint;
  final String errorReplyText;

  /// Owner request 2026-10-19: "önemsiz durumları kendisi halletsin" — but
  /// a human still presses the button. Null for every Rehber except CRM's
  /// (customer/provider Rehber never pass this, so they can never render an
  /// apply button even if a future backend change accidentally echoed
  /// suggestedActions back to them). Executes one suggested action and
  /// throws on failure — the chat shows the failure, it doesn't swallow it.
  final Future<void> Function(Map<String, dynamic> action)? onApplyAction;

  /// true for customers and ustas: no message can be typed or sent until they
  /// agree once that an outside AI answers (see [AiChatConsent]). The CRM
  /// Rehber leaves it false, its users are staff.
  final bool requiresAiConsent;

  @override
  State<LlmChatView> createState() => _LlmChatViewState();
}

class _LlmChatViewState extends State<LlmChatView> {
  final _input = TextEditingController();
  final _scrollController = ScrollController();
  late final List<_ChatEntry> _messages = [
    _ChatEntry(_ChatAuthor.assistant, widget.greeting),
  ];
  String? _conversationId;
  bool _sending = false;

  // null while the stored answer is being read.
  late bool? _aiConsent = widget.requiresAiConsent ? null : true;

  @override
  void initState() {
    super.initState();
    if (widget.requiresAiConsent) _loadAiConsent();
    _input.addListener(_onInputChanged);
  }

  Future<void> _loadAiConsent() async {
    final granted = await AiChatConsent.isGranted();
    // An answer given while this was loading wins.
    if (mounted && _aiConsent == null) setState(() => _aiConsent = granted);
  }

  void _acceptAiConsent() {
    setState(() => _aiConsent = true);
    AiChatConsent.grant();
  }

  void _onInputChanged() => setState(() {});

  @override
  void dispose() {
    _input.removeListener(_onInputChanged);
    _input.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent + 140,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
      );
    });
  }

  Future<void> _send() async {
    final text = _input.text.trim();
    if (text.isEmpty || _sending || _aiConsent != true) return;
    _input.clear();
    setState(() {
      _messages.add(_ChatEntry(_ChatAuthor.user, text));
      _sending = true;
    });
    _scrollToEnd();
    try {
      final result = await widget.sendMessage(
        message: text,
        conversationId: _conversationId,
      );
      if (!mounted) return;
      final rawActions = result['suggestedActions'] as List? ?? const [];
      setState(() {
        _conversationId = result['conversationId'] as String? ?? _conversationId;
        _messages.add(
          _ChatEntry(
            _ChatAuthor.assistant,
            result['reply'] as String? ?? 'Şu anda yanıt veremiyorum.',
            suggestedActions: rawActions
                .map((a) => Map<String, dynamic>.from(a as Map))
                .toList(),
          ),
        );
        _sending = false;
      });
      _scrollToEnd();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _messages.add(_ChatEntry(_ChatAuthor.assistant, widget.errorReplyText));
        _sending = false;
      });
      _scrollToEnd();
    }
  }

  @override
  Widget build(BuildContext context) {
    final body = _buildBody();
    if (widget.embedded) return body;
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: Row(
          children: [
            const CleanzaAssistantIcon(size: 22),
            const SizedBox(width: 8),
            Text(widget.title ?? 'Cleanza Rehber'),
          ],
        ),
        backgroundColor: AppTheme.backgroundOlive,
        foregroundColor: AppTheme.textCream,
        elevation: 0,
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(
            height: 1,
            color: AppTheme.secondaryGrey.withValues(alpha: 0.18),
          ),
        ),
        actions: [
          if (widget.onHumanSupport != null)
            Padding(
              padding: const EdgeInsets.only(right: 4),
              child: _humanSupportChip(dense: false),
            ),
        ],
      ),
      body: body,
    );
  }

  Widget _humanSupportChip({required bool dense}) {
    return OutlinedButton.icon(
      onPressed: widget.onHumanSupport,
      icon: Icon(Icons.support_agent, size: dense ? 15 : 18),
      label: Text(
        widget.humanSupportLabel,
        style: TextStyle(fontSize: dense ? 11.5 : 13),
      ),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppTheme.accentMustard,
        side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
        padding: EdgeInsets.symmetric(
          horizontal: dense ? 10 : 14,
          vertical: dense ? 4 : 8,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        minimumSize: Size.zero,
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
    );
  }

  Widget _buildBody() {
    return Column(
      children: [
        if (widget.embedded && widget.onHumanSupport != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 2, 16, 6),
            child: Align(
              alignment: Alignment.centerRight,
              child: _humanSupportChip(dense: true),
            ),
          ),
        Expanded(
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [AppTheme.backgroundOlive, Color(0xFF25332A)],
              ),
            ),
            child: ListView.builder(
              controller: _scrollController,
              padding: const EdgeInsets.fromLTRB(14, 16, 14, 8),
              itemCount: _messages.length + (_sending ? 1 : 0),
              itemBuilder: (context, index) {
                if (index >= _messages.length) return _typingRow();
                final entry = _messages[index];
                final previousSameAuthor =
                    index > 0 && _messages[index - 1].author == entry.author;
                return _messageRow(entry, tight: previousSameAuthor);
              },
            ),
          ),
        ),
        if (_aiConsent == true)
          _composer()
        else if (_aiConsent == false)
          AiChatConsentCard(onAccept: _acceptAiConsent),
      ],
    );
  }

  Widget _avatar() {
    return Container(
      width: 30,
      height: 30,
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive,
        shape: BoxShape.circle,
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.45),
        ),
      ),
      alignment: Alignment.center,
      child: const CleanzaAssistantIcon(size: 16),
    );
  }

  Widget _messageRow(_ChatEntry entry, {required bool tight}) {
    final isAssistant = entry.author == _ChatAuthor.assistant;
    return Padding(
      padding: EdgeInsets.only(top: tight ? 4 : 14),
      child: Row(
        mainAxisAlignment:
            isAssistant ? MainAxisAlignment.start : MainAxisAlignment.end,
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          if (isAssistant) ...[
            tight ? const SizedBox(width: 30) : _avatar(),
            const SizedBox(width: 8),
          ],
          Flexible(child: _bubble(entry, isAssistant)),
        ],
      ),
    );
  }

  Widget _bubble(_ChatEntry entry, bool isAssistant) {
    return Container(
      constraints: const BoxConstraints(maxWidth: 320),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: isAssistant
            ? AppTheme.surfaceOlive
            : AppTheme.accentMustard.withValues(alpha: 0.92),
        borderRadius: BorderRadius.only(
          topLeft: const Radius.circular(16),
          topRight: const Radius.circular(16),
          bottomLeft: Radius.circular(isAssistant ? 4 : 16),
          bottomRight: Radius.circular(isAssistant ? 16 : 4),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.18),
            blurRadius: 8,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            entry.text,
            style: TextStyle(
              color: isAssistant ? AppTheme.textCream : Colors.black,
              fontSize: 14.5,
              height: 1.38,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            _formatTime(entry.time),
            style: TextStyle(
              fontSize: 10,
              color: isAssistant
                  ? AppTheme.secondaryGrey
                  : Colors.black.withValues(alpha: 0.55),
            ),
          ),
          if (isAssistant &&
              widget.onApplyAction != null &&
              entry.suggestedActions.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (var i = 0; i < entry.suggestedActions.length; i++)
                  _applyActionChip(entry, i),
              ],
            ),
          ],
        ],
      ),
    );
  }

  String _actionLabel(Map<String, dynamic> action) {
    const contactKindTr = {
      'call': 'Arandı',
      'sms': 'SMS atıldı',
      'message': 'Mesaj gönderildi',
    };
    switch (action['type']) {
      case 'add_internal_note':
        return 'Not ekle';
      case 'mark_manual_contact':
        return contactKindTr[action['kind']] ?? 'İletişim kaydet';
      default:
        return 'Uygula';
    }
  }

  Widget _applyActionChip(_ChatEntry entry, int index) {
    final applied = entry.appliedActionIndexes.contains(index);
    return StatefulBuilder(
      builder: (chipContext, setChipState) {
        var busy = false;
        return OutlinedButton.icon(
          onPressed: applied || busy
              ? null
              : () async {
                  setChipState(() => busy = true);
                  try {
                    await widget.onApplyAction!(entry.suggestedActions[index]);
                    entry.appliedActionIndexes.add(index);
                    if (mounted) setState(() {});
                  } catch (e) {
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text('Uygulanamadı: $e')),
                      );
                    }
                  } finally {
                    setChipState(() => busy = false);
                  }
                },
          icon: Icon(
            applied ? Icons.check_circle : Icons.bolt_outlined,
            size: 14,
            color: applied ? Colors.green.shade400 : AppTheme.accentMustard,
          ),
          label: Text(
            applied ? 'Uygulandı' : _actionLabel(entry.suggestedActions[index]),
            style: const TextStyle(fontSize: 12),
          ),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppTheme.accentMustard,
            side: BorderSide(
              color: (applied ? Colors.green.shade400 : AppTheme.accentMustard)
                  .withValues(alpha: 0.5),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            minimumSize: Size.zero,
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
        );
      },
    );
  }

  Widget _typingRow() {
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          _avatar(),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: const BorderRadius.only(
                topLeft: Radius.circular(16),
                topRight: Radius.circular(16),
                bottomRight: Radius.circular(16),
                bottomLeft: Radius.circular(4),
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.18),
                  blurRadius: 8,
                  offset: const Offset(0, 3),
                ),
              ],
            ),
            child: const _TypingDots(),
          ),
        ],
      ),
    );
  }

  Widget _composer() {
    final hasText = _input.text.trim().isNotEmpty;
    final canSend = hasText && !_sending;
    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
        decoration: BoxDecoration(
          color: AppTheme.backgroundOlive,
          border: Border(
            top: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.18),
            ),
          ),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Container(
                constraints: const BoxConstraints(minHeight: 46),
                decoration: BoxDecoration(
                  color: AppTheme.surfaceOlive,
                  borderRadius: BorderRadius.circular(23),
                  border: Border.all(
                    color: AppTheme.secondaryGrey.withValues(alpha: 0.28),
                  ),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 16),
                alignment: Alignment.center,
                child: TextField(
                  controller: _input,
                  minLines: 1,
                  maxLines: 4,
                  textInputAction: TextInputAction.send,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 14.5,
                  ),
                  cursorColor: AppTheme.accentMustard,
                  decoration: InputDecoration(
                    hintText: widget.inputHint,
                    hintStyle: TextStyle(color: AppTheme.secondaryGrey),
                    border: InputBorder.none,
                    isDense: true,
                    contentPadding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  onSubmitted: (_) => _send(),
                ),
              ),
            ),
            const SizedBox(width: 8),
            Material(
              color: canSend
                  ? AppTheme.accentMustard
                  : AppTheme.secondaryGrey.withValues(alpha: 0.25),
              shape: const CircleBorder(),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: canSend ? _send : null,
                child: SizedBox(
                  width: 46,
                  height: 46,
                  child: Icon(
                    Icons.arrow_upward_rounded,
                    color: canSend
                        ? AppTheme.backgroundOlive
                        : AppTheme.secondaryGrey,
                    size: 22,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Three bouncing dots — assistant "typing" indicator.
class _TypingDots extends StatefulWidget {
  const _TypingDots();

  @override
  State<_TypingDots> createState() => _TypingDotsState();
}

class _TypingDotsState extends State<_TypingDots>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  )..repeat();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 34,
      height: 12,
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          return Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: List.generate(3, (i) {
              final t = ((_controller.value - i * 0.22) % 1.0 + 1.0) % 1.0;
              final bounce = t < 0.5 ? (t * 2) : (2 - t * 2);
              final scale = 0.55 + 0.45 * bounce.clamp(0.0, 1.0);
              return Opacity(
                opacity: 0.45 + 0.55 * scale,
                child: Transform.scale(
                  scale: scale,
                  child: Container(
                    width: 7,
                    height: 7,
                    decoration: BoxDecoration(
                      color: AppTheme.accentMustard,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
              );
            }),
          );
        },
      ),
    );
  }
}
