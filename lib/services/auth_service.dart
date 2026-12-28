import 'dart:async';
import 'package:flutter/foundation.dart';
import 'dart:convert';
import 'dart:math';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'package:crypto/crypto.dart';
import '../core/auth/google_sign_in_lifecycle.dart';
import '../core/auth/profile_setup_retry.dart';
import '../core/crm/staff_authority_service.dart';
import '../core/firebase/firestore_bootstrap.dart';
import '../core/test_accounts/test_account_constants.dart';
import '../core/super_test/strict_super_test_login_write_policy.dart';
import '../core/trust/trust_validation.dart';
import '../core/users/real_name_validation.dart';
import '../models/user_model.dart';
import 'analytics_service.dart';
import 'push_notification_service.dart';

class AuthService {
  final FirebaseAuth _auth = FirebaseAuth.instance;

  FirebaseFirestore get _firestore => FirestoreBootstrap.productionFirestore;

  // Mevcut kullanıcıyı döndürür
  User? get currentUser => _auth.currentUser;

  // Auth state değişikliklerini dinler
  Stream<User?> get authStateChanges => _auth.authStateChanges();

  // Email/Password ile kayıt
  // Telefon, Firebase'in kendi phone-auth'u yerine sunucu tarafı Netgsm OTP
  // akışıyla (sendPhoneOtp/verifyPhoneOtp) doğrulanır — Türk operatörleri
  // Firebase'in varsayılan SMS OTP'sini güvenilir şekilde iletmiyor.
  // phoneOtpVerified/{phone} yalnızca verifyPhoneOtp (Admin SDK) tarafından
  // yazılabildiği için client bu kaydı sahte olarak oluşturamaz.
  Future<UserModel?> signUpWithEmail({
    required String email,
    required String password,
    required String userType, // 'customer' veya 'provider'
    required String phoneNumber,
    String? displayName,
    // Keşif Operatörü giriş kartından geliyorsa, provider_interview_screen'in
    // "Keşif işleri" anahtarı bu hesap için başından işaretli açılsın diye.
    bool preferDiscoveryOperator = false,
  }) async {
    try {
      final normalizedPhone = TrustValidation.normalizeTurkishPhone(
        phoneNumber,
      );
      if (normalizedPhone == null) {
        throw Exception('Geçerli bir telefon numarası gir.');
      }
      final verifiedDoc = await _firestore
          .collection('phoneOtpVerified')
          .doc(normalizedPhone)
          .get();
      final expiresAt = verifiedDoc.data()?['expiresAt'];
      final isPhoneVerified =
          verifiedDoc.exists &&
          expiresAt is Timestamp &&
          expiresAt.toDate().isAfter(DateTime.now());
      if (!isPhoneVerified) {
        throw Exception(
          'Telefon doğrulaması zorunlu. Lütfen SMS kodunu doğrulayın.',
        );
      }

      // Firebase Auth ile kullanıcı oluştur
      UserCredential credential = await _auth.createUserWithEmailAndPassword(
        email: email,
        password: password,
      );

      if (credential.user != null) {
        final safeDisplayName =
            (displayName != null && displayName.trim().isNotEmpty)
            ? RealNameValidation.tidy(displayName.trim())
            : email.split('@').first; // isim boşsa email'den üret

        // Display name güncelle
        await credential.user!.updateDisplayName(safeDisplayName);
        // E-posta doğrulama gönder
        await credential.user!.sendEmailVerification();
        await credential.user!.reload();

        // Firestore'da user dokümanı oluştur
        final userModel = UserModel(
          uid: credential.user!.uid,
          email: email,
          phoneNumber: normalizedPhone,
          phoneVerified: true,
          displayName: safeDisplayName,
          photoUrl: credential.user!.photoURL,
          userType: userType,
          roles: [userType],
          isCustomer: userType == 'customer',
          isProvider: userType == 'provider',
          acceptsDiscoveryJobs:
              userType == 'provider' && preferDiscoveryOperator
              ? true
              : null,
          createdAt: DateTime.now(),
        );

        // Firestore'a kaydet
        await _firestore
            .collection('users')
            .doc(credential.user!.uid)
            .set(userModel.toMap());

        try {
          await FirebaseFunctions.instance
              .httpsCallable('claimVerifiedPhone')
              .call({
                'phoneE164': normalizedPhone,
                'roles': [userType],
              });
        } catch (_) {
          // Tek-telefon-tek-hesap eşleşmesi en iyi çaba; kayıt tamamlandı.
        }

        if (!TestAccountConstants.isMatrixEmail(email)) {
          unawaited(
            AnalyticsService.instance.logSignUp('email', role: userType),
          );
        }
        return userModel;
      }
      return null;
    } on FirebaseAuthException catch (e) {
      throw _handleAuthException(e);
    } catch (e) {
      throw Exception('Kayıt işlemi başarısız: $e');
    }
  }

