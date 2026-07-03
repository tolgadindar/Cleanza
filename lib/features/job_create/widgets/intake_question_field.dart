import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../discovery/widgets/discovery_option_tile.dart';
import '../models/job_intake_models.dart';

class IntakeQuestionField extends StatelessWidget {
  const IntakeQuestionField({
    super.key,
    required this.question,
    required this.value,
    required this.onChanged,
  });

  final IntakeQuestion question;
  final dynamic value;
  final ValueChanged<dynamic> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            question.label,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 10),
          _buildBody(context),
        ],
      ),
    );
  }

  Widget _buildBody(BuildContext context) {
    switch (question.type) {
      case IntakeQuestionType.singleChoice:
      case IntakeQuestionType.yesNo:
        return Column(
          children: question.options.map((option) {
            final selected = value?.toString() == option.id;
            return DiscoveryOptionTile(
              label: option.label,
              isSelected: selected,
              leadingIcon: selected ? Icons.radio_button_checked : Icons.radio_button_off,
              onTap: () => onChanged(option.id),
            );
          }).toList(),
        );
      case IntakeQuestionType.multiChoice:
        final selected = value is List ? List<String>.from(value) : <String>[];
        return Column(
          children: question.options.map((option) {
            final isSelected = selected.contains(option.id);
            return DiscoveryOptionTile(
              label: option.label,
              isSelected: isSelected,
              leadingIcon: isSelected ? Icons.check_box : Icons.check_box_outline_blank,
              onTap: () {
                final next = List<String>.from(selected);
                if (isSelected) {
                  next.remove(option.id);
                } else {
                  next.add(option.id);
                }
                onChanged(next.isEmpty ? null : next);
              },
            );
          }).toList(),
        );
      case IntakeQuestionType.text:
      case IntakeQuestionType.number:
        return TextFormField(
          key: ValueKey('${question.id}_${value ?? ''}'),
          initialValue: value?.toString(),
          keyboardType:
              question.type == IntakeQuestionType.number ? TextInputType.number : TextInputType.text,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: InputDecoration(
            hintText: question.placeholder,
            filled: true,
            fillColor: AppTheme.surfaceOlive,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
          ),
          onChanged: onChanged,
        );
      case IntakeQuestionType.photo:
        return Text(
          'Fotoğrafları bir sonraki adımda ekleyebilirsiniz.',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        );
    }
  }
}

class IntakeOptionPicker extends StatelessWidget {
  const IntakeOptionPicker({
    super.key,
    required this.label,
    required this.options,
    required this.selectedId,
    required this.onSelected,
  });

  final String label;
  final List<IntakeOption> options;
  final String? selectedId;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    if (options.isEmpty) {
      return Text(
        'Bu kategori için hizmet seçenekleri yüklenemedi.',
        style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9)),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w600,
            fontSize: 15,
          ),
        ),
        const SizedBox(height: 10),
        ...options.map((option) {
          final selected = selectedId == option.id || selectedId == option.label;
          return DiscoveryOptionTile(
            label: option.label,
            isSelected: selected,
            leadingIcon: selected ? Icons.radio_button_checked : Icons.radio_button_off,
            onTap: () => onSelected(option.id),
          );
        }),
      ],
    );
  }
}

class IntakeServiceTypePicker extends StatelessWidget {
  const IntakeServiceTypePicker({
    super.key,
    required this.serviceTypes,
    required this.selected,
    required this.onSelected,
  });

  final List<String> serviceTypes;
  final String? selected;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    if (serviceTypes.isEmpty) {
      return const Text(
        'Bu kategori için hizmet seçenekleri yüklenemedi.',
        style: TextStyle(color: AppTheme.textCream),
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Hizmet türünü seçin',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w600,
            fontSize: 15,
          ),
        ),
        const SizedBox(height: 10),
        ...serviceTypes.map((type) {
          final isSelected = selected == type;
          return DiscoveryOptionTile(
            label: type,
            isSelected: isSelected,
            leadingIcon: isSelected ? Icons.radio_button_checked : Icons.radio_button_off,
            onTap: () => onSelected(type),
          );
        }),
      ],
    );
  }
}
