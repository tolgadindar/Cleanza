import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/theme/app_theme.dart';

/// Lets the user explicitly choose "capture live" vs "upload from device"
/// for a photo or video, then returns the picked file (or null if
/// cancelled). Web-safe — works with [XFile] only, never `dart:io.File`
/// (which is unusable on Flutter Web).
///
/// `ImageSource.camera` maps to the browser's native camera capture on
/// mobile web (via the file input's `capture` attribute) and to the real
/// camera on native platforms — it is not tied to desktop-only APIs, so it
/// works for real phone users. `ImageSource.gallery` opens the normal
/// file/photo picker on every platform.
Future<XFile?> pickMediaFromSourceChoice(
  BuildContext context, {
  required ImagePicker picker,
  bool isVideo = false,
  int imageQuality = 85,
  double? maxWidth,
}) async {
  final source = await showModalBottomSheet<ImageSource>(
    context: context,
    backgroundColor: AppTheme.backgroundOlive,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
    ),
    builder: (ctx) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 8),
          ListTile(
            leading: const Icon(
              Icons.camera_alt_outlined,
              color: AppTheme.accentMustard,
            ),
            title: Text(
              isVideo ? 'Kamerayla video çek' : 'Kamerayla fotoğraf çek',
              style: const TextStyle(color: AppTheme.textCream),
            ),
            onTap: () => Navigator.pop(ctx, ImageSource.camera),
          ),
          ListTile(
            leading: const Icon(
              Icons.photo_library_outlined,
              color: AppTheme.accentMustard,
            ),
            title: Text(
              isVideo ? 'Cihazdan video yükle' : 'Cihazdan fotoğraf yükle',
              style: const TextStyle(color: AppTheme.textCream),
            ),
            onTap: () => Navigator.pop(ctx, ImageSource.gallery),
          ),
          const SizedBox(height: 8),
        ],
      ),
    ),
  );
  if (source == null) return null;
  if (isVideo) {
    return picker.pickVideo(source: source);
  }
  return picker.pickImage(
    source: source,
    imageQuality: imageQuality,
    maxWidth: maxWidth,
  );
}
