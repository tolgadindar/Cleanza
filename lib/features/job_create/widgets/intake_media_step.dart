import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';
import '../models/job_media_models.dart';
import '../services/job_media_limits.dart';

class IntakeMediaStep extends StatefulWidget {
  const IntakeMediaStep({
    super.key,
    required this.media,
    required this.onChanged,
    this.uploadProgress,
    this.onValidationChanged,
  });

  final List<PendingJobMedia> media;
  final ValueChanged<List<PendingJobMedia>> onChanged;
  final double? uploadProgress;
  final ValueChanged<bool>? onValidationChanged;

  @override
  State<IntakeMediaStep> createState() => _IntakeMediaStepState();
}

class _IntakeMediaStepState extends State<IntakeMediaStep> {
  final ImagePicker _picker = ImagePicker();
  final Uuid _uuid = const Uuid();
  bool _isPicking = false;
  String? _validationWarning;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _refreshValidation(notifyParent: true);
    });
  }

  @override
  void didUpdateWidget(covariant IntakeMediaStep oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.media.length != widget.media.length) {
      _refreshValidation(notifyParent: true);
    }
  }

  Future<PendingJobMedia?> _fromXFile(XFile file, {required bool isVideo}) async {
    final bytes = await file.readAsBytes();
    final name = file.name.trim().isNotEmpty
        ? file.name
        : (isVideo ? 'video_${_uuid.v4()}.mp4' : 'photo_${_uuid.v4()}.jpg');

    final media = PendingJobMedia(
      id: _uuid.v4(),
      name: name,
      isVideo: isVideo,
      bytes: bytes,
      xFile: file,
      knownByteSize: bytes.length,
    );

    final validation = await JobMediaLimits.validateFiles([media]);
    if (!validation.isValid) {
      if (mounted) {
        showThemedSnackBar(context, validation.message, type: FeedbackType.warning);
      }
      return null;
    }
    return media;
  }

  Future<void> _appendMedia(List<PendingJobMedia> additions) async {
    if (additions.isEmpty) return;

    final next = List<PendingJobMedia>.from(widget.media)..addAll(additions);
    if (next.length > JobMediaLimits.maxFiles) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'En fazla ${JobMediaLimits.maxFiles} fotoğraf veya video yükleyebilirsin.',
          type: FeedbackType.warning,
        );
      }
      return;
    }

    widget.onChanged(next);
    await _refreshValidation(notifyParent: true);
  }

  Future<void> _addPhotosFromGallery() async {
    if (_isPicking) return;
    if (widget.media.length >= JobMediaLimits.maxFiles) {
      showThemedSnackBar(
        context,
        'En fazla ${JobMediaLimits.maxFiles} fotoğraf veya video yükleyebilirsin.',
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isPicking = true);
    try {
      final remaining = JobMediaLimits.maxFiles - widget.media.length;
      final files = await _picker.pickMultiImage(
        imageQuality: JobMediaLimits.imageQuality,
        maxWidth: JobMediaLimits.maxImageWidth.toDouble(),
      );
      if (files.isEmpty) return;

      final additions = <PendingJobMedia>[];
      for (final file in files.take(remaining)) {
        final media = await _fromXFile(file, isVideo: false);
        if (media != null) additions.add(media);
      }
      await _appendMedia(additions);
    } catch (e) {
      debugPrint('[IntakeMediaStep] photo pick failed: $e');
    } finally {
      if (mounted) setState(() => _isPicking = false);
    }
  }

  Future<void> _addVideo() async {
    if (_isPicking) return;
    if (widget.media.length >= JobMediaLimits.maxFiles) {
      showThemedSnackBar(
        context,
        'En fazla ${JobMediaLimits.maxFiles} fotoğraf veya video yükleyebilirsin.',
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isPicking = true);
    try {
      final file = await _picker.pickVideo(source: ImageSource.gallery);
      if (file == null) return;
      final media = await _fromXFile(file, isVideo: true);
      if (media != null) {
        await _appendMedia([media]);
      }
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
    if (widget.media.length >= JobMediaLimits.maxFiles) {
      showThemedSnackBar(
        context,
        'En fazla ${JobMediaLimits.maxFiles} fotoğraf veya video yükleyebilirsin.',
        type: FeedbackType.warning,
      );
      return;
    }

    setState(() => _isPicking = true);
    try {
      final file = await _picker.pickImage(
        source: ImageSource.camera,
        imageQuality: JobMediaLimits.imageQuality,
        maxWidth: JobMediaLimits.maxImageWidth.toDouble(),
      );
      if (file == null) return;
      final media = await _fromXFile(file, isVideo: false);
      if (media != null) {
        await _appendMedia([media]);
      }
    } catch (e) {
      debugPrint('[IntakeMediaStep] camera pick failed: $e');
    } finally {
      if (mounted) setState(() => _isPicking = false);
    }
  }

  Future<void> _refreshValidation({required bool notifyParent}) async {
    String? warning;
    var isValid = widget.media.isNotEmpty;

    if (JobMediaLimits.exceedsFileCount(widget.media)) {
      warning = 'En fazla ${JobMediaLimits.maxFiles} dosya seçebilirsin.';
      isValid = false;
    } else if (widget.media.isNotEmpty) {
      final validation = await JobMediaLimits.validateFiles(widget.media);
      if (!validation.isValid) {
        warning = validation.message;
        isValid = false;
      }
    } else {
      isValid = false;
    }

    if (mounted) {
      setState(() => _validationWarning = warning);
    }
    if (notifyParent) {
      widget.onValidationChanged?.call(isValid);
    }
  }

  void _remove(String id) {
    widget.onChanged(widget.media.where((item) => item.id != id).toList());
    _refreshValidation(notifyParent: true);
  }

  @override
  Widget build(BuildContext context) {
    final summary = JobMediaLimits.selectionSummary(widget.media);
    final hasWarning = _validationWarning != null && _validationWarning!.isNotEmpty;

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
        const SizedBox(height: 10),
        Text(
          summary,
          style: TextStyle(
            color: hasWarning ? Colors.amber.shade200 : AppTheme.textCream.withValues(alpha: 0.8),
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
        if (hasWarning) ...[
          const SizedBox(height: 6),
          Text(
            _validationWarning!,
            style: TextStyle(color: Colors.amber.shade200, fontSize: 12, height: 1.35),
          ),
        ],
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
