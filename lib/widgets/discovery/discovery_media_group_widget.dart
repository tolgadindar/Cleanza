import 'package:flutter/material.dart';

import '../../core/discovery/discovery_inspection_steps.dart';
import '../../core/discovery/discovery_media_step_logic.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../core/theme/app_theme.dart';
import '../../services/discovery_media_service.dart';
import '../../utils/feedback_utils.dart';
import '../media/captured_media_preview_sheet.dart';

class DiscoveryMediaGroupWidget extends StatefulWidget {
  const DiscoveryMediaGroupWidget({
    super.key,
    required this.jobId,
    required this.groupId,
    required this.label,
    required this.minPhotos,
    required this.items,
    required this.onMediaAdded,
    this.videoOptional = false,
    this.required = true,
    this.errorText,
    this.highlight = false,
    this.stepId,
    this.testRunId,
    this.actorKey,
  });

  final String jobId;
  final String groupId;
  final String label;
  final int minPhotos;
  final List<Map<String, dynamic>> items;
  final ValueChanged<Map<String, dynamic>> onMediaAdded;
  final bool videoOptional;
  final bool required;
  final String? errorText;
  final bool highlight;
  final String? stepId;
  final String? testRunId;
  final String? actorKey;

  @override
  State<DiscoveryMediaGroupWidget> createState() =>
      _DiscoveryMediaGroupWidgetState();
}

class _DiscoveryMediaGroupWidgetState extends State<DiscoveryMediaGroupWidget> {
  final _service = DiscoveryMediaService();
  bool _busy = false;

  bool get _isTestEnv => MockPaymentPolicy.isLocalhostOrDebug();

  Future<void> _capture({required bool video}) async {
    setState(() => _busy = true);
    try {
      final draft = video
          ? await _service.captureVideo()
          : await _service.capturePhoto();
      if (draft == null || !mounted) return;

      final approved = await CapturedMediaPreviewSheet.show(
        context,
        bytes: draft.bytes,
        isVideo: draft.isVideo,
        fileName: draft.fileName,
      );
      if (approved != true || !mounted) return;

      final item = await _service.uploadCapture(
        jobId: widget.jobId,
        groupId: widget.groupId,
        draft: draft,
      );
      if (item != null) {
        widget.onMediaAdded(DiscoveryMediaService.toLocalMap(item));
      }
    } catch (e) {
      if (!mounted) return;
      if (_isTestEnv) {
        await _createMockMedia(video: video);
      } else {
        showThemedSnackBar(
          context,
          'Canlı kamera kullanılamadı.',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _createMockMedia({required bool video}) async {
    setState(() => _busy = true);
    try {
      // Idempotent: if group already complete with a photo, do not add more.
      final existingPhotos = DiscoveryMediaStepLogic.mediaCountForGroup(
        widget.groupId,
        {widget.groupId: widget.items},
      );
      if (!video && existingPhotos >= widget.minPhotos) {
        if (mounted) {
          showThemedSnackBar(
            context,
            'Bu grup için yeterli test medyası zaten var.',
            type: FeedbackType.info,
          );
        }
        return;
      }

      final mediaId =
          'mock_${widget.groupId}_${DateTime.now().millisecondsSinceEpoch}';
      final local = DiscoveryMediaStepLogic.localMediaItemMap(
        groupId: widget.groupId,
        mediaId: mediaId,
        captureType: video ? 'video' : 'photo',
        isMockMedia: true,
        isLiveCapture: false,
        stepId: widget.stepId ?? DiscoveryInspectionStep.photoVideo.name,
        discoveryId: widget.jobId,
        uploadedByActorKey: widget.actorKey,
        testRunId: widget.testRunId,
      );
      widget.onMediaAdded(local);

      try {
        await _service.createMockMedia(
          jobId: widget.jobId,
          groupId: widget.groupId,
          captureType: video ? 'video' : 'photo',
          mediaId: mediaId,
          stepId: widget.stepId ?? DiscoveryInspectionStep.photoVideo.name,
          testRunId: widget.testRunId,
          actorKey: widget.actorKey,
        );
      } catch (e) {
        debugPrint('DISCOVERY_MOCK_MEDIA_FIRESTORE_SKIP: $e');
      }

      if (mounted) {
        showThemedSnackBar(
          context,
          DiscoveryInspectionStep.mockMediaWarning,
          type: FeedbackType.info,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          SafeUserError.messageFor(e, fallback: SafeUserError.generalActionFailure),
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final photoCount = DiscoveryMediaStepLogic.mediaCountForGroup(
      widget.groupId,
      {widget.groupId: widget.items},
    );
    final met = photoCount >= widget.minPhotos;
    final showError = widget.errorText != null && widget.errorText!.isNotEmpty;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.25),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: widget.highlight
              ? AppTheme.accentMustard
              : showError
              ? Colors.orangeAccent.withValues(alpha: 0.6)
              : met
              ? AppTheme.accentMustard.withValues(alpha: 0.35)
              : Colors.orange.withValues(alpha: 0.4),
          width: widget.highlight ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Text(
                widget.label,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color:
                      (widget.required
                              ? AppTheme.accentMustard
                              : AppTheme.secondaryGrey)
                          .withValues(alpha: 0.18),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  widget.required ? 'Zorunlu' : 'Opsiyonel',
                  style: TextStyle(
                    color: widget.required
                        ? AppTheme.accentMustard
                        : AppTheme.secondaryGrey,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '${widget.label}: en az ${widget.minPhotos} fotoğraf gerekli',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
              fontSize: 12.5,
            ),
          ),
          Text(
            '$photoCount/${widget.minPhotos} tamamlandı',
            style: TextStyle(
              color: met ? Colors.greenAccent : Colors.orangeAccent,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (widget.required && !met) ...[
            const SizedBox(height: 4),
            const Text(
              'Bu adım için fotoğraf zorunludur.',
              style: TextStyle(color: Colors.orangeAccent, fontSize: 12),
            ),
          ],
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _capture(video: false),
                icon: const Icon(Icons.photo_camera_outlined, size: 18),
                label: const Text('Fotoğraf Çek'),
              ),
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _capture(video: true),
                icon: const Icon(Icons.videocam_outlined, size: 18),
                label: const Text('Video Çek'),
              ),
              if (_isTestEnv)
                OutlinedButton.icon(
                  onPressed: _busy
                      ? null
                      : () => _createMockMedia(video: false),
                  icon: const Icon(Icons.bug_report_outlined, size: 18),
                  label: const Text('Test Medyası Oluştur'),
                ),
            ],
          ),
          if (widget.items.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              '${widget.items.length} medya yüklendi',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          ],
          if (showError) ...[
            const SizedBox(height: 6),
            Text(
              widget.errorText!,
              style: const TextStyle(color: Colors.orangeAccent, fontSize: 12),
            ),
          ],
          if (_busy)
            Padding(
              padding: EdgeInsets.only(top: 8),
              child: LinearProgressIndicator(color: AppTheme.accentMustard),
            ),
        ],
      ),
    );
  }
}
