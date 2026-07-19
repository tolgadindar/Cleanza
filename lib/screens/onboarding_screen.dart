import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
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
  final Color kNavyBlue = const Color(0xFF0F172A);
  final Color kGold = const Color(0xFFF59E0B);

  // --- GÜNCELLENMİŞ İÇERİK LİSTESİ ---
  // Dosya isimlerini senin yüklediklerinle birebir eşleştirdim.
  final List<Map<String, String>> _pages = [
    {
      "title": "Aradığın Hizmet\nBir Tık Uzağında",
      "desc":
          "Temizlikten tamirata, ihtiyacın olan tüm hizmetler için güvenilir uzmanlar Cleanza'da.",
      "image": "assets/images/onboarding1.png", // 1. Görsel
    },
    {
      "title": "Güvenli Ödeme &\nSabit Fiyat",
      "desc":
          "İş bitiminde onay ver, güvenle öde. Tüm süreç Cleanza güvencesi altında.",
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
                        color: kNavyBlue.withOpacity(0.05),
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

          // 2. ATLA BUTONU (Sağ Üst)
          Positioned(
            top: 50,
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
            child: Padding(
              padding: const EdgeInsets.fromLTRB(30, 20, 30, 30),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceAround, // Dikeyde yay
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

                  // Alt Kontroller (Noktalar ve Buton)
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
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
                              duration: const Duration(milliseconds: 300),
                              curve: Curves.easeInOut,
                            );
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: kNavyBlue,
                          shape: const CircleBorder(),
                          padding: EdgeInsets.all(20.w),
                          elevation: 10,
                          shadowColor: kNavyBlue.withOpacity(0.4),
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
        ],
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
    Navigator.pushReplacement(
      context,
      MaterialPageRoute(builder: (context) => const LoginEntryScreen()),
    );
  }
}
