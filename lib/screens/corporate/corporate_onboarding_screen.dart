import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_core/firebase_core.dart';

import '../../core/corporate/organization_roles.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../services/organization_service.dart';
import '../../utils/feedback_utils.dart';

/// 8-step corporate onboarding — creates org + first site via Cloud Function.
class CorporateOnboardingScreen extends ConsumerStatefulWidget {
  const CorporateOnboardingScreen({super.key, this.onCompleted});

  final ValueChanged<CreateOrganizationResult>? onCompleted;

  @override
  ConsumerState<CorporateOnboardingScreen> createState() =>
      _CorporateOnboardingScreenState();
}

class _CorporateOnboardingScreenState
    extends ConsumerState<CorporateOnboardingScreen> {
  final _page = PageController();
  int _step = 0;
  bool _busy = false;

  String _orgType = OrganizationTypes.company;
  final _displayName = TextEditingController();
  final _legalName = TextEditingController();
  final _taxNumber = TextEditingController();
  final _taxOffice = TextEditingController();
  final _invoiceEmail = TextEditingController();
  final _invoiceAddress = TextEditingController();
  final _branchName = TextEditingController();
  final _branchCity = TextEditingController();
  final _branchDistrict = TextEditingController();
  final _branchAddress = TextEditingController();
  final _buildingName = TextEditingController();
  final _blockCode = TextEditingController();
  final _locationName = TextEditingController();
  final _locationFloor = TextEditingController();
  final _locationUnit = TextEditingController();

  static const _titles = [
    'Kurum tipi',
    'Kurum adı',
    'Fatura bilgileri',
    'Yetkili kullanıcı',
    'İlk şube / tesis',
    'İlk hizmet konumu',
    'Üyelik onayı',
    'Çalışma alanı',
  ];

  @override
  void dispose() {
    _page.dispose();
    _displayName.dispose();
    _legalName.dispose();
    _taxNumber.dispose();
    _taxOffice.dispose();
    _invoiceEmail.dispose();
    _invoiceAddress.dispose();
    _branchName.dispose();
    _branchCity.dispose();
    _branchDistrict.dispose();
    _branchAddress.dispose();
    _buildingName.dispose();
    _blockCode.dispose();
    _locationName.dispose();
    _locationFloor.dispose();
    _locationUnit.dispose();
    super.dispose();
  }

  Future<void> _next() async {
    if (_step < _titles.length - 1) {
      if (!_validateCurrent()) return;
      setState(() => _step += 1);
      await _page.nextPage(
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
      );
      return;
    }
    await _submit();
  }

  bool _validateCurrent() {
    String? error;
    switch (_step) {
      case 1:
        if (_displayName.text.trim().isEmpty) {
          error = 'Görünen kurum adı zorunlu';
        }
        break;
      case 4:
        if (_branchName.text.trim().isEmpty) {
          error = 'Şube / tesis adı zorunlu';
        }
        break;
      case 5:
        if (_locationName.text.trim().isEmpty) {
          error = 'Hizmet konumu adı zorunlu';
        }
        break;
    }
    if (error != null) {
      showThemedSnackBar(context, error, type: FeedbackType.warning);
      return false;
    }
    return true;
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final result = await OrganizationService().createOrganization(
        CreateOrganizationInput(
          organizationType: _orgType,
          displayName: _displayName.text.trim(),
          legalName: _legalName.text.trim().isEmpty
              ? _displayName.text.trim()
              : _legalName.text.trim(),
          taxNumber: _taxNumber.text.trim().isEmpty
              ? null
              : _taxNumber.text.trim(),
          taxOffice: _taxOffice.text.trim().isEmpty
              ? null
              : _taxOffice.text.trim(),
          invoiceEmail: _invoiceEmail.text.trim().isEmpty
              ? null
              : _invoiceEmail.text.trim(),
          invoiceAddress: _invoiceAddress.text.trim().isEmpty
              ? null
              : _invoiceAddress.text.trim(),
          branchName: _branchName.text.trim(),
          branchCity: _branchCity.text.trim().isEmpty
              ? null
              : _branchCity.text.trim(),
          branchDistrict: _branchDistrict.text.trim().isEmpty
              ? null
              : _branchDistrict.text.trim(),
          branchAddressLine: _branchAddress.text.trim().isEmpty
              ? null
              : _branchAddress.text.trim(),
          buildingName: _buildingName.text.trim().isEmpty
              ? null
              : _buildingName.text.trim(),
          blockCode: _blockCode.text.trim().isEmpty
              ? null
              : _blockCode.text.trim(),
          serviceLocationName: _locationName.text.trim(),
          serviceLocationFloor: _locationFloor.text.trim().isEmpty
              ? null
              : _locationFloor.text.trim(),
          serviceLocationUnit: _locationUnit.text.trim().isEmpty
              ? null
              : _locationUnit.text.trim(),
        ),
      );
      if (!mounted) return;
      widget.onCompleted?.call(result);
      showThemedSnackBar(
        context,
        'Kurum oluşturuldu. Kurumsal çalışma alanı açılıyor.',
        type: FeedbackType.success,
      );
      Navigator.of(context).maybePop(result);
    } catch (e) {
      if (!mounted) return;
      final message = e is FirebaseException
          ? (e.message ?? 'Kurum oluşturulamadı. Lütfen tekrar deneyin.')
          : e.toString().replaceFirst('Exception: ', '');
      showThemedSnackBar(context, message, type: FeedbackType.error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    final primaryName =
        (user?.publicDisplayName ?? user?.displayName ?? user?.email ?? '')
            .trim();

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.corporate,
        title: _titles[_step],
      ),
      body: Column(
        children: [
          LinearProgressIndicator(
            value: (_step + 1) / _titles.length,
            color: AppTheme.accentMustard,
            backgroundColor: AppTheme.surfaceOlive,
          ),
          Expanded(
            child: PageView(
              controller: _page,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                _typeStep(),
                _namedFields(
                  children: [
                    _field(_displayName, 'Görünen ad *'),
                    _field(_legalName, 'Yasal unvan (opsiyonel)'),
                  ],
                ),
                _namedFields(
                  children: [
                    _field(_taxNumber, 'Vergi no'),
                    _field(_taxOffice, 'Vergi dairesi'),
                    _field(_invoiceEmail, 'Fatura e-posta'),
                    _field(_invoiceAddress, 'Fatura adresi', maxLines: 2),
                    Text(
                      'Resmi e-Fatura entegrasyonu yakında; şimdilik Cleanza tarafından düzenlenen dahili fatura kaydı kullanılır.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
                _namedFields(
                  children: [
                    Text(
                      'Birincil yetkili: ${primaryName.isEmpty ? 'Oturum açmış kullanıcı' : primaryName}',
                      style: const TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Rol: ${OrganizationRoles.labelTr(OrganizationRoles.organizationOwner)}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                      ),
                    ),
                  ],
                ),
                _namedFields(
                  children: [
                    _field(_branchName, 'Şube / tesis adı *'),
                    _field(_branchCity, 'Şehir'),
                    _field(_branchDistrict, 'İlçe'),
                    _field(_branchAddress, 'Adres satırı', maxLines: 2),
                    _field(_buildingName, 'Bina / blok (opsiyonel)'),
                    _field(_blockCode, 'Blok kodu (opsiyonel)'),
                  ],
                ),
                _namedFields(
                  children: [
                    _field(_locationName, 'Hizmet konumu adı *'),
                    _field(_locationFloor, 'Kat'),
                    _field(_locationUnit, 'Birim / daire'),
                  ],
                ),
                _namedFields(
                  children: [
                    Text(
                      'Kurum sahibi olarak üye olacaksınız. Aynı Firebase hesabı ile birden fazla kuruma üye olabilirsiniz.',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.85),
                        height: 1.4,
                      ),
                    ),
                  ],
                ),
                _namedFields(
                  children: [
                    const Text(
                      'Onayladığınızda kurum kaydı oluşturulur ve kurumsal kabuk açılır.',
                      style: TextStyle(color: AppTheme.textCream, height: 1.4),
                    ),
                  ],
                ),
              ],
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  if (_step > 0)
                    TextButton(
                      onPressed: _busy
                          ? null
                          : () async {
                              setState(() => _step -= 1);
                              await _page.previousPage(
                                duration: const Duration(milliseconds: 250),
                                curve: Curves.easeOut,
                              );
                            },
                      child: const Text('Geri'),
                    ),
                  const Spacer(),
                  FilledButton(
                    onPressed: _busy ? null : _next,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: Colors.black,
                    ),
                    child: _busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : Text(
                            _step == _titles.length - 1
                                ? 'Kurumu oluştur'
                                : 'Devam',
                          ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _typeStep() {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: OrganizationTypes.all.map((t) {
        final selected = _orgType == t;
        return ListTile(
          leading: Icon(
            selected ? Icons.radio_button_checked : Icons.radio_button_off,
            color: AppTheme.accentMustard,
          ),
          title: Text(
            OrganizationTypes.labelTr(t),
            style: const TextStyle(color: AppTheme.textCream),
          ),
          selected: selected,
          onTap: () => setState(() => _orgType = t),
        );
      }).toList(),
    );
  }

  Widget _namedFields({required List<Widget> children}) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) const SizedBox(height: 12),
          children[i],
        ],
      ],
    );
  }

  Widget _field(TextEditingController c, String label, {int maxLines = 1}) {
    return TextField(
      controller: c,
      maxLines: maxLines,
      style: const TextStyle(color: AppTheme.textCream),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(
            color: AppTheme.textCream.withValues(alpha: 0.35),
          ),
        ),
        focusedBorder: const OutlineInputBorder(
          borderSide: BorderSide(color: AppTheme.accentMustard),
        ),
      ),
    );
  }
}
