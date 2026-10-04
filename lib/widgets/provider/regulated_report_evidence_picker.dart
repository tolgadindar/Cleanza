import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/job_proof_media_service.dart';

/// Before/after photo evidence picker shared by the pest-control and
/// periodic-maintenance visit report forms — both require at least one
/// before and one after photo (server-enforced, not just UI copy).
class RegulatedReportEvidencePicker extends StatefulWidget {
  const RegulatedReportEvidencePicker({
    super.key,
    required this.jobId,
    required this.label,
    required this.onUrlsChanged,
  });

  final String jobId;
  final String label;
  final ValueChanged<List<String>> onUrlsChanged;

  @override
  State<RegulatedReportEvidencePicker> createState() =>
      _RegulatedReportEvidencePickerState();
}

class _RegulatedReportEvidencePickerState
    extends State<RegulatedReportEvidencePicker> {
  final _urls = <String>[];
  bool _busy = false;

  Future<void> _pickAndUpload() async {
    final picker = ImagePicker();
    final XFile? picked = await picker.pickImage(source: ImageSource.camera);
    if (picked == null) return;
    setState(() => _busy = true);
    try {
      final bytes = await picked.readAsBytes();
      final record = await JobProofMediaService().uploadBytes(
        jobId: widget.jobId,
        stage: JobProofMediaStage.document,
        bytes: bytes,
        fileName: picked.name,
        isVideo: false,
      );
      setState(() => _urls.add(record.downloadUrl));
      widget.onUrlsChanged(_urls);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              SafeUserError.messageFor(
                e,
                fallback: SafeUserError.generalActionFailure,
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '${widget.label} (${_urls.length} fotoğraf)',
          style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 6),
        OutlinedButton.icon(
          onPressed: _busy ? null : _pickAndUpload,
          icon: const Icon(Icons.camera_alt_outlined, size: 18),
          label: Text(_busy ? 'Yükleniyor…' : 'Fotoğraf Ekle'),
        ),
      ],
    );
  }
}