  // Email/Password ile giriş
  Future<UserModel?> signInWithEmail({
    required String email,
    required String password,
    String? activeUserType,
  }) async {
    try {
      UserCredential credential = await _auth.signInWithEmailAndPassword(
        email: email,
        password: password,
      );

      if (credential.user != null) {
        final normalizedEmail = email.trim().toLowerCase();
        final existingUser = await getUserById(credential.user!.uid);
        final isSeededTestAccount =
            existingUser?.isTestAccount == true ||
            TestAccountConstants.isMatrixEmail(normalizedEmail) ||
            TestAccountConstants.isMatrixEmail(credential.user!.email);
        // Kayıt akışı (signUpWithEmail) telefonu gerçek SMS OTP ile zaten
        // zorunlu doğruluyor (phoneOtpVerified, sunucu tarafı yazılıyor) —
        // bizim için öncelikli doğrulama kanalı telefon, e-posta linkine
        // tıklanması login'i bloklamamalı.
        final isPhoneVerifiedAccount = existingUser?.isPhoneVerified == true;
        if (!credential.user!.emailVerified &&
            !isSeededTestAccount &&
            !isPhoneVerifiedAccount) {
          await credential.user!.sendEmailVerification();
          throw Exception(
            'E-postanızı doğrulayın. Gelen kutusunu kontrol edin.',
          );
        }
        final resolvedUser = await _resolvePostLoginUserModel(
          credential.user!,
          preferredUserType: activeUserType,
        );
        if (resolvedUser != null) {
          unawaited(
            AnalyticsService.instance.logLogin(
              'email',
              role: resolvedUser.userType,
            ),
          );
        }
        return resolvedUser;
      }
      return null;
    } on FirebaseAuthException catch (e) {
      throw _handleAuthException(e);
    } catch (e) {
      throw Exception('Giriş işlemi başarısız: $e');
    }
  }

  // Çıkış yap
  Future<void> signOut() async {
    try {
      await PushNotificationService.instance.detachFromUser();
      await GoogleSignInLifecycle.instance.signOut();
      await _auth.signOut();
    } catch (e) {
      throw Exception('Çıkış işlemi başarısız: $e');
    }
  }

  // Şifre sıfırlama — nötr yanıt, e-posta numaralandırma yok.
  Future<void> resetPassword(String email) async {
    final normalized = email.trim().toLowerCase();
    if (normalized.isEmpty || !normalized.contains('@')) {
      throw Exception('Geçerli bir e-posta adresi girin.');
    }
    try {
      final methods = await _auth.fetchSignInMethodsForEmail(normalized);
      if (methods.isEmpty) {
        // Nötr yanıt — hesap var/yok ayrımı gösterme.
        return;
      }
      if (methods.length == 1 && methods.first == 'google.com') {
        throw Exception(
          'Bu e-posta Google ile kayıtlı. Lütfen "Google ile Giriş" seçeneğini kullanın.',
        );
      }
      await _auth.sendPasswordResetEmail(email: normalized);
    } on FirebaseAuthException {
      // Nötr yanıt — ham Firebase metni gösterme.
      return;
    } catch (e) {
      if (e is Exception && e.toString().contains('Google ile kayıtlı'))
        rethrow;
      return;
    }
  }

