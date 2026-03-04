
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:image_picker/image_picker.dart';
import '../../../../core/theme/app_theme.dart';
import '../models/discovery_form_model.dart';

class DynamicQuestionWidget extends StatelessWidget {
  final DiscoveryQuestion question;
  final Function(dynamic) onAnswerChanged;
  final dynamic currentValue;

  const DynamicQuestionWidget({
    Key? key,
    required this.question,
    required this.onAnswerChanged,
    this.currentValue,
  }) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          question.label,
          style: TextStyle(
            fontSize: 16.sp,
            fontWeight: FontWeight.w600,
            color: AppTheme.textCream, // Updated color
          ),
        ),
        SizedBox(height: 12.h),
        _buildQuestionBody(context),
        SizedBox(height: 24.h),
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
        return _buildTextField();
      case QuestionType.photo:
        return _buildPhotoUploader(context);
      default:
        return Text("Desteklenmeyen soru tipi: ${question.type}", style: TextStyle(color: AppTheme.textCream));
    }
  }

  Widget _buildSingleChoice() {
    return ListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: question.options?.length ?? 0,
      itemBuilder: (context, index) {
        final option = question.options![index];
        final isSelected = currentValue == option.id;

        return GestureDetector(
          onTap: () => onAnswerChanged(option.id),
          child: Container(
            margin: EdgeInsets.only(bottom: 10.h),
            padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 14.h),
            decoration: BoxDecoration(
              color: isSelected ? AppTheme.accentMustard.withOpacity(0.15) : AppTheme.surfaceOlive, // Updated bg
              border: Border.all(
                color: isSelected ? AppTheme.accentMustard : AppTheme.secondaryGrey.withOpacity(0.5), // Updated border
                width: isSelected ? 1.5 : 1,
              ),
              borderRadius: BorderRadius.circular(12.r),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      isSelected ? Icons.radio_button_checked : Icons.radio_button_off,
                      color: isSelected ? AppTheme.accentMustard : AppTheme.textCream.withOpacity(0.5), // Updated icon
                      size: 20.sp,
                    ),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: Text(
                        option.label,
                        style: TextStyle(
                          fontSize: 15.sp,
                          color: isSelected ? AppTheme.accentMustard : AppTheme.textCream, // Updated text
                          fontWeight: isSelected ? FontWeight.w600 : FontWeight.w400,
                        ),
                      ),
                    ),
                  ],
                ),
                if (isSelected && option.systemWarning != null)
                  Padding(
                    padding: EdgeInsets.only(top: 8.h, left: 32.w),
                    child: Container(
                      padding: EdgeInsets.all(8.w),
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard.withOpacity(0.1), // Updated warning bg
                        borderRadius: BorderRadius.circular(8.r),
                        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.3)),
                      ),
                      child: Row(
                        children: [
                          Icon(Icons.info_outline, color: AppTheme.accentMustard, size: 16.sp),
                          SizedBox(width: 8.w),
                          Expanded(
                            child: Text(
                              option.systemWarning!,
                              style: TextStyle(
                                fontSize: 12.sp,
                                color: AppTheme.textCream.withOpacity(0.9), // Updated warning text
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildTextField() {
    return TextFormField(
      initialValue: currentValue as String?,
      onChanged: onAnswerChanged,
      maxLines: 3,
      style: TextStyle(color: AppTheme.textCream), // Input text color
      decoration: InputDecoration(
        hintText: question.placeholder ?? "Cevabınızı buraya yazın...",
        hintStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.5)), // Hint color
        filled: true,
        fillColor: AppTheme.surfaceOlive, // Input bg
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12.r),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.5)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12.r),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.5)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12.r),
          borderSide: const BorderSide(color: AppTheme.accentMustard), // Focused border
        ),
        contentPadding: EdgeInsets.all(16.w),
      ),
    );
  }

  // ÇOKLU Fotoğraf Yükleyici
  Widget _buildPhotoUploader(BuildContext context) {
    // currentValue artık List<String> olmalı.
    // Eğer string gelirse (eski datadan), listeye çevir.
    List<String> images = [];
    if (currentValue is List) {
      images = List<String>.from(currentValue);
    } else if (currentValue is String && currentValue.isNotEmpty) {
      images = [currentValue];
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (images.isNotEmpty)
          Container(
            height: 120.h,
            margin: EdgeInsets.only(bottom: 12.h),
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: images.length,
              separatorBuilder: (ctx, index) => SizedBox(width: 12.w),
              itemBuilder: (ctx, index) {
                final path = images[index];
                return Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12.r),
                      child: Image.file(
                        File(path),
                        width: 120.h,
                        height: 120.h,
                        fit: BoxFit.cover,
                      ),
                    ),
                    Positioned(
                      top: 4,
                      right: 4,
                      child: GestureDetector(
                        onTap: () {
                          List<String> newImages = List.from(images);
                          newImages.removeAt(index);
                          onAnswerChanged(newImages.isEmpty ? null : newImages);
                        },
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(
                              color: AppTheme.surfaceOlive, shape: BoxShape.circle), // Delete btn bg
                          child: const Icon(Icons.close,
                              size: 16, color: Colors.white), // Delete btn icon
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        
        // Ekleme Butonu
        GestureDetector(
          onTap: () async {
            await _showImageSourceModal(context, (path) {
              List<String> newImages = List.from(images);
              newImages.add(path);
              onAnswerChanged(newImages);
            });
          },
          child: Container(
            height: 60.h,
            width: double.infinity,
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive, // Button bg
              borderRadius: BorderRadius.circular(12.r),
              border: Border.all(
                  color: AppTheme.secondaryGrey.withOpacity(0.5),
                  style: BorderStyle.solid), 
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.add_a_photo, color: AppTheme.textCream.withOpacity(0.8), size: 24.sp), // Icon color
                SizedBox(width: 8.w),
                Text(
                  "Fotoğraf Ekle",
                  style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.8), // Text color
                      fontSize: 14.sp,
                      fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
        if (images.length < 2)
          Padding(
            padding: EdgeInsets.only(top: 8.h),
            child: Text(
              "* Doğru keşif için en az 2 fotoğraf eklemeniz önerilir.",
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 12.sp), // Warning text
            ),
          ),
      ],
    );
  }

  Future<void> _showImageSourceModal(BuildContext context, Function(String) onSelected) async {
    final picker = ImagePicker();
    showModalBottomSheet(
      context: context,
      backgroundColor: AppTheme.surfaceOlive, // Modal bg
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => Container(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text("Fotoğraf Kaynağı",
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.textCream)), // Modal title
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
              children: [
                _buildSourceOption(
                    icon: Icons.camera_alt,
                    label: "Kamera",
                    onTap: () async {
                      Navigator.pop(context);
                      final XFile? photo =
                          await picker.pickImage(source: ImageSource.camera);
                      if (photo != null) {
                        onSelected(photo.path);
                      }
                    }),
                _buildSourceOption(
                    icon: Icons.photo_library,
                    label: "Galeri",
                    onTap: () async {
                      Navigator.pop(context);
                      final XFile? image =
                          await picker.pickImage(source: ImageSource.gallery);
                      if (image != null) {
                        onSelected(image.path);
                      }
                    }),
              ],
            ),
            const SizedBox(height: 20),
          ],
        ),
      ),
    );
  }

  Widget _buildMultipleChoice() {
    // currentValue bir List<String> olmalı (seçilen option ID'leri)
    List<String> selectedIds = [];
    if (currentValue is List) {
      selectedIds = List<String>.from(currentValue);
    } else if (currentValue is String && currentValue.isNotEmpty) {
      // Eski datadan gelen string değeri listeye çevir
      selectedIds = [currentValue];
    }

    return ListView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: question.options?.length ?? 0,
      itemBuilder: (context, index) {
        final option = question.options![index];
        final isSelected = selectedIds.contains(option.id);

        return GestureDetector(
          onTap: () {
            List<String> newSelectedIds = List.from(selectedIds);
            if (isSelected) {
              // Seçiliyse kaldır
              newSelectedIds.remove(option.id);
            } else {
              // Seçili değilse ekle
              newSelectedIds.add(option.id);
            }
            // Boş liste ise null gönder, değilse listeyi gönder
            onAnswerChanged(newSelectedIds.isEmpty ? null : newSelectedIds);
          },
          child: Container(
            margin: EdgeInsets.only(bottom: 10.h),
            padding: EdgeInsets.symmetric(horizontal: 16.w, vertical: 14.h),
            decoration: BoxDecoration(
              color: isSelected ? AppTheme.accentMustard.withOpacity(0.15) : AppTheme.surfaceOlive,
              border: Border.all(
                color: isSelected ? AppTheme.accentMustard : AppTheme.secondaryGrey.withOpacity(0.5),
                width: isSelected ? 1.5 : 1,
              ),
              borderRadius: BorderRadius.circular(12.r),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      isSelected ? Icons.check_box : Icons.check_box_outline_blank,
                      color: isSelected ? AppTheme.accentMustard : AppTheme.textCream.withOpacity(0.5),
                      size: 20.sp,
                    ),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: Text(
                        option.label,
                        style: TextStyle(
                          fontSize: 15.sp,
                          color: isSelected ? AppTheme.accentMustard : AppTheme.textCream,
                          fontWeight: isSelected ? FontWeight.w600 : FontWeight.w400,
                        ),
                      ),
                    ),
                  ],
                ),
                if (isSelected && option.systemWarning != null)
                  Padding(
                    padding: EdgeInsets.only(top: 8.h, left: 32.w),
                    child: Container(
                      padding: EdgeInsets.all(8.w),
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard.withOpacity(0.1),
                        borderRadius: BorderRadius.circular(8.r),
                        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.3)),
                      ),
                      child: Row(
                        children: [
                          Icon(Icons.info_outline, color: AppTheme.accentMustard, size: 16.sp),
                          SizedBox(width: 8.w),
                          Expanded(
                            child: Text(
                              option.systemWarning!,
                              style: TextStyle(
                                fontSize: 12.sp,
                                color: AppTheme.textCream.withOpacity(0.9),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildSourceOption(
      {required IconData icon,
      required String label,
      required VoidCallback onTap}) {
    return GestureDetector(
      onTap: onTap,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.backgroundOlive, // Icon bg
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 32, color: AppTheme.textCream), // Icon color
          ),
          const SizedBox(height: 8),
          Text(label, style: const TextStyle(fontWeight: FontWeight.w500, color: AppTheme.textCream)), // Label color
        ],
      ),
    );
  }
}
