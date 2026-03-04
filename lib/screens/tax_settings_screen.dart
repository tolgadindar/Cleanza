import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../core/theme/app_theme.dart';
import 'package:cloud_functions/cloud_functions.dart';

class TaxSettingsScreen extends ConsumerStatefulWidget {
  const TaxSettingsScreen({super.key});

  @override
  ConsumerState<TaxSettingsScreen> createState() => _TaxSettingsScreenState();
}

class _TaxSettingsScreenState extends ConsumerState<TaxSettingsScreen> {
  // Varsayılan: Usta vergi mükellefi DEĞİL (En güvenli mod)
  bool _isTaxPayer = false;
  bool _isSubmitting = false;
  final _companyNameController = TextEditingController();
  final _taxNumberController = TextEditingController();
  final _taxOfficeController = TextEditingController();
  final _identityController = TextEditingController();
  final _ibanController = TextEditingController();

  @override
  void initState() {
    super.initState();
    // Kullanıcı bilgilerini doldur
    Future.microtask(() {
      final user = ref.read(currentUserModelProvider).value;
      if (user != null) {
        setState(() {
          _isTaxPayer = user.isTaxPayer ?? false;
          _companyNameController.text = user.companyName ?? '';
          _taxNumberController.text = user.taxNumber ?? '';
          _taxOfficeController.text = user.taxOffice ?? '';
          _identityController.text = user.identityNumber ?? '';
          _ibanController.text = user.iban ?? '';
        });
      }
    });
  }