  // Telefon doğrulama başlatır ve verificationId döner
  Future<String> startPhoneVerification({
    required String phoneNumber,
    required void Function(PhoneAuthCredential credential) onAutoVerified,
    required void Function(FirebaseAuthException error) onError,
  }) async {
    final completer = Completer<String>();
    await _auth.verifyPhoneNumber(
      phoneNumber: phoneNumber,
      verificationCompleted: (cred) {
        onAutoVerified(cred);
        if (!completer.isCompleted) completer.complete('');
      },
      verificationFailed: (e) {
        onError(e);
        if (!completer.isCompleted) completer.completeError(e);
      },
      codeSent: (verificationId, _) {
        if (!completer.isCompleted) completer.complete(verificationId);
      },
      codeAutoRetrievalTimeout: (verificationId) {
        if (!completer.isCompleted) completer.complete(verificationId);
      },
      timeout: const Duration(seconds: 60),
    );
    return completer.future;
  }

  // SMS kodu ile credential üretir
  PhoneAuthCredential buildSmsCredential({
    required String verificationId,
    required String smsCode,
  }) {
    return PhoneAuthProvider.credential(
      verificationId: verificationId,
      smsCode: smsCode,
    );
  }

  // Kullanıcı bilgilerini Firestore'dan çek
  Future<UserModel?> getUserById(String uid) async {
    try {
      final doc = await _firestore
          .collection('users')
          .doc(uid)
          .get(FirestoreBootstrap.userReadOptions);

      print('[AuthRoute] users/$uid exists=${doc.exists}');
      if (doc.exists) {
        return UserModel.fromMap(doc.data() as Map<String, dynamic>);
      }
      return null;
    } catch (e) {
      throw Exception('Kullanıcı bilgileri alınamadı: $e');
    }
  }

  // Kullanıcı bilgilerini güncelle
  Future<void> updateUserProfile(UserModel userModel) async {
    try {
      await _firestore
          .collection('users')
          .doc(userModel.uid)
          .update(userModel.copyWith(updatedAt: DateTime.now()).toMap());
    } catch (e) {
      throw Exception('Profil güncelleme başarısız: $e');
    }
  }

  /// Completes Firebase authentication from the supported plugin event.
  Future<UserModel?> completeGoogleSignIn({
    required GoogleSignInAccount googleUser,
    required String userType,
    String? registrationPhone,
  }) async {
    try {
      final GoogleSignInAuthentication googleAuth = googleUser.authentication;
      if (googleAuth.idToken == null || googleAuth.idToken!.isEmpty) {
        throw Exception(
          'Google kimlik belirteci alınamadı. Lütfen tekrar deneyin.',
        );
      }

      final credential = GoogleAuthProvider.credential(
        idToken: googleAuth.idToken,
      );

      // Firebase'e giriş yap
      final UserCredential userCredential = await _auth.signInWithCredential(
        credential,
      );
      final User? firebaseUser = userCredential.user;

      if (firebaseUser == null) {
        throw Exception('Google ile giriş başarısız');
      }

      return _completeAuthenticatedGoogleUser(
        firebaseUser: firebaseUser,
        userType: userType,
        registrationPhone: registrationPhone,
      );
    } on FirebaseAuthException catch (e) {
      throw _handleAuthException(e);
    } catch (e) {
      if (_isGoogleSignInCancelled(e) && _auth.currentUser == null) {
        debugPrint('DEBUG: Google sign-in cancelled: $e');
        return null;
      }
      throw Exception('Google ile giriş başarısız: $e');
    }
  }

