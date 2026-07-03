
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../../../core/constants/service_type_fallbacks.dart';
import '../../../../core/layout/customer_flow_layout.dart';
import '../../../../core/theme/app_theme.dart';
import '../models/discovery_form_model.dart';
import 'discovery_option_tile.dart';

class DynamicQuestionWidget extends StatelessWidget {
  final DiscoveryQuestion question;
  final Function(dynamic) onAnswerChanged;
  final dynamic currentValue;
  final List<QuestionOption>? optionsOverride;
  final String? categoryName;

  const DynamicQuestionWidget({
    super.key,
    required this.question,
    required this.onAnswerChanged,
    this.currentValue,
    this.optionsOverride,
    this.categoryName,
  });

  List<QuestionOption> get _options {
    return ServiceTypeFallbacks.resolveOptions(
      categoryName ?? '',
      optionsOverride ?? question.options,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          question.label,
          style: TextStyle(
            fontSize: CustomerFlowLayout.titleFontSize(context),
            fontWeight: FontWeight.w600,
            color: AppTheme.textCream,
          ),
        ),
        SizedBox(height: CustomerFlowLayout.isWide(context) ? 12 : 10),
        _buildQuestionBody(context),
      ],
    );
  }

  Widget _buildQuestionBody(BuildContext context) {
    switch (question.type) {
      case QuestionType.singleChoice:
        return _buildSingleChoice();
      case QuestionType.multipleChoice:
        return _buildMultipleChoice();
      case QuestionType.text:
        return _buildTextField(context);
      case QuestionType.photo:
        return _buildPhotoUploader(context);
      default:
        return Text(
          "Desteklenmeyen soru tipi: ${question.type}",
          style: const TextStyle(color: AppTheme.textCream),
        );
    }
  }

  Widget _buildSingleChoice() {
    final options = _options;
    return Column(
      children: options.map((option) {
        final isSelected = currentValue == option.id;
        return DiscoveryOptionTile(
          label: option.label,
          isSelected: isSelected,
          systemWarning: isSelected ? option.systemWarning : null,
          leadingIcon: isSelected ? Icons.radio_button_checked : Icons.radio_button_off,
          onTap: () => onAnswerChanged(option.id),
        );
      }).toList(),
    );
  }

  Widget _buildTextField(BuildContext context) {
    return TextFormField(
      initialValue: currentValue as String?,
      onChanged: onAnswerChanged,
      maxLines: 3,
      style: TextStyle(
        color: AppTheme.textCream,
        fontSize: CustomerFlowLayout.bodyFontSize(context),
      ),
      decoration: InputDecoration(
        hintText: question.placeholder ?? "Cevabınızı buraya yazın...",
        hintStyle: TextStyle(
          color: AppTheme.textCream.withValues(alpha: 0.5),
          fontSize: CustomerFlowLayout.subtitleFontSize(context),
        ),
        filled: true,
        fillColor: AppTheme.surfaceOlive,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.5)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.5)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppTheme.accentMustard),
        ),
        contentPadding: const EdgeInsets.all(14),
      ),
    );
  }

  Widget _buildPhotoUploader(BuildContext context) {
    List<String> images = [];
    if (currentValue is List) {
      images = List<String>.from(currentValue);
    } else if (currentValue is String && currentValue.isNotEmpty) {
      images = [currentValue];
    }

    final thumbSize = CustomerFlowLayout.isWide(context) ? 96.0 : 88.0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (images.isNotEmpty)
          Container(
            height: thumbSize,
            margin: const EdgeInsets.only(bottom: 12),
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: images.length,
              separatorBuilder: (ctx, index) => const SizedBox(width: 10),
              itemBuilder: (ctx, index) {
                final path = images[index];
                return Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(10),
                      child: Image.file(
                        File(path),
                        width: thumbSize,
                        height: thumbSize,
                        fit: BoxFit.cover,
                      ),
                    ),
                    Positioned(
                      top: 4,
                      right: 4,
                      child: GestureDetector(
                        onTap: () {
                          final newImages = List<String>.from(images)..removeAt(index);
                          onAnswerChanged(newImages.isEmpty ? null : newImages);
                        },
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(
                            color: AppTheme.surfaceOlive,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(Icons.close, size: 14, color: Colors.white),
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        GestureDetector(
          onTap: () async {
            await _showImageSourceModal(context, (path) {
              final newImages = List<String>.from(images)..add(path);
              onAnswerChanged(newImages);
            });
          },
          child: Container(
            height: 52,
            width: double.infinity,
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.5)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  Icons.add_a_photo,
                  color: AppTheme.textCream.withValues(alpha: 0.8),
                  size: CustomerFlowLayout.optionIconSize(context),
                ),
                const SizedBox(width: 8),
                Text(
                  "Fotoğraf Ekle",
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: CustomerFlowLayout.subtitleFontSize(context),
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ),
        if (images.length < 2)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              "* Doğru keşif için en az 2 fotoğraf eklemeniz önerilir.",
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: CustomerFlowLayout.subtitleFontSize(context),
              ),
            ),
          ),
      ],
    );
  }

  Future<void> _showImageSourceModal(
    BuildContext context,
    Function(String) onSelected,
  ) async {
    final picker = ImagePicker();
    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => Container(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              "Fotoğraf Kaynağı",
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                _buildSourceOption(
                  icon: Icons.camera_alt,
                  label: "Kamera",
                  onTap: () async {
                    Navigator.pop(context);
                    final XFile? photo = await picker.pickImage(source: ImageSource.camera);
                    if (photo != null) onSelected(photo.path);
                  },
                ),
                _buildSourceOption(
                  icon: Icons.photo_library,
                  label: "Galeri",
                  onTap: () async {
                    Navigator.pop(context);
                    final XFile? image = await picker.pickImage(source: ImageSource.gallery);
                    if (image != null) onSelected(image.path);
                  },
                ),
              ],
            ),
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }

  Widget _buildMultipleChoice() {
    List<String> selectedIds = [];
    if (currentValue is List) {
      selectedIds = List<String>.from(currentValue);
    } else if (currentValue is String && currentValue.isNotEmpty) {
      selectedIds = [currentValue];
    }

    final options = _options;
    return Column(
      children: options.map((option) {
        final isSelected = selectedIds.contains(option.id);
        return DiscoveryOptionTile(
          label: option.label,
          isSelected: isSelected,
          systemWarning: isSelected ? option.systemWarning : null,
          leadingIcon: isSelected ? Icons.check_box : Icons.check_box_outline_blank,
          onTap: () {
            final newSelectedIds = List<String>.from(selectedIds);
            if (isSelected) {
              newSelectedIds.remove(option.id);
            } else {
              newSelectedIds.add(option.id);
            }
            onAnswerChanged(newSelectedIds.isEmpty ? null : newSelectedIds);
          },
        );
      }).toList(),
    );
  }

  Widget _buildSourceOption({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: const BoxDecoration(
              color: AppTheme.backgroundOlive,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 28, color: AppTheme.textCream),
          ),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(fontWeight: FontWeight.w500, color: AppTheme.textCream),
          ),
        ],
      ),
    );
  }
}
