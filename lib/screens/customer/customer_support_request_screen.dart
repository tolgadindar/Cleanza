import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../services/customer_support_service.dart';

class CustomerSupportRequestScreen extends StatefulWidget {
  const CustomerSupportRequestScreen({
    super.key,
    this.relatedJobId,
    this.testRunId,
    this.initialCategory = 'other',
    this.initialSubject = '',
  });

  final String? relatedJobId;
  final String? testRunId;
  final String initialCategory;
  final String initialSubject;

  @override
  State<CustomerSupportRequestScreen> createState() =>
      _CustomerSupportRequestScreenState();
}

class _CustomerSupportRequestScreenState
    extends State<CustomerSupportRequestScreen> {
  final _service = CustomerSupportService();
  late final _subject = TextEditingController(text: widget.initialSubject);
  final _description = TextEditingController();
  late String _category = widget.initialCategory;
  bool _preferredCallback = false;
  bool _submitting = false;
  String? _message;

  static const _categories = <Map<String, String>>[
    {'id': 'job_request', 'label': 'İş talebi'},
    {'id': 'provider', 'label': 'Usta'},
    {'id': 'payment', 'label': 'Ödeme'},
    {'id': 'cancellation', 'label': 'İptal'},
    {'id': 'technical', 'label': 'Teknik sorun'},
    {'id': 'complaint', 'label': 'Şikâyet'},
    {'id': 'other', 'label': 'Diğer'},
  ];

  @override
  void dispose() {
    _subject.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _submitting = true;
      _message = null;
    });
    try {
      await _service.submit(
        subject: _subject.text.trim(),
        description: _description.text.trim(),
        category: _category,
        relatedJobId: widget.relatedJobId,
        preferredCallback: _preferredCallback,
        testRunId: widget.testRunId,
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _message =
            'Talebiniz alındı. Cleanza destek ekibi sizinle iletişime geçecek.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _message = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalRequestFailure,
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Sorun Bildir',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          DropdownButtonFormField<String>(
            initialValue: _category,
            decoration: const InputDecoration(labelText: 'Kategori'),
            items: [
              for (final c in _categories)
                DropdownMenuItem(value: c['id'], child: Text(c['label']!)),
            ],
            onChanged: (v) => setState(() => _category = v ?? _category),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _subject,
            decoration: const InputDecoration(labelText: 'Konu'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _description,
            maxLines: 5,
            decoration: const InputDecoration(labelText: 'Açıklama'),
          ),
          if (widget.relatedJobId != null) ...[
            const SizedBox(height: 12),
            Text(
              'İlgili iş: ${widget.relatedJobId}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
          ],
          SwitchListTile(
            value: _preferredCallback,
            onChanged: (v) => setState(() => _preferredCallback = v),
            title: Text(
              'Geri aranmak istiyorum',
              style: TextStyle(color: AppTheme.textCream),
            ),
            subtitle: Text(
              'Doğrulanmış telefon numaranız kullanılır.',
              style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
            ),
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
                : const Text('Gönder'),
          ),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Text(
                _message!,
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
        ],
      ),
    );
  }
}
