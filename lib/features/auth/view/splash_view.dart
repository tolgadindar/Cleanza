import 'package:cleanza/core/constants/app_constants.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/view/login_view.dart'; // Henüz boş ama bağlayacağız
import 'package:flutter/material.dart';

class SplashView extends StatefulWidget {
  const SplashView({super.key});

  @override
  State<SplashView> createState() => _SplashViewState();
}

class _SplashViewState extends State<SplashView> {
  double _opacity = 0.0;

  @override
  void initState() {
    super.initState();
    Future.delayed(const Duration(milliseconds: 120), () {
      if (mounted) {
        setState(() => _opacity = 1.0);
      }
    });
    // 3 saniye sonra Login ekranına yönlendir
    Future.delayed(const Duration(seconds: 3), () {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (context) => const LoginView()),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.primaryOlive,
      body: Center(
        child: AnimatedOpacity(
          opacity: _opacity,
          duration: const Duration(milliseconds: 500),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(
                width: 80,
                height: 80,
                child: Image.asset(
                  AppConstants.logoPath,
                  fit: BoxFit.contain,
                ),
              ),
              const SizedBox(height: 20),
              Text(
                "Cleanza Platformu",
                style: AppTheme.lightTheme.textTheme.displayLarge?.copyWith(
                  color: AppTheme.textCream,
                  fontSize: 32,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                "Bağımsız uzmanlar, tek platform",
                style: AppTheme.lightTheme.textTheme.bodyLarge?.copyWith(
                  color: AppTheme.accentMustard,
                  letterSpacing: 1.0,
                  fontSize: 14,
                ),
              ),
              const SizedBox(height: 40),
              const CircularProgressIndicator(
                color: AppTheme.accentMustard,
              ),
            ],
          ),
        ),
      ),
    );
  }
}