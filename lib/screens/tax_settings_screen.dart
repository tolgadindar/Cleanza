import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import '../services/provider_finance_service.dart';
import '../widgets/provider/privacy_assurance_card.dart';

/// Server review codes (FINANCE_REVIEW_STATUSES) in the usta's words.
String financeStatusLabel(String status) => switch (status) {
  'draft' || 'not_started' => 'Henüz gönderilmedi',
  'information_incomplete' => 'Eksik bilgi var',
  'pending_document_review' || 'pending_accounting_review' => 'İnceleniyor',
  'approved_for_invoice' => 'Onaylandı (fatura kesebilirsiniz)',
  'approved_for_expense_voucher' => 'Onaylandı (gider pusulası)',
  'tax_registration_required' => 'Vergi kaydı gerekli',
  'rejected' => 'Reddedildi',
  'suspended' => 'Askıya alındı',
  _ => 'Bilinmiyor',
};

class TaxSettingsScreen extends StatefulWidget {
  const TaxSettingsScreen({super.key});

  @override
  State<TaxSettingsScreen> createState() => _TaxSettingsScreenState();
}

class _TaxSettingsScreenState extends State<TaxSettingsScreen> {
  static const _types = <String, String>{
    'LIMITED_OR_JOINT_STOCK_COMPANY': 'Limited / anonim şirket',
    'PRIVATE_COMPANY': 'Şahıs şirketi',
    'PERSONAL_NON_TAXPAYER': 'Vergi mükellefi olmayan bireysel hizmet veren',
  };
  static const _labels = <String, String>{
    'legalCompanyTitle': 'Resmî ticaret sicil unvanı',
    'registeredTitle': 'Kayıtlı unvan / tam yasal ad',
    'taxOffice': 'Vergi dairesi',
    'taxNumber': 'Vergi numarası',
    'identityNumber': 'Kimlik numarası',
    'iban': 'IBAN',
    'verifiedAddress': 'Doğrulanmış tam adres',
    'contactName': 'Ad',
    'contactSurname': 'Soyad',
    'email': 'E-posta',
    'phoneNumber': 'Telefon',
  };

  final _service = ProviderFinanceService();
  final _formKey = GlobalKey<FormState>();
  final Map<String, TextEditingController> _controllers = {};
  // Most ustas with a tax plate are sole traders.
  String _type = 'PRIVATE_COMPANY';
  String _reviewStatus = 'draft';
  bool _declaration = false;
  bool _consent = false;
  bool _busy = true;
  bool _hasSavedProfile = false;
  ProviderFinanceProfile? _profile;

  String? _maskedValueFor(String field) {
    switch (field) {
      case 'iban':
        return _profile?.ibanMasked;
      case 'taxNumber':
        return _profile?.taxNumberMasked;
      case 'identityNumber':
        return _profile?.identityNumberMasked;
      default:
        return null;
    }
  }

  List<String> get _fields {
    if (_type == 'LIMITED_OR_JOINT_STOCK_COMPANY') {
      return const [
        'legalCompanyTitle',
        'taxOffice',
        'taxNumber',
        'iban',
        'verifiedAddress',
        'contactName',
        'contactSurname',
        'email',
        'phoneNumber',
      ];
    }
    if (_type == 'PRIVATE_COMPANY') {
      return const [
        'registeredTitle',
        'taxOffice',
        'taxNumber',
        'iban',
        'verifiedAddress',
        'email',
        'phoneNumber',
      ];
    }
    return const [
      'contactName',
      'contactSurname',
      'identityNumber',
      'iban',
      'verifiedAddress',
      'email',
      'phoneNumber',
    ];
  }

  @override
  void initState() {
    super.initState();
    for (final key in _labels.keys) {
      _controllers[key] = TextEditingController();
    }
    _load();
  }

