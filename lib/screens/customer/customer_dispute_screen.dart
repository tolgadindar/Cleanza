import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/errors/safe_user_error.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../services/dispute_service.dart';

class CustomerDisputeScreen extends StatefulWidget {
  const CustomerDisputeScreen({super.key, required this.jobId, this.testRunId});

  final String jobId;
  final String? testRunId;

  @override
  State<CustomerDisputeScreen> createState() => _CustomerDisputeScreenState();
}

class _CustomerDisputeScreenState extends State<CustomerDisputeScreen> {
  final _service = DisputeService();
  String _issueType = 'poor_quality';
  String _resolution = 'correction';
  final _damageType = TextEditingController();
  String _severity = 'minor';
  final _description = TextEditingController();
  bool _submitting = false;
  String? _message;
  String? _disputeId;

  bool get _isDamageReport => _issueType == 'property_damage';

  @override
  void dispose() {
    _damageType.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_isDamageReport && _damageType.text.trim().isEmpty) {
      setState(() => _message = 'Lütfen hasar türünü belirtin.');
      return;
    }
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
      if (_isDamageReport) {
        final result = await _service.submitDamageReport({
          'jobId': widget.jobId,
          'damageType': _damageType.text.trim(),
          'severity': _severity,
          'description': _description.text.trim(),
          'environment': 'sandbox',
          if (widget.testRunId != null) 'testRunId': widget.testRunId,
        });
        setState(() {
          _disputeId = result['disputeId']?.toString();
          _message = _severity == 'critical'
              ? 'Hasar bildiriminiz alındı. Kritik önem nedeniyle usta ödemesi incelenene kadar beklemeye alındı.'
              : 'Hasar bildiriminiz alındı ve incelemeye açıldı.';
          _submitting = false;
        });
        return;
      }
      final result = await _service.submitWarrantyClaim({
        'jobId': widget.jobId,
        'issueType': _issueType,
        'requestedResolution': _resolution,
        'description': _description.text.trim(),
        'environment': 'sandbox',
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      setState(() {
        _disputeId = result['disputeId']?.toString();
        _message = 'Talebiniz alındı.';
        _submitting = false;
      });
    } catch (e) {
      setState(() {
        _message = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalRequestFailure,
        );
        _submitting = false;
      });
    }
  }

  Future<void> _openDisputeDetail(String disputeId) async {
    Map<String, dynamic> projection;
    try {
      projection = await _service.getCustomerDisputeProjection(
        disputeId: disputeId,
      );
    } catch (e) {
      if (!mounted) return;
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
      return;
    }
    if (!mounted) return;
    final canAddEvidence = projection['canAddEvidence'] == true;
    final canAppeal = projection['canAppeal'] == true;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Talebim'),
        content: Text('Durum: ${projection['status']?.toString() ?? '-'}'),
        actions: [
          if (canAppeal)
            TextButton(
              onPressed: () {
                Navigator.pop(dialogContext);
                _openAppealDialog(disputeId);
              },
              child: const Text('Karara İtiraz Et'),
            ),
          if (canAddEvidence)
            TextButton(
              onPressed: () {
                Navigator.pop(dialogContext);
                _openStatementDialog(disputeId);
              },
              child: const Text('Beyan / Kanıt Ekle'),
            ),
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Kapat'),
          ),
        ],
      ),
    );
  }

  Future<void> _openStatementDialog(String disputeId) async {
    final controller = TextEditingController();
    final statement = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Beyan / Kanıt Açıklaması'),
        content: TextField(
          controller: controller,
          maxLines: 4,
          decoration: const InputDecoration(
            hintText: 'Durumu açıklayın veya eklediğiniz kanıtı özetleyin',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('Gönder'),
          ),
        ],
      ),
    );
    if (statement == null || statement.isEmpty) return;
    try {
      await _service.submitDisputeStatement({
        'disputeId': disputeId,
        'statement': statement,
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Beyanınız gönderildi.')));
    } catch (e) {
      if (!mounted) return;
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
  }

  Future<void> _openAppealDialog(String disputeId) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Karara İtiraz Et'),
        content: TextField(
          controller: controller,
          maxLines: 4,
          decoration: const InputDecoration(
            hintText: 'İtiraz nedeninizi yazın',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('İtiraz Et'),
          ),
        ],
      ),
    );
    if (reason == null || reason.isEmpty) return;
    try {
      await _service.appealDisputeDecision({
        'disputeId': disputeId,
        'reason': reason,
        if (widget.testRunId != null) 'testRunId': widget.testRunId,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('İtirazınız kaydedildi.')));
    } catch (e) {
      if (!mounted) return;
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
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Sorun Bildir',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text('1. Sorunu seç'),
          DropdownButtonFormField<String>(
            initialValue: _issueType,
            items: const [
              DropdownMenuItem(
                value: 'poor_quality',
                child: Text('Kalite sorunu'),
              ),
              DropdownMenuItem(
                value: 'incomplete_work',
                child: Text('Eksik iş'),
              ),
              DropdownMenuItem(value: 'property_damage', child: Text('Hasar')),
            ],
            onChanged: (v) => setState(() => _issueType = v ?? _issueType),
          ),
          const SizedBox(height: 12),
          const Text('2. Kısa açıklama'),
          TextField(controller: _description, maxLines: 3),
          const SizedBox(height: 12),
          if (_isDamageReport) ...[
            const Text('3. Hasar türü'),
            TextField(
              controller: _damageType,
              decoration: const InputDecoration(
                hintText: 'örn: parke, duvar boyası, mobilya, cihaz',
              ),
            ),
            const SizedBox(height: 12),
            const Text('4. Hasarın ciddiyeti'),
            DropdownButtonFormField<String>(
              initialValue: _severity,
              items: const [
                DropdownMenuItem(value: 'minor', child: Text('Hafif')),
                DropdownMenuItem(value: 'moderate', child: Text('Orta')),
                DropdownMenuItem(value: 'major', child: Text('Ciddi')),
                DropdownMenuItem(
                  value: 'critical',
                  child: Text('Kritik (güvenlik riski)'),
                ),
              ],
              onChanged: (v) => setState(() => _severity = v ?? _severity),
            ),
            const SizedBox(height: 4),
            const Text(
              'Ciddi ve kritik hasarlarda ekibimize otomatik olarak özel bir '
              'inceleme dosyası açılır; kritik hasarlarda usta ödemesi '
              'inceleme sonuçlanana kadar beklemeye alınır.',
              style: TextStyle(fontSize: 11),
            ),
          ] else ...[
            const Text('3. Beklentini seç'),
            DropdownButtonFormField<String>(
              initialValue: _resolution,
              items: const [
                DropdownMenuItem(value: 'correction', child: Text('Düzeltme')),
                DropdownMenuItem(
                  value: 'investigation_only',
                  child: Text('İnceleme'),
                ),
              ],
              onChanged: (v) => setState(() => _resolution = v ?? _resolution),
            ),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _submitting ? null : _submit,
            child: _submitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(_isDamageReport ? '5. Gönder' : '4. Gönder'),
          ),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(_message!),
            ),
          if (_disputeId != null)
            TextButton(
              onPressed: () => _openDisputeDetail(_disputeId!),
              child: const Text('Talebim'),
            ),
        ],
      ),
    );
  }
}
