import 'package:flutter/material.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../../utils/feedback_utils.dart';

class GlobalErrorHandler {
  static void handleError(Object error, StackTrace? stackTrace, {BuildContext? context}) {
    debugPrint('Global Error Caught: $error');
    if (stackTrace != null) {
      debugPrint('Stack Trace: $stackTrace');
    }

    String message = _getFriendlyMessage(error);

    if (context != null) {
      showThemedSnackBar(context, message, type: FeedbackType.error);
    }
  }

  static String _getFriendlyMessage(Object error) {
    if (error is FirebaseAuthException) {
      switch (error.code) {
        case 'user-not-found':
          return 'Kullanıcı bulunamadı.';
        case 'wrong-password':
          return 'Hatalı şifre.';
        case 'email-already-in-use':
          return 'Bu e-posta adresi zaten kullanımda.';
        case 'invalid-email':
          return 'Geçersiz e-posta adresi.';
        case 'weak-password':
          return 'Şifre çok zayıf.';
        case 'network-request-failed':
          return 'İnternet bağlantınızı kontrol edin.';
        default:
          return 'Giriş işlemi sırasında bir hata oluştu: ${error.message}';
      }
    } else if (error is FirebaseException) {
      switch (error.code) {
        case 'permission-denied':
          return 'Bu işlemi yapmaya yetkiniz yok.';
        case 'unavailable':
          return 'Servis şu an kullanılamıyor, lütfen daha sonra tekrar deneyin.';
        default:
          return 'Veritabanı hatası: ${error.message}';
      }
    } else if (error is Exception) {
      String errStr = error.toString();
      if (errStr.contains('SocketException')) {
        return 'İnternet bağlantısı yok.';
      }
      return 'Bir hata oluştu. Lütfen tekrar deneyin.';
    }
    
    return 'Beklenmedik bir hata oluştu.';
  }
}
