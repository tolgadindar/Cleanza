import 'package:flutter/material.dart';

import '../../core/theme/cleanza_design_tokens.dart';

class CleanzaPageScaffold extends StatelessWidget {
  const CleanzaPageScaffold({
    super.key,
    required this.title,
    required this.body,
    this.actions,
    this.floatingActionButton,
    this.bottomNavigationBar,
    this.leading,
    this.onBack,
    this.backgroundColor,
    this.maxWidth = CleanzaDesignTokens.maxContentWidth,
  });

  final String title;
  final Widget body;
  final List<Widget>? actions;
  final Widget? floatingActionButton;
  final Widget? bottomNavigationBar;
  final Widget? leading;
  final VoidCallback? onBack;
  final Color? backgroundColor;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: backgroundColor ?? CleanzaDesignTokens.background,
      appBar: AppBar(
        backgroundColor: CleanzaDesignTokens.background,
        foregroundColor: CleanzaDesignTokens.textPrimary,
        elevation: 0,
        leading:
            leading ??
            (onBack != null || Navigator.canPop(context)
                ? IconButton(
                    icon: const Icon(Icons.arrow_back),
                    onPressed: onBack ?? () => Navigator.maybePop(context),
                    tooltip: 'Geri',
                  )
                : null),
        title: Text(
          title,
          style: const TextStyle(
            fontSize: CleanzaDesignTokens.sectionTitle,
            fontWeight: FontWeight.w600,
          ),
        ),
        actions: actions,
      ),
      floatingActionButton: floatingActionButton,
      bottomNavigationBar: bottomNavigationBar,
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: maxWidth),
            child: body,
          ),
        ),
      ),
    );
  }
}

class CleanzaResponsiveLayout extends StatelessWidget {
  const CleanzaResponsiveLayout({
    super.key,
    required this.mobile,
    this.tablet,
    this.desktop,
  });

  final Widget mobile;
  final Widget? tablet;
  final Widget? desktop;

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    if (width >= CleanzaDesignTokens.desktopBreakpoint && desktop != null) {
      return desktop!;
    }
    if (width >= CleanzaDesignTokens.tabletBreakpoint && tablet != null) {
      return tablet!;
    }
    return mobile;
  }
}

class CleanzaTextField extends StatelessWidget {
  const CleanzaTextField({
    super.key,
    this.controller,
    this.label,
    this.hint,
    this.errorText,
    this.obscureText = false,
    this.keyboardType,
    this.maxLines = 1,
    this.onChanged,
    this.prefixIcon,
    this.suffixIcon,
    this.enabled = true,
    this.semanticLabel,
  });

  final TextEditingController? controller;
  final String? label;
  final String? hint;
  final String? errorText;
  final bool obscureText;
  final TextInputType? keyboardType;
  final int maxLines;
  final ValueChanged<String>? onChanged;
  final Widget? prefixIcon;
  final Widget? suffixIcon;
  final bool enabled;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: semanticLabel ?? label ?? hint,
      textField: true,
      child: TextField(
        controller: controller,
        obscureText: obscureText,
        keyboardType: keyboardType,
        maxLines: maxLines,
        onChanged: onChanged,
        enabled: enabled,
        style: const TextStyle(
          fontSize: CleanzaDesignTokens.body,
          color: CleanzaDesignTokens.textPrimary,
        ),
        decoration: InputDecoration(
          labelText: label,
          hintText: hint,
          errorText: errorText,
          prefixIcon: prefixIcon,
          suffixIcon: suffixIcon,
        ),
      ),
    );
  }
}
