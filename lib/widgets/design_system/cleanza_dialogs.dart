import 'package:flutter/material.dart';

import '../../core/theme/cleanza_design_tokens.dart';
import 'cleanza_buttons.dart';

class CleanzaConfirmationDialog extends StatelessWidget {
  const CleanzaConfirmationDialog({
    super.key,
    required this.title,
    required this.message,
    this.confirmLabel = 'Onayla',
    this.cancelLabel = 'Vazgeç',
    this.destructive = false,
  });

  final String title;
  final String message;
  final String confirmLabel;
  final String cancelLabel;
  final bool destructive;

  static Future<bool?> show(
    BuildContext context, {
    required String title,
    required String message,
    String confirmLabel = 'Onayla',
    String cancelLabel = 'Vazgeç',
    bool destructive = false,
  }) {
    return showDialog<bool>(
      context: context,
      builder: (context) => CleanzaConfirmationDialog(
        title: title,
        message: message,
        confirmLabel: confirmLabel,
        cancelLabel: cancelLabel,
        destructive: destructive,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: Text(cancelLabel),
        ),
        destructive
            ? CleanzaDestructiveButton(
                label: confirmLabel,
                fullWidth: false,
                onPressed: () => Navigator.pop(context, true),
              )
            : FilledButton(
                onPressed: () => Navigator.pop(context, true),
                child: Text(confirmLabel),
              ),
      ],
    );
  }
}

class CleanzaReasonDialog extends StatefulWidget {
  const CleanzaReasonDialog({
    super.key,
    required this.title,
    this.message,
    this.confirmLabel = 'Onayla',
    this.hint = 'Kısa bir gerekçe yazın',
    this.minLength = 3,
  });

  final String title;
  final String? message;
  final String confirmLabel;
  final String hint;
  final int minLength;

  static Future<String?> show(
    BuildContext context, {
    required String title,
    String? message,
    String confirmLabel = 'Onayla',
    String hint = 'Kısa bir gerekçe yazın',
    int minLength = 3,
  }) {
    return showDialog<String>(
      context: context,
      builder: (context) => CleanzaReasonDialog(
        title: title,
        message: message,
        confirmLabel: confirmLabel,
        hint: hint,
        minLength: minLength,
      ),
    );
  }

  @override
  State<CleanzaReasonDialog> createState() => _CleanzaReasonDialogState();
}

class _CleanzaReasonDialogState extends State<CleanzaReasonDialog> {
  final _controller = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    final text = _controller.text.trim();
    if (text.length < widget.minLength) {
      setState(
        () => _error = 'Lütfen en az ${widget.minLength} karakter yazın.',
      );
      return;
    }
    Navigator.pop(context, text);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.message != null) ...[
            Text(
              widget.message!,
              style: const TextStyle(color: CleanzaDesignTokens.textSecondary),
            ),
            const SizedBox(height: CleanzaDesignTokens.space12),
          ],
          TextField(
            controller: _controller,
            maxLines: 3,
            decoration: InputDecoration(
              hintText: widget.hint,
              errorText: _error,
            ),
            onChanged: (_) {
              if (_error != null) setState(() => _error = null);
            },
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Vazgeç'),
        ),
        FilledButton(onPressed: _submit, child: Text(widget.confirmLabel)),
      ],
    );
  }
}

class CleanzaInfoBanner extends StatelessWidget {
  const CleanzaInfoBanner({
    super.key,
    required this.message,
    this.tone = CleanzaBannerTone.info,
    this.onDismiss,
  });

  final String message;
  final CleanzaBannerTone tone;
  final VoidCallback? onDismiss;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, icon) = switch (tone) {
      CleanzaBannerTone.success => (
        CleanzaDesignTokens.success.withValues(alpha: 0.1),
        CleanzaDesignTokens.success,
        Icons.check_circle_outline,
      ),
      CleanzaBannerTone.warning => (
        CleanzaDesignTokens.warning.withValues(alpha: 0.12),
        CleanzaDesignTokens.warning,
        Icons.warning_amber_outlined,
      ),
      CleanzaBannerTone.error => (
        CleanzaDesignTokens.error.withValues(alpha: 0.1),
        CleanzaDesignTokens.error,
        Icons.error_outline,
      ),
      CleanzaBannerTone.info => (
        CleanzaDesignTokens.info.withValues(alpha: 0.1),
        CleanzaDesignTokens.info,
        Icons.info_outline,
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: CleanzaDesignTokens.space12,
        vertical: CleanzaDesignTokens.space12,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(CleanzaDesignTokens.radiusSmall),
        border: Border.all(color: fg.withValues(alpha: 0.25)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: fg, size: 20),
          const SizedBox(width: CleanzaDesignTokens.space8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: fg,
                fontSize: CleanzaDesignTokens.supporting,
              ),
            ),
          ),
          if (onDismiss != null)
            IconButton(
              onPressed: onDismiss,
              icon: Icon(Icons.close, size: 18, color: fg),
              tooltip: 'Kapat',
            ),
        ],
      ),
    );
  }
}

enum CleanzaBannerTone { info, success, warning, error }

class CleanzaRenderErrorFallback extends StatelessWidget {
  const CleanzaRenderErrorFallback({super.key, this.onRetry});

  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: CleanzaDesignTokens.background,
      child: Center(
        child: Padding(
          padding: CleanzaDesignTokens.pagePadding,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.refresh,
                size: 48,
                color: CleanzaDesignTokens.brandAccent,
              ),
              const SizedBox(height: CleanzaDesignTokens.space16),
              const Text(
                'Ekran yüklenemedi',
                style: TextStyle(
                  fontSize: CleanzaDesignTokens.sectionTitle,
                  fontWeight: FontWeight.w600,
                  color: CleanzaDesignTokens.textPrimary,
                ),
              ),
              const SizedBox(height: CleanzaDesignTokens.space8),
              const Text(
                'Uygulama güvenli modda kaldı. Lütfen sayfayı yenileyin.',
                textAlign: TextAlign.center,
                style: TextStyle(color: CleanzaDesignTokens.textSecondary),
              ),
              if (onRetry != null) ...[
                const SizedBox(height: CleanzaDesignTokens.space24),
                CleanzaPrimaryButton(label: 'Tekrar Dene', onPressed: onRetry),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