  Future<void> _load() async {
    try {
      final profile = await _service.loadMaskedProfile();
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _hasSavedProfile = profile.hasSavedProfile;
        if (_types.containsKey(profile.legalStatus)) {
          _type = profile.legalStatus!;
        }
        _reviewStatus = profile.reviewStatus;
        // Non-sensitive fields are prefilled with the real saved value so
        // the usta can see and edit what's already on file. Sensitive
        // fields (IBAN, tax/identity number) are never re-populated in
        // full — only the masked hint below the field shows what's saved.
        _controllers['legalCompanyTitle']?.text =
            profile.legalCompanyTitle ?? '';
        _controllers['registeredTitle']?.text = profile.registeredTitle ?? '';
        _controllers['taxOffice']?.text = profile.taxOffice ?? '';
        _controllers['verifiedAddress']?.text = profile.verifiedAddress ?? '';
        _controllers['contactName']?.text = profile.contactName ?? '';
        _controllers['contactSurname']?.text = profile.contactSurname ?? '';
        _controllers['email']?.text = profile.email ?? '';
        _controllers['phoneNumber']?.text = profile.phoneNumber ?? '';
        _busy = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        _message(
          SafeUserError.messageFor(
            e,
            fallback: SafeUserError.generalActionFailure,
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  /// Name-on-form vs name-on-account result for the saved profile. The IBAN
  /// itself is validated server-side (a wrong IBAN is rejected on save).
  Widget _holderMatchLine(ProviderFinanceProfile? profile) {
    final match = profile?.holderNameMatch ?? 'unknown';
    final (icon, color, text) = switch (match) {
      'match' => (
        Icons.verified_outlined,
        Colors.greenAccent,
        'Ad soyad hesap sahibiyle eşleşiyor.',
      ),
      'mismatch' => (
        Icons.error_outline,
        Colors.redAccent,
        'Yazdığınız ad soyad hesabınızdaki isimle eşleşmiyor. IBAN size ait '
            'olmalı; bilgileri düzeltip tekrar gönderin.',
      ),
      _ => (
        Icons.help_outline,
        AppTheme.secondaryGrey,
        'Ad soyad eşleşmesi otomatik kontrol edilemedi; muhasebe inceleyecek.',
      ),
    };
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(text, style: TextStyle(color: color, fontSize: 13)),
        ),
      ],
    );
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_type == 'PERSONAL_NON_TAXPAYER' && (!_declaration || !_consent)) {
      _message('Beyan ve gider pusulası onayı zorunludur.');
      return;
    }
    setState(() => _busy = true);
    try {
      final values = <String, dynamic>{'legalStatus': _type};
      for (final field in _fields) {
        values[field] = _controllers[field]!.text.trim();
      }
      if (_type == 'PERSONAL_NON_TAXPAYER') {
        values['expenseVoucherDeclaration'] = _declaration;
        values['expenseVoucherConsent'] = _consent;
      }
      final result = await _service.save(values);
      if (!mounted) return;
      setState(() {
        _profile = result;
        _hasSavedProfile = result.hasSavedProfile;
        _reviewStatus = result.reviewStatus;
      });
      _message('Bilgiler güvenli incelemeye gönderildi.');
    } catch (e) {
      _message(
        SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        ),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _ensureSandboxSubMerchant() async {
    setState(() => _busy = true);
    try {
      final ok = await _service.ensureSandboxSubMerchant();
      if (mounted) {
        _message(
          ok
              ? 'Ödeme hesabınız hazır.'
              : 'Ödeme hesabı hazırlanamadı. Lütfen tekrar deneyin.',
        );
      }
    } catch (e) {
      if (mounted) {
        _message(
          SafeUserError.messageFor(
            e,
            fallback: SafeUserError.generalActionFailure,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _message(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Vergi ve Ödeme Bilgileri',
      ),
      body: _busy
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: EdgeInsets.all(20.w),
                children: [
                  const PrivacyAssuranceCard(paymentDetails: true),
                  SizedBox(height: 14.h),
                  Text(
                    'Durum: ${financeStatusLabel(_reviewStatus)}',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  if (_hasSavedProfile) ...[
                    SizedBox(height: 12.h),
                    Container(
                      width: double.infinity,
                      padding: EdgeInsets.all(14.w),
                      decoration: BoxDecoration(
                        color: AppTheme.surfaceOlive,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: AppTheme.secondaryGrey.withValues(alpha: 0.3),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Sistemde kayıtlı IBAN',
                            style: TextStyle(
                              color: AppTheme.secondaryGrey,
                              fontSize: 12,
                            ),
                          ),
                          SizedBox(height: 4.h),
                          Text(
                            _profile?.ibanMasked ?? 'Kayıt yok',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                            ),
                          ),
                          if (_profile?.ibanBank != null) ...[
                            SizedBox(height: 4.h),
                            Text(
                              'Banka: ${_profile!.ibanBank}',
                              style: TextStyle(
                                color: AppTheme.secondaryGrey,
                                fontSize: 13,
                              ),
                            ),
                          ],
                          SizedBox(height: 8.h),
                          _holderMatchLine(_profile),
                        ],
                      ),
                    ),
                  ],
                  SizedBox(height: 16.h),
                  DropdownButtonFormField<String>(
                    initialValue: _type,
                    dropdownColor: AppTheme.surfaceOlive,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Yasal statü'),
                    items: _types.entries
                        .map(
                          (e) => DropdownMenuItem(
                            value: e.key,
                            child: Text(e.value),
                          ),
                        )
                        .toList(),
                    onChanged: (value) => setState(() => _type = value!),
                  ),
                  SizedBox(height: 16.h),
                  ..._fields.map((field) {
                    final masked = _maskedValueFor(field);
                    return Padding(
                      padding: EdgeInsets.only(bottom: 12.h),
                      child: TextFormField(
                        controller: _controllers[field],
                        style: TextStyle(color: AppTheme.textCream),
                        decoration: InputDecoration(
                          labelText: _labels[field],
                          helperText: masked != null
                              ? 'Kayıtlı: $masked — değiştirmek için yeni değer girin'
                              : null,
                          helperMaxLines: 2,
                        ),
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                            ? 'Bu alan zorunludur'
                            : null,
                      ),
                    );
                  }),
                  if (_type == 'PERSONAL_NON_TAXPAYER') ...[
                    CheckboxListTile(
                      value: _declaration,
                      onChanged: (v) =>
                          setState(() => _declaration = v == true),
                      title: const Text(
                        'Vergi mükellefiyeti beyanım doğrudur.',
                      ),
                    ),
                    CheckboxListTile(
                      value: _consent,
                      onChanged: (v) => setState(() => _consent = v == true),
                      title: const Text(
                        'Muhasebe incelemesi ve gider pusulası sürecini onaylıyorum.',
                      ),
                    ),
                  ],
                  ElevatedButton(
                    onPressed: _busy ? null : _save,
                    child: const Text('Güvenli incelemeye gönder'),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton(
                    onPressed: _busy ? null : _ensureSandboxSubMerchant,
                    child: const Text('Ödeme hesabımı hazırla'),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Bu bilgiler yalnızca yetkili sunucu işlemleriyle saklanır. Onay tamamlanmadan ödeme uygunluğu verilmez.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                ],
              ),
            ),
    );
  }
}
