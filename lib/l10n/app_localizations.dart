import 'package:flutter/material.dart';

/// App Localizations
/// Çoklu dil desteği için kullanılır
class AppLocalizations {
  final Locale locale;

  AppLocalizations(this.locale);

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  // Dil dosyaları
  static final Map<String, Map<String, String>> _localizedValues = {
    'tr': {
      // Auth
      'login': 'Giriş Yap',
      'signup': 'Kayıt Ol',
      'email': 'E-posta',
      'password': 'Şifre',
      'forgot_password': 'Şifremi Unuttum',
      'login_button': 'GİRİŞ YAP',
      'signup_button': 'KAYIT OL',
      'or': 'veya',
      
      // Home
      'welcome': 'Hoş Geldiniz',
      'search': 'Ara',
      'categories': 'Kategoriler',
      'services': 'Platformdaki hizmet kategorileri',
      'providers': 'Ustalar',
      
      // Jobs
      'create_job': 'İş İlanı Oluştur',
      'my_jobs': 'İşlerim',
      'job_title': 'İş Başlığı',
      'job_description': 'Açıklama',
      'budget': 'Bütçe',
      'urgent': 'Acil',
      'submit': 'Gönder',
      
      // Notifications
      'notifications': 'Bildirimler',
      'new_offer': 'Yeni Teklif',
      'job_accepted': 'İş Kabul Edildi',
      'job_completed': 'İş Tamamlandı',
      
      // Common
      'save': 'Kaydet',
      'cancel': 'İptal',
      'delete': 'Sil',
      'edit': 'Düzenle',
      'loading': 'Yükleniyor...',
      'error': 'Hata',
      'success': 'Başarılı',
      'ok': 'Tamam',
    },
    'en': {
      // Auth
      'login': 'Login',
      'signup': 'Sign Up',
      'email': 'Email',
      'password': 'Password',
      'forgot_password': 'Forgot Password',
      'login_button': 'LOGIN',
      'signup_button': 'SIGN UP',
      'or': 'or',
      
      // Home
      'welcome': 'Welcome',
      'search': 'Search',
      'categories': 'Categories',
      'services': 'Services on our platform',
      'providers': 'Providers',
      
      // Jobs
      'create_job': 'Create Job',
      'my_jobs': 'My Jobs',
      'job_title': 'Job Title',
      'job_description': 'Description',
      'budget': 'Budget',
      'urgent': 'Urgent',
      'submit': 'Submit',
      
      // Notifications
      'notifications': 'Notifications',
      'new_offer': 'New Offer',
      'job_accepted': 'Job Accepted',
      'job_completed': 'Job Completed',
      
      // Common
      'save': 'Save',
      'cancel': 'Cancel',
      'delete': 'Delete',
      'edit': 'Edit',
      'loading': 'Loading...',
      'error': 'Error',
      'success': 'Success',
      'ok': 'OK',
    },
  };

  String translate(String key) {
    return _localizedValues[locale.languageCode]?[key] ?? key;
  }

  // Getter methods
  String get login => translate('login');
  String get signup => translate('signup');
  String get email => translate('email');
  String get password => translate('password');
  String get welcome => translate('welcome');
  String get search => translate('search');
  String get categories => translate('categories');
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) {
    return ['tr', 'en'].contains(locale.languageCode);
  }

  @override
  Future<AppLocalizations> load(Locale locale) async {
    return AppLocalizations(locale);
  }

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

