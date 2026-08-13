import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/media/workflow_media_policy.dart';
import '../../core/payment/mock_payment_policy.dart';
import '../../core/conduct/contextual_conduct_warning_banner.dart';
import '../../core/conduct/contextual_warning_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../../services/job_proof_media_service.dart';
import '../../utils/feedback_utils.dart';
import '../media/captured_media_preview_sheet.dart';

class JobProofMediaCapture extends ConsumerStatefulWidget {
  const JobProofMediaCapture({
    super.key,
    required this.jobId,
    required this.stage,
    required this.required,
    this.offerId,
    this.onRequirementMetChanged,
    this.requiredLabels = const [],
  });

  final String jobId;
  final JobProofMediaStage stage;
  final bool required;
  final String? offerId;
  final ValueChanged<bool>? onRequirementMetChanged;

  /// Category-specific required shot labels (Kanıt ve kalite sistemi §11).
  /// Empty for categories without a defined checklist — keeps the generic
  /// "any one photo/video is enough" behavior.
  final List<String> requiredLabels;

  @override
  ConsumerState<JobProofMediaCapture> createState() => _JobProofMediaCaptureState();
}

class _JobProofMediaCaptureState extends ConsumerState<JobProofMediaCapture> {
  final JobProofMediaService _service = JobProofMediaService();
  bool _uploading = false;
  double _progress = 0;

  bool _canUseMockShortcut(UserModel? user, StaffModel? staff) {
    if (staff != null && staff.isAdminRole && staff.canAccessCrm) return true;
    if (user?.isTestAccount == true) return true;
    return MockPaymentPolicy.isLocalhostOrDebug();
  }

  String _errorMessage(Object error) {
    if (error is WorkflowMediaUploadException) {
      if (MockPaymentPolicy.isLocalhostOrDebug()) {
        return '${error.userMessage}\n'
            'code=${error.code ?? '—'}\n'
            'jobId=${error.jobId}\n'
            'providerId=${error.providerId}\n'
            'mediaType=${error.mediaType}\n'
            'step=${error.step}\n'
            'path=${error.storagePath ?? '—'}\n'
            '${error.debugDetail}';
      }
      return error.userMessage;
    }
    if (MockPaymentPolicy.isLocalhostOrDebug()) {
      return 'Yükleme başarısız oldu: $error';
    }
    return 'Yükleme başarısız oldu. Lütfen tekrar deneyin.';
  }

