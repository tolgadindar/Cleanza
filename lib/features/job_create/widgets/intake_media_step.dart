import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

import '../../../core/theme/app_theme.dart';
import '../models/job_media_models.dart';

class IntakeMediaStep extends StatefulWidget {
  const IntakeMediaStep({
    super.key,
    required this.media,
    required this.onChanged,
    this.uploadProgress,
  });

  final List<PendingJobMedia> media;
  final ValueChanged<List<PendingJobMedia>> onChanged;
  final double? uploadProgress;

  @override
  State<IntakeMediaStep> createState() => _IntakeMediaStepState();
}

class _IntakeMediaStepState extends State<IntakeMediaStep> {
  final ImagePicker _picker = ImagePicker();
  final Uuid _uuid = const Uuid();
  bool _isPicking = false;

  Future<PendingJobMedia> _fromXFile(XFile file, {required bool isVideo}) async {
    final bytes = await file.readAsBytes();
    final name = file.name.trim().isNotEmpty
        ? file.name
        : (isVideo ? 'video_${_uuid.v4()}.mp4' : 'photo_${_uuid.v4()}.jpg');
    // Do not trust browser mimeType — often application/octet-stream on web.
    return PendingJobMedia(
      id: _uuid.v4(),
      name: name,
      isVideo: isVideo,
      bytes: bytes,
      xFile: file,
    );
  }

  Future<void> _addPhotosFromGallery() async {
    if (_isPicking) return;
    setState(() => _isPicking = true);
    try {
      final files = await _picker.pickMultiImage(imageQuality: 85);
      if (files.isEmpty) return;
      final next = List<PendingJobMedia>.from(widget.media);
      for (final file in files) {
        next.add(await _fromXFile(file, isVideo: false));
      }
      widget.onChanged(next);
    } catch (e) {
      debugPrint('[IntakeMediaStep] photo pick failed: $e');
    } finally {
      if (mounted) setState(() => _isPicking = false);
    }
  }

  Future<void> _addVideo() async {
    if (_isPicking) return;
    setState(() => _isPicking = true);
    try {
      final file = await _picker.pickVideo(source: ImageSource.gallery);
      if (file == null) return;
      final next = List<PendingJobMedia>.from(widget.media)
        ..add(await _fromXFile(file, isVideo: true));
      widget.onChanged(next);
    } catch (e) {
      debugPrint('[IntakeMediaStep] video pick failed: $e');
    } finally {
      if (mounted) setState(() => _isPicking = false);
    }
  }

  Future<void> _capturePhoto() async {
    if (_isPicking || kIsWeb) {
      await _addPhotosFromGallery();
      return;
    }
    setState(() => _isPicking = true);
    try {
      final file = await _picker.pickImage(source: ImageSource.camera, imageQuality: 85);
      if (file == null) return;
      final next = List<PendingJobMedia>.from(widget.media)
        ..add(await _fromXFile(file, isVideo: false));
      widget.onChanged(next);
    } catch (e) {
      debugPrint('[IntakeMediaStep] camera pick failed: $e');
    } finally {
      if (mounted) setState(() => _isPicking = false);
    }
  }

  void _remove(String id) {
    widget.onChanged(widget.media.where((item) => item.id != id).toList());
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _UploadButton(
              icon: Icons.photo_outlined,
              label: 'Fotoğraf Yükle',
              onTap: _isPicking ? null : _addPhotosFromGallery,
            ),
            _UploadButton(
              icon: Icons.videocam_outlined,
              label: 'Video Yükle',
              onTap: _isPicking ? null : _addVideo,
            ),
            _UploadButton(
              icon: Icons.camera_alt_outlined,
              label: kIsWeb ? 'Dosya Seç' : 'Kameradan Çek',
              onTap: _isPicking ? null : _capturePhoto,
            ),
          ],
        ),
        if (widget.uploadProgress != null) ...[
          const SizedBox(height: 12),
          LinearProgressIndicator(
            value: widget.uploadProgress,
            backgroundColor: AppTheme.surfaceOlive,
            color: AppTheme.accentMustard,
            minHeight: 4,
          ),
          const SizedBox(height: 4),
          Text(
            'Yükleniyor... ${(widget.uploadProgress! * 100).round()}%',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75), fontSize: 12),
          ),
        ],
        const SizedBox(height: 16),
        if (widget.media.isEmpty)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
            ),
            child: Text(
              'Henüz medya eklenmedi. En az 1 fotoğraf veya video zorunludur.',
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.8), height: 1.4),
            ),
          )
        else
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: widget.media.map(_buildMediaPreviewTile).toList(),
          ),
      ],
    );
  }

  Widget _buildMediaPreviewTile(PendingJobMedia item) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          width: 92,
          height: 92,
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(9),
            child: item.isVideo
                ? const Center(
                    child: Icon(Icons.play_circle_outline, color: AppTheme.accentMustard, size: 36),
                  )
                : item.bytes != null
                    ? Image.memory(item.bytes!, fit: BoxFit.cover)
                    : FutureBuilder<Uint8List>(
                        future: item.readBytes(),
                        builder: (context, snapshot) {
                          if (!snapshot.hasData) {
                            return const Center(
                              child: SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              ),
                            );
                          }
                          return Image.memory(snapshot.data!, fit: BoxFit.cover);
                        },
                      ),
          ),
        ),
        Positioned(
          top: -8,
          right: -8,
          child: IconButton(
            visualDensity: VisualDensity.compact,
            style: IconButton.styleFrom(
              backgroundColor: Colors.black87,
              foregroundColor: Colors.white,
              minimumSize: const Size(28, 28),
            ),
            onPressed: () => _remove(item.id),
            icon: const Icon(Icons.close, size: 16),
          ),
        ),
      ],
    );
  }
}

class _UploadButton extends StatelessWidget {
  const _UploadButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: onTap,
      icon: Icon(icon, size: 18),
      label: Text(label),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppTheme.textCream,
        side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      ),
    );
  }
}
