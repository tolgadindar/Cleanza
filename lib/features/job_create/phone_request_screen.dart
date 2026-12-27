import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/locality/locality_service.dart';
import '../../core/routing/app_routes.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/guide/category_picker_sheet.dart';
import 'job_intake_wizard_screen.dart';
import 'services/phone_request_service.dart';

/// `#/phone-request`: opened by the personal SMS link after Elif's call
/// (web/t.html). Shows what the customer said on the phone and opens the normal
/// request form filled with it. The form itself asks for the SMS code, opens the
/// membership and takes the contract approvals, as for every other customer.
class PhoneRequestScreen extends StatefulWidget {
  const PhoneRequestScreen({super.key, this.service});

  /// Test seam.
  final PhoneRequestService? service;

  @override
  State<PhoneRequestScreen> createState() => _PhoneRequestScreenState();
}

enum _View { loading, ready, used, invalid, offline }

class _PhoneRequestScreenState extends State<PhoneRequestScreen> {
  late final PhoneRequestService _service =
      widget.service ?? PhoneRequestService();
  final _title = TextEditingController();
  final _taxOffice = TextEditingController();
  final _taxNumber = TextEditingController();
  _View _view = _View.loading;
  PhoneRequest? _request;
  String _token = '';
  String? _city;
  String? _district;
  String? _neighborhood;
  bool _firm = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_open());
  }

  @override
  void dispose() {
    _title.dispose();
    _taxOffice.dispose();
    _taxNumber.dispose();
    super.dispose();
  }

  Future<void> _open() async {
    setState(() => _view = _View.loading);
    var view = _View.offline;
    try {
      final token = await _service.readToken();
      if (token == null || token.isEmpty) {
        view = _View.invalid;
      } else if (await _service.resumeAttach(token)) {
        view = _View.used;
      } else {
        _token = token;
        final request = await _service.open(token);
        await _service.dropOtherDraft(request.requestKey);
        await LocalityService.ensureLoaded();
        _request = request;
        _matchPlace(request);
        view = request.used ? _View.used : _View.ready;
      }
    } on FirebaseFunctionsException catch (e) {
      if (e.code == 'failed-precondition') {
        view = _View.invalid;
        await _service.forgetToken();
      }
    } catch (e) {
      debugPrint('[PhoneRequest] open failed: $e');
    }
    if (mounted) setState(() => _view = view);
  }

  /// Names heard on the phone go into the form only when the official list has
  /// them; anything else is left for the customer to pick.
  void _matchPlace(PhoneRequest request) {
    final city = LocalityService.normalizeCity(request.city);
    final district = LocalityService.normalizeDistrict(city, request.district);
    if (city == null || district == null) return;
    _city = city;
    _district = district;
    _neighborhood = LocalityService.normalizeNeighborhood(
      city: city,
      district: district,
      neighborhood: request.neighborhood,
    );
  }

  Future<void> _continue() async {
    final invoice = _firm
        ? FirmInvoice(
            title: _title.text,
            taxOffice: _taxOffice.text,
            taxNumber: _taxNumber.text,
          )
        : null;
    final error = invoice?.error;
    setState(() => _error = error);
    if (error != null) return;
    final request = _request!;
    final category = request.service.isNotEmpty
        ? request.service
        : await CategoryPickerSheet.show(context);
    if (category == null || !mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => JobIntakeWizardScreen(
          categoryName: category,
          initialDescription: request.description,
          initialCity: _city,
          initialDistrict: _district,
          initialNeighborhood: _neighborhood,
          onPublished: (jobId) {
            unawaited(
              _service.attach(token: _token, jobId: jobId, invoice: invoice),
            );
            if (mounted) setState(() => _view = _View.used);
          },
        ),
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
              child: switch (_view) {
                _View.loading => Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
                _View.ready => _readyBody(),
                _View.used => _messageBody(
                  title: 'Talebiniz gönderildi',
                  text: 'Teklifleri ve işinizin durumunu hesabınızda görürsünüz.',
                  button: 'Talebimi aç',
                  onPressed: () => _replace(AppRoutes.customerHomeRoute),
                ),
                _View.invalid => _messageBody(
                  title: 'Bu bağlantı çalışmıyor',
                  text:
                      'Süresi dolmuş olabilir. Yeni talep açabilir ya da '
                      "WhatsApp'tan yazabilirsiniz: 0544 199 50 35",
                  button: 'Yeni talep aç',
                  onPressed: () => _replace(AppRoutes.guestJobStartRoute),
                ),
                _View.offline => _messageBody(
                  title: 'Bağlantı kurulamadı',
                  text: 'İnternetinizi kontrol edip tekrar deneyin.',
                  button: 'Tekrar dene',
                  onPressed: _open,
                ),
              },
            ),
          ),
        ),
      ),
    );
  }

  void _replace(String route) =>
      Navigator.of(context).pushReplacementNamed(route);

  TextStyle _text(double size, {FontWeight? weight, double alpha = 1}) =>
      TextStyle(
        color: AppTheme.textCream.withValues(alpha: alpha),
        fontSize: size,
        fontWeight: weight,
        height: 1.4,
      );

  Widget _button(String label, VoidCallback onPressed) => SizedBox(
    height: 58,
    child: ElevatedButton(
      key: const Key('phone_request_continue'),
      onPressed: onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: AppTheme.accentMustard,
        foregroundColor: AppTheme.backgroundOlive,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      child: Text(
        label,
        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
      ),
    ),
  );

  Widget _messageBody({
    required String title,
    required String text,
    required String button,
    required VoidCallback onPressed,
  }) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        title,
        textAlign: TextAlign.center,
        style: _text(24, weight: FontWeight.w800),
      ),
      const SizedBox(height: 12),
      Text(text, textAlign: TextAlign.center, style: _text(16, alpha: 0.8)),
      const SizedBox(height: 24),
      _button(button, onPressed),
    ],
  );

  Widget _readyBody() {
    final request = _request!;
    final place = [_neighborhood, _district, _city].whereType<String>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Telefonda söyledikleriniz',
          textAlign: TextAlign.center,
          style: _text(24, weight: FontWeight.w800),
        ),
        const SizedBox(height: 16),
        _row('Hizmet', request.service),
        _row('Yer', place.join(', ')),
        _row('Sorun', request.problem),
        _row('Zaman', request.when),
        const SizedBox(height: 8),
        Text(
          'Sıradaki adımlarda açık adresinizi ve en az 1 fotoğraf eklemeniz '
          'gerekir. Buradaki bilgileri de düzeltebilirsiniz.',
          style: _text(15, alpha: 0.8),
        ),
        const SizedBox(height: 12),
        CheckboxListTile(
          key: const Key('phone_request_firm'),
          value: _firm,
          onChanged: (value) => setState(() {
            _firm = value ?? false;
            _error = null;
          }),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          activeColor: AppTheme.accentMustard,
          checkColor: AppTheme.backgroundOlive,
          title: Text('Firma adına fatura istiyorum', style: _text(16)),
        ),
        if (_firm) ...[
          _field('phone_request_firm_title', _title, 'Firma unvanı'),
          _field('phone_request_tax_office', _taxOffice, 'Vergi dairesi'),
          _field(
            'phone_request_tax_number',
            _taxNumber,
            'Vergi numarası (10 hane)',
            digits: true,
          ),
        ],
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              _error!,
              style: const TextStyle(color: Color(0xFFE57373), fontSize: 14),
            ),
          ),
        const SizedBox(height: 12),
        _button('Devam et', _continue),
        const SizedBox(height: 14),
        Text(
          'Sonunda telefonunuza SMS kodu gelir. Kodu girince Cleanza üyeliğiniz '
          'açılır, sözleşmeleri onaylayınca talebiniz ustalara gider.',
          textAlign: TextAlign.center,
          style: _text(13, alpha: 0.75),
        ),
        Wrap(
          alignment: WrapAlignment.center,
          children: [
            _legalLink('Üyelik koşulları', AppRoutes.legalPlatformTermsRoute),
            _legalLink('KVKK Aydınlatma Metni', AppRoutes.legalKvkkRoute),
          ],
        ),
      ],
    );
  }

  Widget _row(String label, String value) => value.isEmpty
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 80,
                child: Text(label, style: _text(15, alpha: 0.65)),
              ),
              Expanded(
                child: Text(value, style: _text(16, weight: FontWeight.w600)),
              ),
            ],
          ),
        );

  Widget _field(
    String key,
    TextEditingController controller,
    String label, {
    bool digits = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: TextField(
      key: Key(key),
      controller: controller,
      keyboardType: digits ? TextInputType.number : null,
      inputFormatters: [
        if (digits) FilteringTextInputFormatter.digitsOnly,
        LengthLimitingTextInputFormatter(digits ? 10 : 160),
      ],
      style: _text(16),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: _text(15, alpha: 0.65),
        filled: true,
        fillColor: AppTheme.surfaceOlive,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
  );

  Widget _legalLink(String label, String route) => TextButton(
    onPressed: () => Navigator.of(context).pushNamed(route),
    child: Text(
      label,
      style: TextStyle(color: AppTheme.accentMustard, fontSize: 13),
    ),
  );
}
