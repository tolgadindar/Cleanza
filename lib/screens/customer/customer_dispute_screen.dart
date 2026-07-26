import 'package:flutter/material.dart';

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
  final _description = TextEditingController();
  bool _submitting = false;
  String? _message;
  String? _disputeId;

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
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
    } catch (_) {
      setState(() {
        _message = 'Talep gönderilemedi.';
        _submitting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sorun Bildir')),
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
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _submitting ? null : _submit,
            child: _submitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('4. Gönder'),
          ),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(_message!),
            ),
          if (_disputeId != null)
            TextButton(
              onPressed: () async {
                final projection = await _service.getCustomerDisputeProjection(
                  disputeId: _disputeId!,
                );
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(projection['status']?.toString() ?? ''),
                  ),
                );
              },
              child: const Text('Talebim'),
            ),
        ],
      ),
    );
  }
}