  /// Completes the same canonical profile flow after Firebase Web redirect.
  Future<UserModel?> completeFirebaseGoogleSignIn({
    required UserCredential userCredential,
    required String userType,
    String? registrationPhone,
  }) async {
    try {
      final firebaseUser = userCredential.user;
      if (firebaseUser == null) {
        throw Exception('Google ile giriş başarısız');
      }
      return _completeAuthenticatedGoogleUser(
        firebaseUser: firebaseUser,
        userType: userType,
        registrationPhone: registrationPhone,
      );
    } on FirebaseAuthException catch (error) {
      throw _handleAuthException(error);
    }
  }

  Future<UserModel?> completeAuthenticatedGoogleUser({
    required User firebaseUser,
    required String userType,
    String? registrationPhone,
  }) async {
    try {
      return _completeAuthenticatedGoogleUser(
        firebaseUser: firebaseUser,
        userType: userType,
        registrationPhone: registrationPhone,
      );
    } on FirebaseAuthException catch (error) {
      throw _handleAuthException(error);
    }
  }

  Future<UserModel?> _completeAuthenticatedGoogleUser({
    required User firebaseUser,
    required String userType,
    String? registrationPhone,
  }) async {
    try {
      await _auth
          .authStateChanges()
          .firstWhere((user) => user?.uid == firebaseUser.uid)
          .timeout(const Duration(seconds: 10));
    } on TimeoutException {
      // A slow auth stream must not abort profile creation when the SDK
      // already holds this user's session.
      if (_auth.currentUser?.uid != firebaseUser.uid) rethrow;
    }

    final existingUser = await ProfileSetupRetry.run(
      () => getUserById(firebaseUser.uid),
      label: 'read-profile',
    );
    if (existingUser != null) {
      return _resolveSignInWithRole(
        existingUser: existingUser,
        requestedUserType: userType,
      );
    }

    final staffUser = await ProfileSetupRetry.run(
      () => _resolvePostLoginUserModel(
        firebaseUser,
        preferredUserType: userType,
      ),
      label: 'resolve-staff',
    );
    if (staffUser != null) return staffUser;

    final normalizedPhone = registrationPhone != null
        ? TrustValidation.normalizeTurkishPhone(registrationPhone)
        : null;
    final newUser = UserModel(
      uid: firebaseUser.uid,
      email: firebaseUser.email ?? '',
      phoneNumber: normalizedPhone,
      phoneVerified:
          normalizedPhone != null && firebaseUser.phoneNumber != null,
      phoneVerificationRequired: normalizedPhone == null,
      displayName: RealNameValidation.tidy(
        firebaseUser.displayName ??
            firebaseUser.email?.split('@').first ??
            'Kullanıcı',
      ),
      photoUrl: firebaseUser.photoURL,
      userType: userType,
      roles: [userType],
      isCustomer: userType == 'customer',
      isProvider: userType == 'provider',
      createdAt: DateTime.now(),
    );
    await ProfileSetupRetry.run(
      () => _firestore
          .collection('users')
          .doc(firebaseUser.uid)
          .set(newUser.toMap()),
      label: 'write-profile',
    );
    if (!TestAccountConstants.isMatrixEmail(firebaseUser.email)) {
      unawaited(
        AnalyticsService.instance.logSignUp('google', role: userType),
      );
    }
    return newUser;
  }

  bool _isGoogleSignInCancelled(Object error) {
    final text = error.toString().toLowerCase();
    return text.contains('popup_closed') ||
        text.contains('popup closed') ||
        text.contains('sign_in_canceled') ||
        text.contains('sign_in_cancelled') ||
        text.contains('cancelled') ||
        text.contains('canceled') ||
        text.contains('iptal');
  }

