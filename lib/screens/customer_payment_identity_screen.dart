import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/shell/workspace_destinations.dart';
import '../core/theme/app_theme.dart';
import '../services/firestore_service.dart';
import '../utils/turkish_cities.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

/// KYC/billing identity iyzico_checkout.ts requires before it will
/// initialize a real payment (fullName, identityNumber, verifiedAddress,
/// city on users/{uid}) — collected here instead of by an admin stopgap.
/// Reached from PaymentService when checkout fails with
/// CUSTOMER_KYC_REQUIRED; pops `true` on success so the caller can prompt
/// the customer to retry payment.
///
/// A product + install order is paid without a TC Kimlik No (owner,
/// 2026-12-13): with [forProductOrder] the number is neither asked nor sent,
/// and the server accepts the rest. Service payments still need it.
class CustomerPaymentIdentityScreen extends StatefulWidget {
  const CustomerPaymentIdentityScreen({super.key, this.forProductOrder = false});

  final bool forProductOrder;

  /// Which of the iyzico buyer fields are still missing on `users/{uid}`
  /// (names match what iyzico_checkout.ts requires).
  static Set<String> missingFields(
    Map<String, dynamic> user, {
    bool forProductOrder = false,
  }) {
    bool has(String key) => (user[key]?.toString().trim() ?? '').isNotEmpty;
    final nameWords = (user['fullName']?.toString().trim() ?? '')
        .split(RegExp(r'\s+'))
        .where((w) => w.isNotEmpty)
        .length;
    return {
      if (nameWords < 2) 'name',
      // The number itself is stored privately server-side; the user document
      // only carries the non-sensitive hasPaymentIdentity flag (a legacy
      // identityNumber is migrated away on the next checkout).
      if (!forProductOrder &&
          !has('identityNumber') &&
          user['hasPaymentIdentity'] != true)
        'identityNumber',
      if (!has('city')) 'city',
      if (!has('verifiedAddress')) 'address',
    };
  }

  /// Gate used before any checkout: true when the buyer data is complete
  /// already, or the customer just completed it on this screen. Asks only for
  /// what is missing, once; false when they backed out.
  static Future<bool> ensureComplete(
    BuildContext context, {
    bool forProductOrder = false,
  }) async {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return true;
    Map<String, dynamic> user;
    try {
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .doc(uid)
          .get();
      user = snap.data() ?? const {};
    } catch (_) {
      // Cannot tell - let the server decide (it reports the missing field).
      return true;
    }
    if (missingFields(user, forProductOrder: forProductOrder).isEmpty) {
      return true;
    }
    if (!context.mounted) return false;
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) =>
            CustomerPaymentIdentityScreen(forProductOrder: forProductOrder),
      ),
    );
    return saved == true;
  }

  @override
  State<CustomerPaymentIdentityScreen> createState() =>
      _CustomerPaymentIdentityScreenState();
}

