import 'package:flutter/material.dart';

import '../../core/theme/cleanza_design_tokens.dart';
import 'cleanza_buttons.dart';

class CleanzaLoadingState extends StatelessWidget {
  const CleanzaLoadingState({super.key, this.message = 'Yükleniyor…'});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Semantics(
        label: message,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircularProgressIndicator(
              color: CleanzaDesignTokens.brandAccent,
            ),
            const SizedBox(height: CleanzaDesignTokens.space16),
            Text(
              message,
              style: const TextStyle(
                color: CleanzaDesignTokens.textSecondary,
                fontSize: CleanzaDesignTokens.body,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CleanzaEmptyState extends StatelessWidget {
  const CleanzaEmptyState({
    super.key,
    required this.title,
    this.subtitle,
    this.icon = Icons.inbox_outlined,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? subtitle;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: CleanzaDesignTokens.pagePadding,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: CleanzaDesignTokens.textMuted),
              const SizedBox(height: CleanzaDesignTokens.space16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: CleanzaDesignTokens.sectionTitle,
                  fontWeight: FontWeight.w600,
                  color: CleanzaDesignTokens.textPrimary,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: CleanzaDesignTokens.space8),
                Text(
                  subtitle!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: CleanzaDesignTokens.supporting,
                    color: CleanzaDesignTokens.textSecondary,
                    height: 1.45,
                  ),
                ),
              ],
              if (actionLabel != null && onAction != null) ...[
                const SizedBox(height: CleanzaDesignTokens.space24),
                CleanzaPrimaryButton(label: actionLabel!, onPressed: onAction),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class CleanzaErrorState extends StatelessWidget {
  const CleanzaErrorState({
    super.key,
    this.title = 'İşlem tamamlanamadı',
    this.message = 'Lütfen tekrar deneyin.',
    this.retryLabel = 'Tekrar Dene',
    this.onRetry,
    this.icon = Icons.error_outline,
  });

  final String title;
  final String message;
  final String retryLabel;
  final VoidCallback? onRetry;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: CleanzaDesignTokens.pagePadding,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 48, color: CleanzaDesignTokens.error),
              const SizedBox(height: CleanzaDesignTokens.space16),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: CleanzaDesignTokens.sectionTitle,
                  fontWeight: FontWeight.w600,
                  color: CleanzaDesignTokens.textPrimary,
                ),
              ),
              const SizedBox(height: CleanzaDesignTokens.space8),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: CleanzaDesignTokens.supporting,
                  color: CleanzaDesignTokens.textSecondary,
                  height: 1.45,
                ),
              ),
              if (onRetry != null) ...[
                const SizedBox(height: CleanzaDesignTokens.space24),
                CleanzaPrimaryButton(label: retryLabel, onPressed: onRetry),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class CleanzaPermissionDeniedState extends StatelessWidget {
  const CleanzaPermissionDeniedState({
    super.key,
    this.message = 'Bu işlem için yetkiniz bulunmuyor.',
    this.onBack,
  });

  final String message;
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    return CleanzaErrorState(
      title: 'Erişim kısıtlı',
      message: message,
      icon: Icons.lock_outline,
      retryLabel: 'Geri Dön',
      onRetry: onBack ?? () => Navigator.maybePop(context),
    );
  }
}
