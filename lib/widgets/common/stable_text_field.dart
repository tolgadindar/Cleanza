import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/app_theme.dart';

/// Shared text field that keeps controller/focus alive across parent rebuilds.
class StableTextField extends StatefulWidget {
  const StableTextField({
    super.key,
    required this.fieldKey,
    this.initialValue,
    this.placeholder,
    this.isNumber = false,
    this.maxLines = 1,
    this.onChanged,
    this.style,
    this.decoration,
  });

  final String fieldKey;
  final String? initialValue;
  final String? placeholder;
  final bool isNumber;
  final int maxLines;
  final ValueChanged<String>? onChanged;
  final TextStyle? style;
  final InputDecoration? decoration;

  @override
  State<StableTextField> createState() => _StableTextFieldState();
}

class _StableTextFieldState extends State<StableTextField> {
  late final TextEditingController _controller;
  late final FocusNode _focusNode;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialValue ?? '');
    _focusNode = FocusNode();
  }

  @override
  void didUpdateWidget(StableTextField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.fieldKey != widget.fieldKey) {
      _controller.text = widget.initialValue ?? '';
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final decoration =
        widget.decoration ??
        InputDecoration(
          hintText: widget.placeholder,
          filled: true,
          fillColor: AppTheme.surfaceOlive,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
        );

    return TextField(
      key: ValueKey('stable_text_${widget.fieldKey}'),
      controller: _controller,
      focusNode: _focusNode,
      keyboardType: widget.isNumber
          ? TextInputType.number
          : (widget.maxLines > 1
                ? TextInputType.multiline
                : TextInputType.text),
      maxLines: widget.maxLines,
      inputFormatters: widget.isNumber
          ? [FilteringTextInputFormatter.digitsOnly]
          : null,
      style: widget.style ?? const TextStyle(color: AppTheme.textCream),
      decoration: decoration,
      onChanged: widget.onChanged,
    );
  }
}