  @override
  Widget build(BuildContext context) {
    final customer = ref.watch(currentUserModelProvider).value;
    final staff = ref.watch(currentStaffProvider).valueOrNull;
    final showMockShortcut = _canUseMockShortcut(customer, staff);

    return StreamBuilder<List<JobProofMediaRecord>>(
      stream: _service.watchStage(widget.jobId, widget.stage),
      builder: (context, snapshot) {
        final records = snapshot.data ?? const [];
        final hasChecklist = widget.requiredLabels.isNotEmpty;
        final presentLabels = records.map((r) => r.label).whereType<String>().toSet();
        final met = hasChecklist
            ? widget.requiredLabels.every(presentLabels.contains)
            : records.isNotEmpty;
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
              const Text(
                'Canlı kamera ile kanıt yükleyin',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                widget.stage == JobProofMediaStage.beforeStart
                    ? 'İşe başlamadan önce fotoğraf/video çekin.'
                    : 'İş tamamlarken fotoğraf/video çekin.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.75),
                  fontSize: 12,
                ),
              ),
              const SizedBox(height: 8),
              ContextualConductWarningBanner(
                placement: widget.stage == JobProofMediaStage.beforeStart
                    ? ConductWarningPlacement.evidenceUpload
                    : ConductWarningPlacement.completion,
                dense: true,
              ),
              if (_uploading) ...[
                LinearProgressIndicator(
                  value: _progress > 0 ? _progress : null,
                  color: AppTheme.accentMustard,
                  backgroundColor: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                ),
                const SizedBox(height: 8),
                Text(
                  _progress > 0
                      ? 'Yükleniyor... %${(_progress * 100).round()}'
                      : 'Yükleniyor...',
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
                ),
              ] else if (records.isNotEmpty) ...[
                Text(
                  'Kanıt yüklendi (${records.length})',
                  style: TextStyle(color: AppTheme.accentMustard.withValues(alpha: 0.95)),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: records.take(4).map((record) {
                    final isVideo = record.mediaType == 'video';
                    return Container(
                      width: 72,
                      height: 72,
                      decoration: BoxDecoration(
                        color: AppTheme.primaryOlive,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(
                          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
                        ),
                        image: !isVideo && record.downloadUrl.isNotEmpty
                            ? DecorationImage(
                                image: NetworkImage(record.downloadUrl),
                                fit: BoxFit.cover,
                              )
                            : null,
                      ),
                      child: isVideo
                          ? const Icon(Icons.videocam, color: AppTheme.textCream)
                          : null,
                    );
                  }).toList(),
                ),
              ],
              if (widget.required && !met) ...[
                const SizedBox(height: 8),
                Text(
                  hasChecklist
                      ? 'Bu kategori için tüm gerekli kanıtlar zorunludur.'
                      : 'Bu adım için canlı kamera kaydı zorunludur.',
                  style: const TextStyle(color: Colors.orangeAccent, fontSize: 12),
                ),
              ],
              const SizedBox(height: 12),
              if (hasChecklist)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: widget.requiredLabels.map((label) {
                    final done = presentLabels.contains(label);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        children: [
                          Icon(
                            done ? Icons.check_circle : Icons.radio_button_unchecked,
                            color: done
                                ? AppTheme.accentMustard
                                : AppTheme.textCream.withValues(alpha: 0.5),
                            size: 18,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              label,
                              style: TextStyle(
                                color: done
                                    ? AppTheme.textCream
                                    : AppTheme.textCream.withValues(alpha: 0.75),
                                fontSize: 13,
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: _uploading
                                ? null
                                : () => _capture(isVideo: false, label: label),
                            icon: const Icon(Icons.photo_camera_outlined, size: 20),
                            tooltip: 'Fotoğraf çek',
                          ),
                          IconButton(
                            onPressed: _uploading
                                ? null
                                : () => _capture(isVideo: true, label: label),
                            icon: const Icon(Icons.videocam_outlined, size: 20),
                            tooltip: 'Video çek',
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                )
              else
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
                  ],
                ),
              if (showMockShortcut) ...[
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: _uploading ? null : () => _mockComplete(),
                  child: Text(
                    widget.stage == JobProofMediaStage.beforeStart
                        ? 'Test Before Medya Tamamla'
                        : 'Test After Medya Tamamla',
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  Future<void> _capture({required bool isVideo, String? label}) async {
    setState(() {
      _uploading = true;
      _progress = 0;
    });
    try {
      final draft = isVideo
          ? await _service.pickVideoFromCamera()
          : await _service.pickPhotoFromCamera();
      if (!mounted) return;
      if (draft == null) return;

      final confirmed = await CapturedMediaPreviewSheet.show(
        context,
        bytes: draft.bytes,
        isVideo: draft.isVideo,
        fileName: draft.fileName,
      );
      if (confirmed != true || !mounted) return;

      await _service.uploadCapturedDraft(
        jobId: widget.jobId,
        stage: widget.stage,
        draft: draft,
        offerId: widget.offerId,
        onProgress: (value) {
          if (mounted) setState(() => _progress = value);
        },
        label: label,
        requiredLabels: widget.requiredLabels,
      );
      if (mounted) {
        showThemedSnackBar(context, 'Kanıt yüklendi', type: FeedbackType.success);
      }
    } catch (error) {
      if (mounted) {
        showThemedSnackBar(context, _errorMessage(error), type: FeedbackType.error);
      }
    } finally {
      if (mounted) {
        setState(() {
          _uploading = false;
          _progress = 0;
        });
      }
    }
  }

  Future<void> _mockComplete() async {
    setState(() => _uploading = true);
    try {
      await _service.markMockWorkflowComplete(
        jobId: widget.jobId,
        stage: widget.stage,
      );
      if (mounted) {
        showThemedSnackBar(context, 'Test medya adımı tamamlandı.', type: FeedbackType.success);
      }
    } catch (error) {
      if (mounted) {
        showThemedSnackBar(context, _errorMessage(error), type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }
}
