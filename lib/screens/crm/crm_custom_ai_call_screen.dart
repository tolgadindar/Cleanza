import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// Owner request 2026-10-18: "konusunu ben belirleyeyim, AI ona göre
/// konuşsun" — a free-form outbound AI call. Staff type the target phone
/// (and optionally a name) plus what the call should be about, in plain
/// Turkish; Elif uses that text as her talking points instead of one of the
/// fixed call purposes (satisfaction/onboarding/interview) the rest of the
/// system uses. The call is subject to the same 09.00-19.00 business-hours
/// gate as every other outbound AI call (checked server-side).
class CrmCustomAiCallScreen extends StatefulWidget {
  const CrmCustomAiCallScreen({
    super.key,
    required this.staff,
    this.initialPhone,
    this.initialName,
    this.customerId,
    this.providerId,
  });

  final StaffModel staff;

  /// Pre-fill from an existing CRM case — owner request 2026-10-18: opening
  /// this screen from a case's "Özel AI Araması" button should not make
  /// staff retype a number already on file.
  final String? initialPhone;
  final String? initialName;
  final String? customerId;
  final String? providerId;

  @override
  State<CrmCustomAiCallScreen> createState() => _CrmCustomAiCallScreenState();
}

class _CrmCustomAiCallScreenState extends State<CrmCustomAiCallScreen> {
  final _service = CrmWorkspaceService();
  final _formKey = GlobalKey<FormState>();
  late final _phoneController = TextEditingController(text: widget.initialPhone ?? '');
  late final _nameController = TextEditingController(text: widget.initialName ?? '');
  final _topicController = TextEditingController();
  bool _busy = false;
  String? _lastCaseNumber;

  @override
  void dispose() {
    _phoneController.dispose();
    _nameController.dispose();
    _topicController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _busy = true);
    try {
      final result = await _service.triggerCustomAiCall(
        topic: _topicController.text.trim(),
        toNumber: _phoneController.text.trim(),
        targetName: _nameController.text.trim(),
        customerId: widget.customerId,
        providerId: widget.providerId,
      );
      if (!mounted) return;
      setState(() => _lastCaseNumber = result['caseId']?.toString());
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Arama başlatıldı.')),
      );
      _phoneController.clear();
      _nameController.clear();
      _topicController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Arama başlatılamadı: $e')),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageCases(widget.staff)) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu bölüm için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Özel AI Araması',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Konuyu sen yaz, yapay zeka (Elif) bu numarayı arayıp tam '
                'olarak bu konu hakkında konuşsun. Aramalar yalnızca '
                '09.00-19.00 arasında yapılır.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 24),
              TextFormField(
                controller: _phoneController,
                keyboardType: TextInputType.phone,
                style: TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'Telefon numarası',
                  hintText: '05XX XXX XX XX',
                ),
                validator: (value) =>
                    (value == null || value.trim().isEmpty)
                        ? 'Telefon numarası gerekli'
                        : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _nameController,
                style: TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'İsim (opsiyonel)',
                ),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _topicController,
                minLines: 4,
                maxLines: 8,
                maxLength: 2000,
                style: TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'Konu / talimat',
                  hintText:
                      'Örn: Müşteri dün bildirdiği musluk arızası için '
                      'ustanın bugün 14:00-16:00 arası geleceğini söyle, '
                      'adresin doğru olup olmadığını teyit et.',
                  alignLabelWithHint: true,
                ),
                validator: (value) =>
                    (value == null || value.trim().isEmpty)
                        ? 'Arama konusu gerekli'
                        : null,
              ),
              const SizedBox(height: 20),
              FilledButton.icon(
                onPressed: _busy ? null : _submit,
                icon: _busy
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.call),
                label: Text(_busy ? 'Aranıyor...' : 'AI\'yi Ara'),
              ),
              if (_lastCaseNumber != null) ...[
                const SizedBox(height: 16),
                Text(
                  'Son oluşturulan kayıt: $_lastCaseNumber (Destek '
                  'Kayıtları içinde görüntülenebilir)',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.6),
                    fontSize: 12,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