  @override
  void dispose() {
    _companyNameController.dispose();
    _taxNumberController.dispose();
    _taxOfficeController.dispose();
    _identityController.dispose();
    _ibanController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text("Vergi ve Ödeme Bilgileri", style: TextStyle(color: AppTheme.textCream)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppTheme.textCream),
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.all(20.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 1. UYARI KUTUSU
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.info_outline, color: AppTheme.accentMustard),
                  SizedBox(width: 12.w),
                  const Expanded(
                    child: Text(
                      "Ödemelerinizi eksiksiz alabilmek için yasal bilgilerinizi doldurmanız zorunludur.",
                      style: TextStyle(fontSize: 13, color: AppTheme.textCream),
                    ),
                  ),
                ],
              ),
            ),
            
            SizedBox(height: 30.h),

            // 2. VERGİ MÜKELLEFİYETİ SORUSU (KRİTİK ALAN)
            const Text("Vergi Durumu", style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppTheme.textCream)),
            SizedBox(height: 10.h),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              activeColor: AppTheme.accentMustard,
              title: const Text("Vergi Mükellefiyim (Şirketim Var)", style: TextStyle(color: AppTheme.textCream)),
              subtitle: Text(
                _isTaxPayer 
                  ? "Fatura keseceğim. (Stopaj Kesilmez)" 
                  : "Şirketim yok. (Gider Pusulası ile %20 Stopaj kesilir)",
                style: TextStyle(color: _isTaxPayer ? Colors.green : Colors.orange, fontWeight: FontWeight.bold),
              ),
              value: _isTaxPayer,
              onChanged: (val) {
                setState(() => _isTaxPayer = val);
              },
            ),

            const Divider(height: 40),

            // 3. DİNAMİK FORMLAR
            if (_isTaxPayer) ...[
              // Şirketi Olanlar İçin
              _buildTextField("Şirket Ünvanı", "Örn: Yılmaz Tesisat Ltd. Şti.", controller: _companyNameController),
              SizedBox(height: 16.h),
              _buildTextField("Vergi Numarası", "10 haneli vergi no", controller: _taxNumberController, keyboardType: TextInputType.number),
              SizedBox(height: 16.h),
              _buildTextField("Vergi Dairesi", "Örn: Karşıyaka VD", controller: _taxOfficeController),
            ] else ...[
              // Şirketi Olmayanlar İçin (Stopajlı)
              _buildTextField("Ad Soyad", "Kimlikteki gibi", controller: _companyNameController),
              SizedBox(height: 16.h),
              _buildTextField("T.C. Kimlik No", "11 haneli TCKN", controller: _identityController, keyboardType: TextInputType.number),
              SizedBox(height: 8.h),
              Text(
                "* Gider pusulası düzenlenebilmesi için TCKN zorunludur.",
                style: TextStyle(color: Colors.grey.shade600, fontSize: 12),
              ),
            ],

            const Divider(height: 40),

            // 4. IBAN BİLGİSİ
            const Text("Banka Bilgileri", style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            SizedBox(height: 16.h),
            _buildTextField("IBAN", "TR00 0000 0000 0000 0000 0000 00", controller: _ibanController),
            SizedBox(height: 8.h),
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: Colors.orange.withOpacity(0.1),
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: Colors.orange.withOpacity(0.3)),
              ),
              child: Row(
                children: [
                  Icon(Icons.warning_amber_rounded, color: Colors.orange.shade700, size: 20),
                  SizedBox(width: 8.w),
                  const Expanded(
                    child: Text(
                      "IBAN, kendi adınıza kayıtlı hesap olmalıdır. Başkası adına hesaba ödeme yapılamaz.",
                      style: TextStyle(fontSize: 12, color: AppTheme.textCream),
                    ),
                  ),
                ],
              ),
            ),

            SizedBox(height: 40.h),

            // KAYDET BUTONU
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: _isSubmitting ? null : () async {
                  final current = FirebaseAuth.instance.currentUser;
                  if (current == null) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text("Giriş yapmalısınız")),
                    );
                    return;
                  }

                  setState(() => _isSubmitting = true);

                  try {
                    final user = ref.read(currentUserModelProvider).value;
                    if (user == null) {
                      throw Exception("Kullanıcı bilgisi alınamadı");
                    }

                    // 1. Verileri Hazırla
                    final bool isTaxPayer = _isTaxPayer;
                    final String? companyName = isTaxPayer ? _companyNameController.text.trim() : null;
                    final String? taxNumber = isTaxPayer ? _taxNumberController.text.trim() : null;
                    final String? taxOffice = isTaxPayer ? _taxOfficeController.text.trim() : null;
                    final String? identityNumber = isTaxPayer ? null : _identityController.text.trim();
                    final String? iban = _ibanController.text.trim();

                    if (iban == null || iban.isEmpty) {
                      throw Exception("IBAN zorunludur.");
                    }
                    
                    // IBAN Validation: TR ile başlamalı ve 26 karakter olmalı
                    final cleanIban = iban.replaceAll(' ', '').toUpperCase();
                    if (!cleanIban.startsWith('TR')) {
                      throw Exception("IBAN 'TR' ile başlamalıdır.");
                    }
                    if (cleanIban.length != 26) {
                      throw Exception("IBAN 26 karakter olmalıdır (TR dahil).");
                    }
                    
                    // TCKN Validation: 11 haneli olmalı
                    if (!isTaxPayer) {
                      if (identityNumber == null || identityNumber.isEmpty) {
                        throw Exception("TCKN zorunludur.");
                      }
                      final cleanTckn = identityNumber.replaceAll(' ', '');
                      if (cleanTckn.length != 11 || !RegExp(r'^\d{11}$').hasMatch(cleanTckn)) {
                        throw Exception("TCKN tam olarak 11 haneli rakamlardan oluşmalıdır.");
                      }
                    }

                    // 2. Firestore Update (Önce lokal kaydet)
                    final updatedUser = user.copyWith(
                      isTaxPayer: isTaxPayer,
                      companyName: companyName,
                      taxNumber: taxNumber,
                      taxOffice: taxOffice,
                      identityNumber: identityNumber,
                      iban: iban,
                      updatedAt: DateTime.now(),
                    );
                    await ref.read(firestoreServiceProvider).updateUser(updatedUser);
                    
                    // 3. Cloud Function ile Iyzico Sub-Merchant Oluştur
                    // İsim Soyisim ayrıştırma (Basit)
                    String name = user.displayName ?? "Isim";
                    String surname = "Soyad";
                    if (name.contains(" ")) {
                       final parts = name.split(" ");
                       if (parts.length > 1) {
                         surname = parts.last;
                         name = parts.sublist(0, parts.length - 1).join(" ");
                       }
                    }

                    await FirebaseFunctions.instance.httpsCallable('createSubMerchant').call({
                      'name': isTaxPayer ? companyName : name, 
                      'surname': surname,
                      'email': user.email,
                      'gsmNumber': user.phoneNumber ?? '+905555555555',
                      'iban': iban,
                      'address': user.address ?? 'Adres girilmemis',
                      'identityNumber': identityNumber ?? '11111111111', 
                      'taxOffice': taxOffice,
                      'taxNumber': taxNumber,
                    });

                    ref.invalidate(currentUserModelProvider);

                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text("Bilgiler ve Ödeme Hesabı kaydedildi!")),
                      );
                      Navigator.pop(context);
                    }
                  } catch (e) {
                    debugPrint(e.toString());
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text("Hata: $e")),
                      );
                    }
                  } finally {
                    if (mounted) setState(() => _isSubmitting = false);
                  }
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.textCream,
                  padding: EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: _isSubmitting 
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text("Bilgileri Kaydet", style: TextStyle(color: AppTheme.textCream, fontSize: 16, fontWeight: FontWeight.bold)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTextField(String label, String hint, {TextEditingController? controller, TextInputType? keyboardType}) {
    return TextField(
      controller: controller,
      keyboardType: keyboardType,
      style: const TextStyle(color: AppTheme.textCream),
      decoration: InputDecoration(
        labelText: label,
        hintText: hint,
        labelStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.8)),
        hintStyle: TextStyle(color: AppTheme.textCream.withOpacity(0.6)),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.4)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppTheme.accentMustard, width: 1.5),
        ),
        filled: true,
        fillColor: AppTheme.surfaceOlive,
      ),
    );
  }
}