class _CustomerPaymentIdentityScreenState
    extends State<CustomerPaymentIdentityScreen> {
  final _formKey = GlobalKey<FormState>();
  final _firstNameController = TextEditingController();
  final _lastNameController = TextEditingController();
  final _identityNumberController = TextEditingController();
  final _addressController = TextEditingController();
  late final _service = FirestoreService();

  String? _city;
  bool _busy = false;
  bool _loading = true;
  late Set<String> _missing;

  @override
  void initState() {
    super.initState();
    // Until the account is read, ask for everything this payment needs.
    _missing = CustomerPaymentIdentityScreen.missingFields(
      const {},
      forProductOrder: widget.forProductOrder,
    );
    _loadExisting();
  }

  Future<void> _loadExisting() async {
    try {
      final uid = FirebaseAuth.instance.currentUser?.uid;
      if (uid != null) {
        final snap = await FirebaseFirestore.instance
            .collection('users')
            .doc(uid)
            .get();
        final user = snap.data() ?? const <String, dynamic>{};
        _missing = CustomerPaymentIdentityScreen.missingFields(
          user,
          forProductOrder: widget.forProductOrder,
        );
        final city = user['city']?.toString().trim();
        if (city != null &&
            TurkishCities.citiesWithDistricts.containsKey(city)) {
          _city = city;
        }
      }
    } catch (_) {
      // Keep asking for everything when the account cannot be read.
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  void dispose() {
    _firstNameController.dispose();
    _lastNameController.dispose();
    _identityNumberController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  InputDecoration _decoration(String label) {
    return InputDecoration(
      labelText: label,
      labelStyle: TextStyle(color: AppTheme.secondaryGrey),
      filled: true,
      fillColor: AppTheme.surfaceOlive,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: BorderSide.none,
      ),
    );
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_missing.contains('city') && _city == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Şehir seçin.')));
      return;
    }
    setState(() => _busy = true);
    try {
      await _service.setMyPaymentIdentity(
        firstName: _missing.contains('name') ? _firstNameController.text : null,
        lastName: _missing.contains('name') ? _lastNameController.text : null,
        identityNumber: _missing.contains('identityNumber')
            ? _identityNumberController.text
            : null,
        verifiedAddress: _missing.contains('address')
            ? _addressController.text
            : null,
        city: _missing.contains('city') ? _city : null,
        forProductOrder: widget.forProductOrder,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Teşekkürler, bilgileriniz kaydedildi.')),
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Kaydedilemedi: ${_readableError(e)}')),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _readableError(Object e) {
    final text = e.toString();
    final marker = 'message:';
    final idx = text.indexOf(marker);
    if (idx == -1) return text;
    return text.substring(idx + marker.length).trim();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Ödeme Kimlik Bilgileri',
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: EdgeInsets.all(20.w),
                children: [
                  Text(
                    'Ödemeden önce bir kereliğine',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    'Kartla ödeme yasal olarak kimlik ve fatura bilgisi '
                    'gerektirir. Sadece eksik '
                    '${_missing.length == 1 ? 'bilgiyi' : 'bilgileri'} '
                    'soruyoruz; bir daha sormayacağız. Bilgileriniz yalnızca '
                    'ödeme kuruluşu iyzico ile paylaşılır, ustaya gösterilmez.',
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 13,
                    ),
                  ),
                  SizedBox(height: 20.h),
                  if (_missing.contains('name')) ...[
                    TextFormField(
                      controller: _firstNameController,
                      style: TextStyle(color: AppTheme.textCream),
                      decoration: _decoration('Ad'),
                      textCapitalization: TextCapitalization.words,
                      validator: (v) => (v == null || v.trim().isEmpty)
                          ? 'Ad zorunludur.'
                          : null,
                    ),
                    SizedBox(height: 12.h),
                    TextFormField(
                      controller: _lastNameController,
                      style: TextStyle(color: AppTheme.textCream),
                      decoration: _decoration('Soyad'),
                      textCapitalization: TextCapitalization.words,
                      validator: (v) => (v == null || v.trim().isEmpty)
                          ? 'Soyad zorunludur.'
                          : null,
                    ),
                    SizedBox(height: 12.h),
                  ],
                  if (_missing.contains('identityNumber')) ...[
                    TextFormField(
                      controller: _identityNumberController,
                      style: TextStyle(color: AppTheme.textCream),
                      decoration: _decoration('TC Kimlik No'),
                      keyboardType: TextInputType.number,
                      inputFormatters: [
                        FilteringTextInputFormatter.digitsOnly,
                        LengthLimitingTextInputFormatter(11),
                      ],
                      validator: (v) {
                        final value = (v ?? '').trim();
                        if (value.isEmpty) return 'TC Kimlik No zorunludur.';
                        if (value.length != 11) return '11 haneli olmalıdır.';
                        return null;
                      },
                    ),
                    SizedBox(height: 12.h),
                  ],
                  if (_missing.contains('city')) ...[
                    DropdownButtonFormField<String>(
                      initialValue: _city,
                      decoration: _decoration('Şehir'),
                      dropdownColor: AppTheme.surfaceOlive,
                      style: TextStyle(color: AppTheme.textCream),
                      items: TurkishCities.citiesWithDistricts.keys
                          .map(
                            (c) => DropdownMenuItem(value: c, child: Text(c)),
                          )
                          .toList(),
                      onChanged: (v) => setState(() => _city = v),
                      validator: (v) => v == null ? 'Şehir seçin.' : null,
                    ),
                    SizedBox(height: 12.h),
                  ],
                  if (_missing.contains('address')) ...[
                    TextFormField(
                      controller: _addressController,
                      style: TextStyle(color: AppTheme.textCream),
                      decoration: _decoration('Fatura adresi (açık adres)'),
                      minLines: 2,
                      maxLines: 4,
                      validator: (v) {
                        final value = (v ?? '').trim();
                        if (value.isEmpty) return 'Fatura adresi zorunludur.';
                        if (value.length < 10) return 'Lütfen tam adres girin.';
                        return null;
                      },
                    ),
                    SizedBox(height: 12.h),
                  ],
                  SizedBox(height: 12.h),
                  FilledButton(
                    onPressed: _busy ? null : _save,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.primaryOlive,
                      padding: EdgeInsets.symmetric(vertical: 14.h),
                    ),
                    child: _busy
                        ? const SizedBox(
                            height: 18,
                            width: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text(
                            'Kaydet ve Ödemeye Geç',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                  ),
                ],
              ),
            ),
    );
  }
}
