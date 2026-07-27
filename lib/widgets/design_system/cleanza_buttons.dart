import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/theme/cleanza_design_tokens.dart';

class CleanzaPrimaryButton extends StatelessWidget {
  const CleanzaPrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.loading = false,
    this.fullWidth = true,
    this.semanticLabel,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final bool fullWidth;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final child = loading
        ? const SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(
              strokeWidth: 2.2,
              color: Colors.white,
            ),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 20),
                const SizedBox(width: CleanzaDesignTokens.space8),
              ],
              Flexible(
                child: Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: CleanzaDesignTokens.button,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          );

    final button = FilledButton(
      onPressed: loading ? null : onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: CleanzaDesignTokens.brandAccent,
        foregroundColor: CleanzaColors.background,
        disabledBackgroundColor: CleanzaDesignTokens.brandAccent.withValues(
          alpha: 0.45,
        ),
        disabledForegroundColor: CleanzaColors.textPrimary.withValues(
          alpha: 0.85,
        ),
        minimumSize: const Size.fromHeight(CleanzaDesignTokens.minTouchTarget),
        padding: const EdgeInsets.symmetric(
          horizontal: CleanzaDesignTokens.space24,
          vertical: CleanzaDesignTokens.space12,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(CleanzaDesignTokens.buttonRadius),
        ),
      ),
      child: child,
    );

    final wrapped = Semantics(
      button: true,
      label: semanticLabel ?? label,
      child: button,
    );
    if (!fullWidth) return wrapped;
    return SizedBox(width: double.infinity, child: wrapped);
  }
}

class CleanzaSecondaryButton extends StatelessWidget {
  const CleanzaSecondaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.fullWidth = false,
    this.semanticLabel,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool fullWidth;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final button = OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: CleanzaDesignTokens.brandAccent,
        side: BorderSide(color: CleanzaDesignTokens.brandAccent, width: 1.2),
        minimumSize: const Size.fromHeight(CleanzaDesignTokens.minTouchTarget),
        padding: const EdgeInsets.symmetric(
          horizontal: CleanzaDesignTokens.space24,
          vertical: CleanzaDesignTokens.space12,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(CleanzaDesignTokens.buttonRadius),
        ),
        textStyle: const TextStyle(
          fontSize: CleanzaDesignTokens.button,
          fontWeight: FontWeight.w600,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 20),
            const SizedBox(width: CleanzaDesignTokens.space8),
          ],
          Flexible(child: Text(label, textAlign: TextAlign.center)),
        ],
      ),
    );

    final wrapped = Semantics(
      button: true,
      label: semanticLabel ?? label,
      child: button,
    );
    if (!fullWidth) return wrapped;
    return SizedBox(width: double.infinity, child: wrapped);
  }
}

class CleanzaDestructiveButton extends StatelessWidget {
  const CleanzaDestructiveButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.fullWidth = true,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool fullWidth;

  @override
  Widget build(BuildContext context) {
    final button = FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: CleanzaDesignTokens.error,
        foregroundColor: Colors.white,
        minimumSize: const Size.fromHeight(CleanzaDesignTokens.minTouchTarget),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(CleanzaDesignTokens.buttonRadius),
        ),
      ),
      child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
    );
    if (!fullWidth) return button;
    return SizedBox(width: double.infinity, child: button);
  }
}
