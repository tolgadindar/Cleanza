import 'package:flutter/material.dart';

import '../../core/discovery/discovery_answer_utils.dart';
import '../../core/discovery/discovery_field.dart';
import '../../core/theme/app_theme.dart';
import 'discovery_yes_no_field.dart';

/// Tek bir keşif alanı.
/// Metin controller/focus parent State'te tutulmalı (odak kaybını önlemek için).
class DiscoveryFieldEditor extends StatelessWidget {
  const DiscoveryFieldEditor({
    super.key,
    required this.field,
    required this.value,
    required this.onChanged,
    this.errorText,
    this.textController,
    this.focusNode,
    this.fieldKey,
  });

  final DiscoveryField field;
  final dynamic value;
  final ValueChanged<dynamic> onChanged;
  final String? errorText;
  final TextEditingController? textController;
  final FocusNode? focusNode;
  final GlobalKey? fieldKey;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: fieldKey,
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 4,
            children: [
              Text(
                field.label,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                ),
              ),
              _badge(
                field.requiredLabel,
                field.required
                    ? AppTheme.accentMustard
                    : AppTheme.secondaryGrey,
              ),
            ],
          ),
          if (field.helpText != null) ...[
            const SizedBox(height: 4),
            Text(
              field.helpText!,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 12,
              ),
            ),
          ],
          const SizedBox(height: 10),
          _buildInput(),
          if (errorText != null && errorText!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              errorText!,
              style: const TextStyle(color: Colors.orangeAccent, fontSize: 12),
            ),
          ],
        ],
      ),
    );
  }

  Widget _badge(String text, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: color,
          fontSize: 11,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  Widget _buildInput() {
    final hasError = errorText != null && errorText!.isNotEmpty;
    final decoration = InputDecoration(
      filled: true,
      fillColor: AppTheme.surfaceOlive,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(
          color: hasError
              ? Colors.orangeAccent.withValues(alpha: 0.7)
              : AppTheme.secondaryGrey.withValues(alpha: 0.4),
        ),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide(
          color: hasError ? Colors.orangeAccent : AppTheme.accentMustard,
        ),
      ),
    );

    switch (field.type) {
      case DiscoveryFieldType.boolean:
        return DiscoveryYesNoField(
          fieldId: field.id,
          value: DiscoveryAnswerUtils.parseBool(value),
          onChanged: onChanged,
        );
      case DiscoveryFieldType.singleSelect:
        final current = value?.toString();
        final selected =
            (current != null &&
                current.isNotEmpty &&
                field.options.contains(current))
            ? current
            : null;
        return DropdownButtonFormField<String>(
          key: ValueKey('select_${field.id}'),
          initialValue: selected,
          dropdownColor: AppTheme.surfaceOlive,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: decoration.copyWith(labelText: 'Seçin'),
          items: field.options
              .map((o) => DropdownMenuItem(value: o, child: Text(o)))
              .toList(),
          onChanged: (v) {
            if (v != null) onChanged(v);
          },
        );
      case DiscoveryFieldType.multiSelect:
        final selected = value is List
            ? value.map((e) => e.toString()).toSet()
            : <String>{};
        return Wrap(
          spacing: 6,
          runSpacing: 6,
          children: field.options.map((opt) {
            final checked = selected.contains(opt);
            return FilterChip(
              label: Text(opt),
              selected: checked,
              onSelected: (v) {
                final next = Set<String>.from(selected);
                if (v) {
                  next.add(opt);
                } else {
                  next.remove(opt);
                }
                onChanged(next.toList());
              },
              selectedColor: AppTheme.accentMustard.withValues(alpha: 0.35),
              labelStyle: const TextStyle(
                color: AppTheme.textCream,
                fontSize: 12,
              ),
            );
          }).toList(),
        );
      case DiscoveryFieldType.number:
      case DiscoveryFieldType.textarea:
      case DiscoveryFieldType.text:
        assert(
          textController != null,
          'Text controller required for field ${field.id}',
        );
        return TextField(
          controller: textController,
          focusNode: focusNode,
          keyboardType: field.type == DiscoveryFieldType.number
              ? const TextInputType.numberWithOptions(decimal: true)
              : TextInputType.text,
          maxLines: field.type == DiscoveryFieldType.textarea ? 3 : 1,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: decoration,
          onChanged: (v) {
            if (field.type == DiscoveryFieldType.number) {
              final n = DiscoveryAnswerUtils.parseNumber(v);
              onChanged(n ?? v);
            } else {
              onChanged(v);
            }
          },
        );
    }
  }
}
