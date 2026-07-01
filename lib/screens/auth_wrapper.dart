import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../features/auth/controller/auth_provider.dart';
import 'onboarding_screen.dart';
import 'home_screen.dart';
import 'provider_home_screen.dart';
import 'provider_interview_screen.dart';

/// Auth durumuna göre kullanıcıyı yönlendiren widget
class AuthWrapper extends ConsumerWidget {
  const AuthWrapper({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);

    return currentUserAsync.when(
      data: (userModel) {
        if (userModel == null) {
          // Kullanıcı giriş yapmamış - Onboarding'e yönlendir
          return const OnboardingScreen();
        }

        // Kullanıcı giriş yapmış - Tipine göre ana sayfaya yönlendir
        if (userModel.userType == 'customer') {
          return const HomeScreen();
        }

        if (userModel.needsProviderInterview) {
          return ProviderInterviewScreen(user: userModel);
        }

        return const ProviderHomeScreen();
      },
      loading: () => const Scaffold(
        body: Center(
          child: CircularProgressIndicator(),
        ),
      ),
      error: (error, stack) => Scaffold(
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 64, color: Colors.red),
              SizedBox(height: 16.h),
              Text('Bir hata oluştu: $error'),
              SizedBox(height: 16.h),
              ElevatedButton(
                onPressed: () {
                  Navigator.of(context).pushReplacement(
                    MaterialPageRoute(builder: (_) => const OnboardingScreen()),
                  );
                },
                child: const Text('Tekrar Dene'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

