import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/legal/release/legal_release_document.dart';
import '../core/legal/release/legal_release_registry.dart';
import '../core/theme/app_theme.dart';
import '../features/job_create/job_intake_config.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../services/analytics_service.dart';
import '../services/customer_quick_lead_service.dart';
import '../widgets/guide/category_picker_sheet.dart';
import 'legal/legal_release_document_screen.dart';
import 'provider_quick_lead_screen.dart';

/// Müşteri ad landing (`#/guest-job-start`): the SMS-free, one-screen
/// "Cleanza Halletsin" form — service + phone (name and a short note are
/// optional) -> submitCustomerQuickLead -> CRM "Müşteriler" tab, where staff
/// calls, finds the usta and presents the price. It creates a lead, never a
/// job.
///
/// 2026-11-30: ad traffic landed on an auto-opening 15-category picker, then a
/// 7-step wizard ending in SMS + contracts; 23 ad clicks, 0 reached the SMS
/// step. The old path stays one tap away ("Kendim adım adım anlatayım":
/// CategoryPickerSheet -> JobIntakeWizardScreen, whose submit still verifies
/// the phone at submit time only).
///
/// The form is the screen itself, so an ad deep link that opens this as the
/// app's only route can never end on an empty navigator (2026-11-25 blank
/// page red-team finding).
class GuestJobStartScreen extends StatefulWidget {
  const GuestJobStartScreen({super.key, this.leadService});

  /// Test seam; production uses [CustomerQuickLeadService].
  final CustomerQuickLeadService? leadService;

  @override
  State<GuestJobStartScreen> createState() => _GuestJobStartScreenState();
}

class _GuestJobStartScreenState extends State<GuestJobStartScreen> {
  static const List<String> _categories = JobIntakeConfig.mainCategoryLabels;

  late final CustomerQuickLeadService _service =
      widget.leadService ?? CustomerQuickLeadService();
  final _phoneController = TextEditingController();
  final _nameController = TextEditingController();
  final _noteController = TextEditingController();
  String? _category;
  bool _busy = false;
  bool _submitted = false;
  bool _pickerOpen = false;
  String? _error;

  @override
  void dispose() {
    _phoneController.dispose();
    _nameController.dispose();
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final category = _category;
    final phone = _phoneController.text.trim();
    if (category == null) {
      setState(() => _error = 'Lütfen bir hizmet seçin.');
      return;
    }
    if (phone.length != 10 || !phone.startsWith('5')) {
      setState(
        () => _error = 'Telefon numaranızı 5 ile başlayan 10 hane olarak girin.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _service.submit(
        category: category,
        phone: phone,
        fullName: _nameController.text,
        note: _noteController.text,
      );
      unawaited(
        AnalyticsService.instance
            .logCustomerQuickLeadSubmitted(category: category)
            .catchError((_) {}),
      );
      if (!mounted) return;
      setState(() {
        _busy = false;
        _submitted = true;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = customerQuickLeadUserMessage(e);
      });
    }
  }

