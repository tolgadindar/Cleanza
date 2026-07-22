import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/theme/app_theme.dart';
import '../services/provider_finance_service.dart';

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
  String _type = 'LIMITED_OR_JOINT_STOCK_COMPANY';
  String _reviewStatus = 'draft';
  bool _declaration = false;
  bool _consent = false;
  bool _busy = true;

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
        if (_types.containsKey(profile.legalStatus)) {
          _type = profile.legalStatus!;
        }
        _reviewStatus = profile.reviewStatus;
        _busy = false;
      });
    } catch (_) {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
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
      setState(() => _reviewStatus = result.reviewStatus);
      _message('Bilgiler güvenli incelemeye gönderildi.');
    } catch (_) {
      _message('Bilgiler kaydedilemedi. Lütfen tekrar deneyin.');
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
              ? 'Sandbox ödeme hesabı hazır.'
              : 'Sandbox ödeme hesabı hazırlanamadı.',
        );
      }
    } catch (_) {
      if (mounted) {
        _message('Sandbox ödeme hesabı hazırlanamadı. Lütfen tekrar deneyin.');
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
      appBar: AppBar(title: const Text('Vergi ve Ödeme Bilgileri')),
      body: _busy
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: EdgeInsets.all(20.w),
                children: [
                  Text(
                    'Durum: $_reviewStatus',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  SizedBox(height: 16.h),
                  DropdownButtonFormField<String>(
                    initialValue: _type,
                    dropdownColor: AppTheme.surfaceOlive,
                    style: const TextStyle(color: AppTheme.textCream),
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
                  ..._fields.map(
                    (field) => Padding(
                      padding: EdgeInsets.only(bottom: 12.h),
                      child: TextFormField(
                        controller: _controllers[field],
                        obscureText:
                            field == 'taxNumber' ||
                            field == 'identityNumber' ||
                            field == 'iban',
                        style: const TextStyle(color: AppTheme.textCream),
                        decoration: InputDecoration(labelText: _labels[field]),
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                            ? 'Bu alan zorunludur'
                            : null,
                      ),
                    ),
                  ),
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
                    child: const Text('Sandbox ödeme hesabını hazırla'),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Bu bilgiler yalnızca yetkili sunucu işlemleriyle saklanır. Onay tamamlanmadan ödeme uygunluğu verilmez.',
                    style: TextStyle(color: AppTheme.textCream),
                  ),
                ],
              ),
            ),
    );
  }
}