  // Apple ile giriş
  Future<UserModel?> signInWithApple({required String userType}) async {
    try {
      // Nonce oluştur (güvenlik için)
      final rawNonce = _generateNonce();
      final nonce = _sha256ofString(rawNonce);

      // Apple kimlik doğrulaması
      final appleCredential = await SignInWithApple.getAppleIDCredential(
        scopes: [
          AppleIDAuthorizationScopes.email,
          AppleIDAuthorizationScopes.fullName,
        ],
        nonce: nonce,
      );

      // Firebase credential oluştur
      final oauthCredential = OAuthProvider(
        'apple.com',
      ).credential(idToken: appleCredential.identityToken, rawNonce: rawNonce);

      // Firebase'e giriş yap
      final UserCredential userCredential = await _auth.signInWithCredential(
        oauthCredential,
      );
      final User? firebaseUser = userCredential.user;

      if (firebaseUser == null) {
        throw Exception('Apple ile giriş başarısız');
      }

      // Firestore'da kullanıcı var mı kontrol et
      final existingUser = await getUserById(firebaseUser.uid);

      if (existingUser != null) {
        if (await _isActiveStaffAccount(existingUser.uid)) {
          return _resolveSignInWithRole(
            existingUser: existingUser,
            requestedUserType: userType,
          );
        }
        // Kullanıcı zaten var - tip kontrolü yap
        if (existingUser.userType != userType) {
          await _auth.signOut();
          throw Exception(
            userType == 'customer'
                ? 'Bu Apple hesabı usta olarak kayıtlı. Müşteri girişi yapılamaz.'
                : 'Bu Apple hesabı müşteri olarak kayıtlı. Usta girişi yapılamaz.',
          );
        }
        return existingUser;
      }

      final staffUser = await _resolvePostLoginUserModel(
        firebaseUser,
        preferredUserType: userType,
      );
      if (staffUser != null) {
        return staffUser;
      }

      // İsim bilgisi Apple'dan gelebilir (sadece ilk girişte)
      String? displayName;
      if (appleCredential.givenName != null ||
          appleCredential.familyName != null) {
        displayName =
            '${appleCredential.givenName ?? ''} ${appleCredential.familyName ?? ''}'
                .trim();
      }
      displayName = displayName?.isNotEmpty == true
          ? RealNameValidation.tidy(displayName!)
          : (firebaseUser.email?.split('@').first ?? 'Kullanıcı');

      // Yeni kullanıcı - Firestore'a kaydet
      final newUser = UserModel(
        uid: firebaseUser.uid,
        email: firebaseUser.email ?? appleCredential.email ?? '',
        phoneNumber: firebaseUser.phoneNumber,
        phoneVerified: firebaseUser.phoneNumber != null,
        displayName: displayName,
        photoUrl: firebaseUser.photoURL,
        userType: userType,
        createdAt: DateTime.now(),
      );

      await _firestore
          .collection('users')
          .doc(firebaseUser.uid)
          .set(newUser.toMap());

      if (!TestAccountConstants.isMatrixEmail(firebaseUser.email)) {
        unawaited(
          AnalyticsService.instance.logSignUp('apple', role: userType),
        );
      }

      return newUser;
    } on SignInWithAppleAuthorizationException catch (e) {
      if (e.code == AuthorizationErrorCode.canceled) {
        return null; // Kullanıcı iptal etti
      }
      throw Exception('Apple ile giriş başarısız: ${e.message}');
    } on FirebaseAuthException catch (e) {
      throw _handleAuthException(e);
    } catch (e) {
      throw Exception('Apple ile giriş başarısız: $e');
    }
  }

