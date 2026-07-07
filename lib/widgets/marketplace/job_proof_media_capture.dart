import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../services/job_proof_media_service.dart';
import '../../utils/feedback_utils.dart';

class JobProofMediaCapture extends StatefulWidget {
  const JobProofMediaCapture({
    super.key,
    required this.jobId,
    required this.stage,
    required this.required,
    this.offerId,
    this.onRequirementMetChanged,
  });

  final String jobId;
  final JobProofMediaStage stage;
  final bool required;
  final String? offerId;
  final ValueChanged<bool>? onRequirementMetChanged;

  @override
  State<JobProofMediaCapture> createState() => _JobProofMediaCaptureState();
}

class _JobProofMediaCaptureState extends State<JobProofMediaCapture> {
  final JobProofMediaService _service = JobProofMediaService();
  bool _uploading = false;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<JobProofMediaRecord>>(
      stream: _service.watchStage(widget.jobId, widget.stage),
      builder: (context, snapshot) {
        final records = snapshot.data ?? const [];
        final met = records.isNotEmpty;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          widget.onRequirementMetChanged?.call(!widget.required || met);
        });

        return Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                widget.stage == JobProofMediaStage.beforeStart
                    ? 'İşe başlamadan önce fotoğraf/video kanıtı'
                    : 'İş tamamlama fotoğraf/video kanıtı',
                style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              if (_uploading)
                const Text('Yükleniyor...', style: TextStyle(color: AppTheme.textCream))
              else if (records.isNotEmpty)
                Text(
                  'Yükleme tamamlandı (${records.length})',
                  style: TextStyle(color: AppTheme.accentMustard.withValues(alpha: 0.95)),
                ),
              if (widget.required && !met) ...[
                const SizedBox(height: 8),
                const Text(
                  'Bu adımı geçmek için fotoğraf/video zorunludur.',
                  style: TextStyle(color: Colors.orangeAccent, fontSize: 12),
                ),
              ],
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: _uploading ? null : () => _capture(isVideo: false),
                    icon: const Icon(Icons.photo_camera_outlined),
                    label: const Text('Fotoğraf çek'),
                  ),
                  OutlinedButton.icon(
                    onPressed: _uploading ? null : () => _capture(isVideo: true),
                    icon: const Icon(Icons.videocam_outlined),
                    label: const Text('Video çek'),
                  ),
                  OutlinedButton.icon(
                    onPressed: _uploading ? null : () => _pickGallery(),
                    icon: const Icon(Icons.photo_library_outlined),
                    label: const Text('Galeriden seç'),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _capture({required bool isVideo}) async {
    setState(() => _uploading = true);
    try {
      if (isVideo) {
        await _service.captureVideo(
          jobId: widget.jobId,
          stage: widget.stage,
          offerId: widget.offerId,
        );
      } else {
        await _service.capturePhoto(
          jobId: widget.jobId,
          stage: widget.stage,
          offerId: widget.offerId,
        );
      }
    } catch (error) {
      if (mounted) {
        showThemedSnackBar(context, 'Yükleme başarısız oldu', type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _pickGallery() async {
    setState(() => _uploading = true);
    try {
      await _service.pickFromGallery(
        jobId: widget.jobId,
        stage: widget.stage,
        allowVideo: true,
        offerId: widget.offerId,
      );
    } catch (error) {
      if (mounted) {
        showThemedSnackBar(context, 'Yükleme başarısız oldu', type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }
}
