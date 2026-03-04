import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'role_selection_screen.dart'; // GÜNCELLENDİ: Artık buraya yönlendireceğiz

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    // Tema renklerini al
    final colorScheme = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: colorScheme.surface,
      body: SafeArea(
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 24.0),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.start,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Üst boşluk
              SizedBox(height: 20.h),
              Icon(
                Icons.clean_hands_rounded,
                size: 100,
                color: colorScheme.primary,
              ),
              SizedBox(height: 32.h),
              Text(
                "Cleanza'ya Hoş Geldin",
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.bold,
                  color: colorScheme.primary,
                  letterSpacing: 1.0,
                ),
              ),
              SizedBox(height: 12.h),
              Text(
                "Profesyonel temizlik ve tamirat hizmetleri için doğru adrestesiniz.",
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 16,
                  color: colorScheme.primary.withOpacity(0.7),
                  height: 1.5,
                ),
              ),
              const Spacer(),

              // BUTONLAR
              // Giriş Yap Butonu
              ElevatedButton(
                onPressed: () {
                  // HATA ÇÖZÜMÜ BURADA:
                  // Direkt LoginScreen yerine RoleSelectionScreen'e gidiyoruz.
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (context) => const RoleSelectionScreen()),
                  );
                },
                style: ElevatedButton.styleFrom(
                  backgroundColor: colorScheme.primary,
                  foregroundColor: Colors.white,
                  padding: EdgeInsets.symmetric(vertical: 18),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text("Giriş Yap", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              ),
              
              SizedBox(height: 16.h),

              // Kayıt Ol Butonu
              OutlinedButton(
                onPressed: () {
                  // Kayıt için de önce rol seçmeli
                  Navigator.push(
                    context,
                    MaterialPageRoute(builder: (context) => const RoleSelectionScreen()),
                  );
                },
                style: OutlinedButton.styleFrom(
                  padding: EdgeInsets.symmetric(vertical: 18),
                  side: BorderSide(color: colorScheme.primary, width: 2),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: Text(
                  "Kayıt Ol", 
                  style: TextStyle(
                    fontSize: 18, 
                    fontWeight: FontWeight.bold,
                    color: colorScheme.primary,
                  )
                ),
              ),
              SizedBox(height: 40.h),
            ],
          ),
        ),
      ),
    );
  }
}