  /// Secondary path: the full wizard (offers from ustas). Pushed on top so
  /// backing out of it returns to this form, never to a blank page.
  Future<void> _openWizard() async {
    if (_pickerOpen) return;
    _pickerOpen = true;
    final category = await CategoryPickerSheet.show(context);
    _pickerOpen = false;
    if (category == null || !mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => JobIntakeWizardScreen(categoryName: category),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: _submitted ? _successBody() : _formBody(),
            ),
          ),
        ),
      ),
    );
  }

  TextStyle get _labelStyle => TextStyle(
    color: AppTheme.textCream.withValues(alpha: 0.75),
    fontSize: 14,
    fontWeight: FontWeight.w600,
  );

  BoxDecoration get _fieldDecoration => BoxDecoration(
    color: AppTheme.surfaceOlive,
    borderRadius: BorderRadius.circular(14),
    border: Border.all(color: AppTheme.textCream.withValues(alpha: 0.12)),
  );

  Widget _textField({
    required Key key,
    required TextEditingController controller,
    required String hint,
    int maxLines = 1,
    int? maxLength,
    TextCapitalization capitalization = TextCapitalization.sentences,
  }) {
    return Container(
      decoration: _fieldDecoration,
      child: TextField(
        key: key,
        controller: controller,
        enabled: !_busy,
        maxLines: maxLines,
        textCapitalization: capitalization,
        inputFormatters: [
          if (maxLength != null) LengthLimitingTextInputFormatter(maxLength),
        ],
        style: TextStyle(color: AppTheme.textCream, fontSize: 17),
        decoration: InputDecoration(
          border: InputBorder.none,
          contentPadding: const EdgeInsets.symmetric(
            vertical: 16,
            horizontal: 18,
          ),
          hintText: hint,
          hintStyle: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.4),
            fontSize: 17,
          ),
        ),
      ),
    );
  }

  Widget _formBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          'Cleanza Halletsin',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 26,
            fontWeight: FontWeight.w800,
            height: 1.3,
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'Hizmeti seçin, telefonunuzu bırakın. Ustaları biz arayalım, '
          'fiyatı size biz sunalım. SMS kodu ve üyelik yok.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.8),
            fontSize: 16,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 8),
        // Ustalar müşteri reklamından gelip bu formu iş başvurusu sanıyordu
        // (2026-12-06); same exit as web/go/halletsin.html.
        Center(
          child: TextButton(
            key: const Key('customer_quick_lead_usta_link'),
            onPressed: _busy
                ? null
                : () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const ProviderQuickLeadScreen(),
                      ),
                    ),
            child: Text(
              'Usta mısınız? İş başvurusu için buraya dokunun',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontSize: 14,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
        const SizedBox(height: 24),
        Text('Hangi hizmet?', style: _labelStyle),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final label in _categories)
              ChoiceChip(
                label: Text(label),
                selected: _category == label,
                onSelected: _busy
                    ? null
                    : (on) => setState(() {
                        _category = on ? label : null;
                        _error = null;
                      }),
              ),
          ],
        ),
        const SizedBox(height: 22),
        Text('Telefon Numarası', style: _labelStyle),
        const SizedBox(height: 8),
        Container(
          decoration: _fieldDecoration,
          child: Row(
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 18, right: 6),
                child: Text(
                  '+90',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Container(
                height: 26,
                width: 1,
                color: AppTheme.textCream.withValues(alpha: 0.18),
              ),
              Expanded(
                child: TextField(
                  key: const Key('customer_quick_lead_phone'),
                  controller: _phoneController,
                  enabled: !_busy,
                  keyboardType: TextInputType.phone,
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(10),
                  ],
                  style: TextStyle(color: AppTheme.textCream, fontSize: 17),
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    contentPadding: const EdgeInsets.symmetric(
                      vertical: 16,
                      horizontal: 10,
                    ),
                    hintText: '5XX XXX XX XX',
                    hintStyle: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.4),
                      fontSize: 17,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 18),
        Text('Ad Soyad (isteğe bağlı)', style: _labelStyle),
        const SizedBox(height: 8),
        _textField(
          key: const Key('customer_quick_lead_name'),
          controller: _nameController,
          hint: 'Örn: Ayşe Yılmaz',
          maxLength: 120,
          capitalization: TextCapitalization.words,
        ),
        const SizedBox(height: 18),
        Text('Kısa not (isteğe bağlı)', style: _labelStyle),
        const SizedBox(height: 8),
        _textField(
          key: const Key('customer_quick_lead_note'),
          controller: _noteController,
          hint: 'Örn: Banyo musluğu damlatıyor',
          maxLines: 3,
          maxLength: 500,
        ),
        if (_error != null) ...[
          const SizedBox(height: 14),
          Text(
            _error!,
            style: const TextStyle(color: Color(0xFFE57373), fontSize: 14),
          ),
        ],
        const SizedBox(height: 22),
        SizedBox(
          height: 58,
          child: ElevatedButton(
            key: const Key('customer_quick_lead_submit'),
            onPressed: _busy ? null : _submit,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
              disabledBackgroundColor: AppTheme.accentMustard.withValues(
                alpha: 0.35,
              ),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
            child: _busy
                ? const SizedBox(
                    height: 24,
                    width: 24,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text(
                    'Beni Arayın',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
                  ),
          ),
        ),
        const SizedBox(height: 10),
        _kvkkNotice(),
        const SizedBox(height: 8),
        Center(
          child: TextButton(
            key: const Key('customer_quick_lead_wizard'),
            onPressed: _busy ? null : _openWizard,
            child: Text(
              'Kendim adım adım anlatayım, ustalardan teklif alayım',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppTheme.accentMustard, fontSize: 14),
            ),
          ),
        ),
      ],
    );
  }

  Widget _successBody() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(Icons.check_circle, color: AppTheme.accentMustard, size: 64),
        const SizedBox(height: 16),
        Text(
          'Talebiniz alındı, ekibimiz sizi arayacak',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 22,
            fontWeight: FontWeight.w800,
            height: 1.35,
          ),
        ),
      ],
    );
  }

  /// Same informational KVKK notice as the usta form
  /// (provider_quick_lead_screen.dart `_kvkkNotice`): reachable before submit,
  /// no consent checkbox.
  Widget _kvkkNotice() {
    final kvkk = LegalReleaseRegistry.byDocumentType(
      LegalReleaseDocumentType.kvkkInformationNotice,
    );
    final style = TextStyle(
      color: AppTheme.textCream.withValues(alpha: 0.7),
      fontSize: 12,
      height: 1.35,
    );
    return Column(
      children: [
        Text(
          'Telefonunuz ve yazdıklarınız, talebinizle ilgili sizinle iletişime '
          'geçebilmemiz için işlenir. Size SMS ve yapay zekâ destekli '
          'aramayla da ulaşabiliriz.',
          textAlign: TextAlign.center,
          style: style,
        ),
        if (kvkk != null)
          TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => LegalReleaseDocumentScreen(entry: kvkk),
              ),
            ),
            style: TextButton.styleFrom(
              foregroundColor: AppTheme.accentMustard,
              padding: const EdgeInsets.symmetric(horizontal: 8),
              minimumSize: const Size(0, 32),
            ),
            child: const Text(
              'KVKK Aydınlatma Metni',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                decoration: TextDecoration.underline,
              ),
            ),
          ),
      ],
    );
  }
}
