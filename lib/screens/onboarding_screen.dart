import 'dart:async';

import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import '../core/auth/login_preferences.dart';
import '../core/constants/app_constants.dart';
import '../core/routing/auth_route_guard.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _currentPage = 0;

  // Tema Renkleri
  final Color kNavyBlue = const Color(0xFF2F3E2E);
  final Color kGold = const Color(0xFFF59E0B);

  // --- GÜNCELLENMİŞ İÇERİK LİSTESİ ---
  // Dosya isimlerini senin yüklediklerinle birebir eşleştirdim.
  final List<Map<String, String>> _pages = [
    {
      "title": "Cleanza Nedir?",
      "desc":
          "Cleanza; temizlikten tadilata, evinizin ve işyerinizin tüm hizmet ihtiyaçlarında sizi onaylı, güvenilir ustalarla buluşturan hizmet pazaryeridir. Talep oluşturun, teklif alın, güvenle ödeyin.",
      "image": "assets/images/onboarding1.png", // 1. Görsel
    },
    {
      "title": "Onayla,\nGüvenle Öde",
      "desc":
          "Ustalar size özel teklif verir, siz onaylarsınız. Ödeme yalnızca iş tamamlandığında ve onayınızla, iyzico güvencesiyle alınır.",
      "image": "assets/images/onboarding2.png", // 2. Görsel
    },
    {
      "title": "Hizmet Ver &\nKazancını Katla",
      "desc":
          "Uzman olduğun alanda iş ilanlarını gör, teklif ver ve kazanmaya başla.",
      "image": "assets/images/onboarding3.png", // 3. Görsel
    },
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: Stack(
        children: [
          // 1. ÜST KISIM (Görsel Alanı - Ekranın %60'ı)
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: MediaQuery.of(context).size.height * 0.6,
            child: Container(
              decoration: BoxDecoration(
                color: const Color(0xFFEFF6FF), // Çok açık mavi arka plan
                borderRadius: const BorderRadius.only(
                  bottomLeft: Radius.circular(40),
                  bottomRight: Radius.circular(40),
                ),
              ),
              child: Stack(
                alignment: Alignment.center,
                children: [
                  // Arka plan dekoratif daire (Hafif silik)
                  Positioned(
                    top: -50,
                    right: -50,
                    child: Container(
                      width: 200,
                      height: 200,
                      decoration: BoxDecoration(
                        color: kNavyBlue.withValues(alpha: 0.05),
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),

                  // Görsel Slider
                  PageView.builder(
                    controller: _controller,
                    itemCount: _pages.length,
                    onPageChanged: (index) {
                      setState(() => _currentPage = index);
                    },
                    itemBuilder: (context, index) {
                      return Padding(
                        padding: EdgeInsets.all(30.w), // Kenar boşluğu
                        child: _buildImageArea(_pages[index]),
                      );
                    },
                  ),
                ],
              ),
            ),
          ),

          // 1b. LOGO (Sol Üst)
          Positioned(
            top: 44,
            left: 20,
            child: Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: Colors.white,
                shape: BoxShape.circle,
                boxShadow: [
                  BoxShadow(
                    color: kNavyBlue.withValues(alpha: 0.12),
                    blurRadius: 10,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: Image.asset(
                AppConstants.logoPath,
                height: 52,
                fit: BoxFit.contain,
              ),
            ),
          ),

          // 2. ATLA BUTONU (Sağ Üst)
          Positioned(
            top: 54,
            right: 20,
            child: TextButton(
              onPressed: () => _finishOnboarding(context),
              child: Text(
                "ATLA",
                style: TextStyle(
                  color: kNavyBlue,
                  fontWeight: FontWeight.bold,
                  letterSpacing: 1.0,
                ),
              ),
            ),
          ),

          // 3. ALT KISIM (Metin Alanı - Ekranın %40'ı)
          Positioned(
            bottom: 0,
            left: 0,
            right: 0,
            height: MediaQuery.of(context).size.height * 0.4,
            child: LayoutBuilder(
              builder: (context, constraints) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(30, 20, 30, 30),
                    child: IntrinsicHeight(
                      child: Column(
                        children: [
                          // Başlık ve Açıklama
                          Column(
                            children: [
                              Text(
                                _pages[_currentPage]["title"]!,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: kNavyBlue,
                                  fontSize: 26,
                                  fontWeight: FontWeight.w900,
                                  height: 1.2,
                                ),
                              ),
                              SizedBox(height: 16.h),
                              Text(
                                _pages[_currentPage]["desc"]!,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: Colors.grey.shade600,
                                  fontSize: 15,
                                  height: 1.5,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          const Spacer(),

                          // Alt Kontroller (Geri, Noktalar, İleri)
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              _buildBackButton(),

                              // Noktalar (Dots)
                              Row(
                                children: List.generate(
                                  _pages.length,
                                  (index) => AnimatedContainer(
                                    duration: const Duration(milliseconds: 300),
                                    margin: const EdgeInsets.only(right: 6),
                                    height: 8,
                                    width: _currentPage == index
                                        ? 24
                                        : 8, // Seçili olan uzar
                                    decoration: BoxDecoration(
                                      color: _currentPage == index
                                          ? kNavyBlue
                                          : Colors.grey.shade300,
                                      borderRadius: BorderRadius.circular(4),
                                    ),
                                  ),
                                ),
                              ),

                              // İlerle Butonu (Büyük ve Gölgeli)
                              ElevatedButton(
                                onPressed: () {
                                  if (_currentPage == _pages.length - 1) {
                                    _finishOnboarding(context);
                                  } else {
                                    _controller.nextPage(
                                      duration: const Duration(
                                        milliseconds: 300,
                                      ),
                                      curve: Curves.easeInOut,
                                    );
                                  }
                                },
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: kNavyBlue,
                                  shape: const CircleBorder(),
                                  padding: EdgeInsets.all(20.w),
                                  elevation: 10,
                                  shadowColor: kNavyBlue.withValues(alpha: 0.4),
                                ),
                                child: Icon(
                                  _currentPage == _pages.length - 1
                                      ? Icons.check
                                      : Icons.arrow_forward,
                                  color: Colors.white,
                                  size: 28,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  // --- GERİ BUTONU ---
  // İlk slaytta gizli (yer kaplamaya devam eder ki düzen kaymasın); 2. ve
  // 3. slaytta önceki slayta dönmek için kullanılabilir.
  Widget _buildBackButton() {
    final visible = _currentPage > 0;
    return AnimatedOpacity(
      opacity: visible ? 1 : 0,
      duration: const Duration(milliseconds: 200),
      child: IgnorePointer(
        ignoring: !visible,
        child: OutlinedButton(
          onPressed: () {
            _controller.previousPage(
              duration: const Duration(milliseconds: 300),
              curve: Curves.easeInOut,
            );
          },
          style: OutlinedButton.styleFrom(
            shape: const CircleBorder(),
            padding: EdgeInsets.all(20.w),
            side: BorderSide(color: kNavyBlue.withValues(alpha: 0.25), width: 1.5),
          ),
          child: Icon(Icons.arrow_back, color: kNavyBlue, size: 24),
        ),
      ),
    );
  }

  // --- RESİM ALANI (YENİ) ---
  // Rafiki görselleri büyük ve detaylı olduğu için daire içine hapsetmedim.
  // Direkt serbest durunca çok daha modern görünüyor.
  Widget _buildImageArea(Map<String, String> data) {
    return Center(
      child: Image.asset(
        data['image']!,
        fit: BoxFit.contain, // Resmi oranını bozmadan sığdır
      ),
    );
  }

  void _finishOnboarding(BuildContext context) {
    unawaited(LoginPreferences.setOnboardingCompleted());
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (context) => const LoginEntryScreen()),
    );
  }
}
