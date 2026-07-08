import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Preview captured photo/video before upload — Paylaş / İptal only.
class CapturedMediaPreviewSheet extends StatelessWidget {
  const CapturedMediaPreviewSheet({
    super.key,
    required this.bytes,
    required this.isVideo,
    this.fileName,
  });

  final Uint8List bytes;
  final bool isVideo;
  final String? fileName;

  static Future<bool?> show(
    BuildContext context, {
    required Uint8List bytes,
    required bool isVideo,
    String? fileName,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) => CapturedMediaPreviewSheet(
        bytes: bytes,
        isVideo: isVideo,
        fileName: fileName,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final height = MediaQuery.sizeOf(context).height * 0.72;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppTheme.secondaryGrey.withValues(alpha: 0.5),
                borderRadius: BorderRadius.circular(99),
              ),
            ),
            const SizedBox(height: 14),
            const Text(
              'Önizleme',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w800,
                fontSize: 16,
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: height.clamp(220, 480),
              width: double.infinity,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: ColoredBox(
                  color: AppTheme.primaryOlive,
                  child: isVideo
                      ? const Center(
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.videocam, color: AppTheme.accentMustard, size: 48),
                              SizedBox(height: 8),
                              Text(
                                'Video kaydı hazır',
                                style: TextStyle(color: AppTheme.textCream),
                              ),
                            ],
                          ),
                        )
                      : Image.memory(bytes, fit: BoxFit.contain),
                ),
              ),
            ),
            if (fileName != null && fileName!.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                fileName!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 12,
                ),
              ),
            ],
            const SizedBox(height: 18),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.textCream,
                      side: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.5)),
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: const Text('İptal'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () => Navigator.of(context).pop(true),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: const Text(
                      'Paylaş',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
