import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import '../../../core/firebase/auth_session_cleanup.dart';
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
final currentUserModelProvider = StreamProvider.autoDispose<UserModel?>((ref) {
  final authUser = ref.watch(currentUserProvider).valueOrNull;
  if (authUser == null) {
    return Stream.value(null);
  }

  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getUserStream(authUser.uid);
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

  // Çıkış işlemi — UI should prefer AuthSessionService.confirmAndSignOut.
  Future<void> signOut({WidgetRef? ref}) async {
    await _authService.signOut();
    if (ref != null) {
      AuthSessionCleanup.afterSignOut(ref);
    }
  }

  Future<void> resetPassword(String email) async {
    try {
      await _authService.resetPassword(email);
    } catch (e) {
      rethrow;
    }
  }

  Future<void> updateProfile(UserModel userModel) async {
    try {
      await _authService.updateUserProfile(userModel);
    } catch (e) {
      rethrow;
    }
  }

  Future<UserModel?> signInWithGoogle({
    required String userType,
    bool forceAccountPicker = false,
    String? registrationPhone,
  }) async {
    try {
      return await _authService.signInWithGoogle(
        userType: userType,
        forceAccountPicker: forceAccountPicker,
        registrationPhone: registrationPhone,
      );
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