  /// Ends this app's access to the user's Apple account before the Cleanza
  /// account is deleted; Apple asks for it from apps with Apple sign-in.
  /// Shows Apple's own sheet, because the revocation needs a fresh code.
  /// Never blocks the deletion: cancelling or an error only skips this step.
  Future<void> revokeAppleAccess() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.iOS) return;
    final providers = _auth.currentUser?.providerData ?? const <UserInfo>[];
    if (!providers.any((info) => info.providerId == 'apple.com')) return;
    try {
      final credential = await SignInWithApple.getAppleIDCredential(
        scopes: const [],
      );
      await _auth.revokeTokenWithAuthorizationCode(
        credential.authorizationCode,
      );
    } catch (e) {
      debugPrint('Apple access was not revoked: $e');
    }
  }

  Future<bool> _isActiveStaffAccount(String uid) async {
    final authority = await StaffAuthorityService.resolveCurrent();
    return authority?.canAccessCrm == true && authority!.authUser.uid == uid;
  }

  Future<UserModel?> _resolvePostLoginUserModel(
    User authUser, {
    String? preferredUserType,
  }) async {
    final existingUser = await getUserById(authUser.uid);
    if (existingUser != null) {
      if (preferredUserType == null) return existingUser;
      return _resolveSignInWithRole(
        existingUser: existingUser,
        requestedUserType: preferredUserType,
      );
    }

    final email = authUser.email?.trim().toLowerCase() ?? '';
    if (TestAccountConstants.isMatrixEmail(email)) {
      throw Exception(
        'Test hesabı profili eksik. Test Araçları üzerinden hesapları yeniden oluşturun.',
      );
    }

    final authority = await StaffAuthorityService.resolveCurrent(
      authUser: authUser,
    );
    if (authority?.canAccessCrm == true) {
      print(
        '[StaffRouting][AuthService] active staff sign-in without users/${authUser.uid} — '
        'post-login routes to CRM',
      );
      final fallbackType = preferredUserType ?? 'customer';
      return UserModel(
        uid: authUser.uid,
        email: authUser.email ?? '',
        displayName:
            authUser.displayName ?? authUser.email?.split('@').first ?? 'Staff',
        photoUrl: authUser.photoURL,
        userType: fallbackType,
        roles: [fallbackType],
        isCustomer: fallbackType == 'customer',
        isProvider: fallbackType == 'provider',
        createdAt: DateTime.now(),
      );
    }

    return null;
  }

  Future<UserModel> _resolveSignInWithRole({
    required UserModel existingUser,
    required String requestedUserType,
  }) async {
    if (await _isActiveStaffAccount(existingUser.uid)) {
      print(
        '[StaffRouting][AuthService] active staff sign-in — '
        'skipping role switch to $requestedUserType; post-login routes to CRM',
      );
      return existingUser;
    }

    return StrictSuperTestLoginWritePolicy.resolveAndApply(
      loginUser: existingUser,
      requestedUserType: requestedUserType,
      readAuthoritativeUser: () => getUserById(existingUser.uid),
      writeUserFields: (fields) =>
          _firestore.collection('users').doc(existingUser.uid).update(fields),
    );
  }

  // Nonce oluşturma
  String _generateNonce([int length = 32]) {
    const charset =
        '0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._';
    final random = Random.secure();
    return List.generate(
      length,
      (_) => charset[random.nextInt(charset.length)],
    ).join();
  }

  // SHA256 hash
  String _sha256ofString(String input) {
    final bytes = utf8.encode(input);
    final digest = sha256.convert(bytes);
    return digest.toString();
  }

  // Auth hatalarını Türkçe'ye çevirir
  String _handleAuthException(FirebaseAuthException e) {
    switch (e.code) {
      case 'weak-password':
        return 'Şifre çok zayıf. Lütfen daha güçlü bir şifre seçin.';
      case 'email-already-in-use':
        return 'Bu e-posta adresi zaten kullanılıyor.';
      case 'user-not-found':
        return 'Bu e-posta adresine kayıtlı kullanıcı bulunamadı.';
      case 'wrong-password':
        return 'Yanlış şifre. Lütfen tekrar deneyin.';
      case 'invalid-email':
        return 'Geçersiz e-posta adresi.';
      case 'user-disabled':
        return 'Bu kullanıcı hesabı devre dışı bırakılmış.';
      case 'too-many-requests':
        return 'Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.';
      case 'operation-not-allowed':
        return 'Bu işlem şu anda izin verilmiyor.';
      case 'credential-already-in-use':
        return 'Bu numara veya hesap başka bir kullanıcıda kayıtlı.';
      case 'account-exists-with-different-credential':
        return 'Bu e-posta adresi ile daha önce farklı bir yöntemle (Google/Apple/Email) giriş yapılmış.';
      default:
        return 'Bir hata oluştu: ${e.message}';
    }
  }
}
