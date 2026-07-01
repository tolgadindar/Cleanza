import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../../../services/auth_service.dart';
import '../../../models/user_model.dart';
import 'firestore_provider.dart';

// Auth Service Provider (singleton)
final authServiceProvider = Provider<AuthService>((ref) {
  return AuthService();
});

// Current User Provider (Firebase User)
final currentUserProvider = StreamProvider<User?>((ref) {
  final authService = ref.watch(authServiceProvider);
  return authService.authStateChanges;
});

// Current User Model Provider (UserModel from Firestore - Realtime)
final currentUserModelProvider = StreamProvider<UserModel?>((ref) {
  final authState = ref.watch(currentUserProvider);
  
  return authState.when(
    data: (user) {
      if (user == null) return Stream.value(null);
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getUserStream(user.uid);
    },
    loading: () => Stream.value(null),
    error: (_, __) => Stream.value(null),
  );
});

// Auth Controller - basit metodlar için
class AuthController {
  final AuthService _authService;

  AuthController(this._authService);

  // Kayıt işlemi
  Future<UserModel?> signUp({
    required String email,
    required String password,
    required String userType,
    required String phoneNumber,
    required PhoneAuthCredential phoneCredential,
    String? displayName,
  }) async {
    try {
      return await _authService.signUpWithEmail(
        email: email,
        password: password,
        userType: userType,
        displayName: displayName,
        phoneNumber: phoneNumber,
        phoneCredential: phoneCredential,
      );
    } catch (e) {
      rethrow;
    }
  }

  // Giriş işlemi
  Future<UserModel?> signIn({
    required String email,
    required String password,
    String? activeUserType,
  }) async {
    try {
      return await _authService.signInWithEmail(
        email: email,
        password: password,
        activeUserType: activeUserType,
      );
    } catch (e) {
      rethrow;
    }
  }

  // Çıkış işlemi
  Future<void> signOut() async {
    try {
      await _authService.signOut();
    } catch (e) {
      rethrow;
    }
  }

  // Şifre sıfırlama
  Future<void> resetPassword(String email) async {
    try {
      await _authService.resetPassword(email);
    } catch (e) {
      rethrow;
    }
  }

  // Kullanıcı bilgilerini güncelle
  Future<void> updateProfile(UserModel userModel) async {
    try {
      await _authService.updateUserProfile(userModel);
    } catch (e) {
      rethrow;
    }
  }

  // Google ile giriş
  Future<UserModel?> signInWithGoogle({required String userType}) async {
    try {
      return await _authService.signInWithGoogle(userType: userType);
    } catch (e) {
      rethrow;
    }
  }

  // Apple ile giriş
  Future<UserModel?> signInWithApple({required String userType}) async {
    try {
      return await _authService.signInWithApple(userType: userType);
    } catch (e) {
      rethrow;
    }
  }
}

// Auth Controller Provider
final authControllerProvider = Provider<AuthController>((ref) {
  final authService = ref.watch(authServiceProvider);
  return AuthController(authService);
});
