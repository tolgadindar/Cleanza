# 🚀 Production Checklist - Cleanza Uygulaması

Bu doküman, uygulamanızı production'a hazırlamak için yapılması gereken tüm kritik ve önemli görevleri içerir.

---

## 🔴 KRİTİK - MUTLAKA YAPILMALI

### 1. ✅ Security Rules Güncelleme
**Durum:** ⚠️ **DÜZELTİLMELİ**

**Sorun:** `categories` collection için `allow create: if request.auth != null;` kuralı çok gevşek. Herhangi bir giriş yapmış kullanıcı kategori ekleyebilir!

**Çözüm:**
```javascript
match /categories/{categoryId} {
  allow read: if true;
  allow create: if false; // Sadece admin/backend ekleyebilir
  allow update, delete: if false;
}
```

Veya admin kontrolü ekleyin:
```javascript
function isAdmin() {
  return request.auth != null && 
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.userType == 'admin';
}
```

---

### 2. ✅ Production Logging - Print Statements Kaldırma
**Durum:** ⚠️ **DÜZELTİLMELİ**

**Sorun:** `lib/utils/firestore_init.dart` dosyasında `print()` kullanılıyor. Production'da `debugPrint()` kullanılmalı.

**Dosyalar:**
- `lib/utils/firestore_init.dart` - 7 adet `print()`
- `lib/screens/home_screen.dart` - 2 adet `print()`
- `lib/screens/service_detail_screen.dart` - 2 adet `print()`

**Çözüm:** Tüm `print()` çağrılarını `debugPrint()` veya logging service ile değiştirin.

---

### 3. ✅ Android App Signing (Release Build)
**Durum:** ❌ **YAPILMADI**

**Sorun:** `android/app/build.gradle.kts` dosyasında release build hala debug key kullanıyor:
```kotlin
release {
    signingConfig = signingConfigs.getByName("debug") // ⚠️ TEHLİKELİ!
}
```

**Çözüm:**
1. Release keystore oluşturun:
   ```bash
   keytool -genkey -v -keystore ~/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
2. `android/key.properties` dosyası oluşturun (`.gitignore`'a eklenmiş)
3. `build.gradle.kts` dosyasını güncelleyin

---

### 4. ✅ iOS App Signing & Provisioning
**Durum:** ⚠️ **KONTROL EDİLMELİ**

**Yapılması gerekenler:**
- Apple Developer hesabı ile provisioning profile oluşturun
- Xcode'da signing & capabilities ayarlarını yapın
- Push Notifications capability ekleyin (ileride gerekebilir)

---

### 5. ✅ Error Handling İyileştirme
**Durum:** ⚠️ **İYİLEŞTİRİLMELİ**

**Sorunlar:**
- Bazı try-catch bloklarında hatalar sessizce yutuluyor
- Kullanıcıya anlamlı hata mesajları gösterilmiyor
- Network hataları için özel handling yok

**Öneriler:**
- Global error handler ekleyin
- Firebase hataları için özel mesajlar
- Offline durumu için bilgilendirme

---

### 6. ✅ Input Validation
**Durum:** ⚠️ **İYİLEŞTİRİLMELİ**

**Yapılması gerekenler:**
- Email format kontrolü
- Şifre güçlülük kontrolü
- Telefon numarası format kontrolü
- Budget değerleri kontrolü (negatif olmamalı)

---

## 🟡 ÖNEMLİ - ÖNERİLEN

### 7. ✅ Firebase Crashlytics Entegrasyonu
**Durum:** ❌ **EKLENMEMİŞ**

**Neden önemli:**
- Production'da crash'leri takip etmek için kritik
- Kullanıcı raporlarına göre sorun tespiti

**Nasıl eklenir:**
```yaml
# pubspec.yaml
dependencies:
  firebase_crashlytics: ^4.1.3
```

```dart
// main.dart
import 'package:firebase_crashlytics/firebase_crashlytics.dart';

FlutterError.onError = FirebaseCrashlytics.instance.recordFlutterFatalError;
```

---

### 8. ✅ Firebase Analytics Entegrasyonu
**Durum:** ❌ **EKLENMEMİŞ**

**Neden önemli:**
- Kullanıcı davranışlarını anlamak
- Özellik kullanım istatistikleri
- Conversion tracking

**Nasıl eklenir:**
```yaml
# pubspec.yaml
dependencies:
  firebase_analytics: ^11.3.3
```

---

### 9. ✅ Offline Support (Firestore Persistence)
**Durum:** ⚠️ **KONTROL EDİLMELİ**

**Yapılması gerekenler:**
Firestore offline persistence'ın aktif olduğundan emin olun:
```dart
// main.dart
FirebaseFirestore.instance.settings = const Settings(
  persistenceEnabled: true,
  cacheSizeBytes: Settings.CACHE_SIZE_UNLIMITED,
);
```

**Not:** Android'de varsayılan olarak aktif, iOS'te kontrol edilmeli.

---

### 10. ✅ Environment Configuration (Dev/Staging/Prod)
**Durum:** ❌ **YOK**

**Neden önemli:**
- Development ve production Firebase projelerini ayırmak
- API endpoint'lerini değiştirmek
- Feature flags

**Öneriler:**
- `flutter_dotenv` paketi kullanın
- `.env.dev`, `.env.prod` dosyaları oluşturun
- Firebase projelerini ayırın

---

### 11. ✅ Image Upload & Firebase Storage
**Durum:** ❌ **YOK**

**Eksik özellikler:**
- İş fotoğrafları yükleme
- Profil fotoğrafı yükleme
- Firebase Storage entegrasyonu

**Yapılması gerekenler:**
```yaml
# pubspec.yaml
dependencies:
  firebase_storage: ^12.3.4
  image_picker: ^1.1.2
```

---

### 12. ✅ Push Notifications (FCM)
**Durum:** ❌ **YOK**

**Neden önemli:**
- İş teklifleri bildirimleri
- Mesaj bildirimleri
- İş durumu güncellemeleri

**Yapılması gerekenler:**
```yaml
# pubspec.yaml
dependencies:
  firebase_messaging: ^15.1.3
```

---

### 13. ✅ Rate Limiting & Abuse Prevention
**Durum:** ❌ **YOK**

**Yapılması gerekenler:**
- Cloud Functions ile rate limiting
- Tekrarlayan iş ilanı kontrolü
- Spam önleme

---

### 14. ✅ Deep Linking
**Durum:** ❌ **YOK**

**Yapılması gerekenler:**
- İş detayı linkleri
- Profil linkleri
- App Store/Play Store redirect

---

### 15. ✅ Performance Optimization
**Durum:** ⚠️ **İYİLEŞTİRİLEBİLİR**

**Yapılması gerekenler:**
- ListView yerine ListView.builder kullanın (zaten kullanılıyor ✅)
- Image caching (cached_network_image)
- Lazy loading
- Pagination (çok sayıda iş ilanı için)

---

### 16. ✅ Testing
**Durum:** ❌ **YOK**

**Yapılması gerekenler:**
- Unit testler
- Widget testleri
- Integration testler
- Firebase emulator testleri

---

## 🟢 İYİLEŞTİRME - OPSIYONEL

### 17. ✅ App Icon & Splash Screen
**Durum:** ⚠️ **KONTROL EDİLMELİ**
- `flutter_launcher_icons` yapılandırılmış ✅
- Splash screen kontrol edilmeli

### 18. ✅ Localization (i18n)
**Durum:** ❌ **YOK**
- Çoklu dil desteği
- `flutter_localizations` paketi

### 19. ✅ Accessibility (a11y)
**Durum:** ⚠️ **İYİLEŞTİRİLEBİLİR**
- Semantic labels
- Screen reader desteği
- Yüksek kontrast modu

### 20. ✅ CI/CD Pipeline
**Durum:** ❌ **YOK**
- GitHub Actions / GitLab CI
- Otomatik build
- Otomatik test
- Otomatik deployment

---

## 📋 ÖNCELİK SIRASI

### Hemen Yapılmalı (Production'a çıkmadan önce):
1. ✅ Security Rules düzeltme
2. ✅ Print statements kaldırma
3. ✅ Android/iOS app signing
4. ✅ Error handling iyileştirme
5. ✅ Input validation

### Kısa Vadede (İlk ay):
6. ✅ Crashlytics
7. ✅ Analytics
8. ✅ Offline support kontrolü
9. ✅ Environment configuration
10. ✅ Image upload

### Orta Vadede (3 ay):
11. ✅ Push notifications
12. ✅ Rate limiting
13. ✅ Deep linking
14. ✅ Testing
15. ✅ Performance optimization

---

## 🔧 Hızlı Düzeltmeler

### 1. Print Statements Düzeltme
```bash
# Tüm print() çağrılarını bulun
grep -r "print(" lib/

# Manuel olarak debugPrint() ile değiştirin
# veya logging service ekleyin
```

### 2. Security Rules Düzeltme
`FIRESTORE_SECURITY_RULES.txt` dosyasındaki `categories` kuralını güncelleyin:
```javascript
allow create: if false; // Production'da sadece backend ekleyebilir
```

### 3. App Signing (Android)
`android/app/build.gradle.kts` dosyasını production signing için güncelleyin.

---

## ✅ Kontrol Listesi

- [ ] Security Rules güncellendi
- [ ] Print statements kaldırıldı
- [ ] Android release signing yapılandırıldı
- [ ] iOS provisioning profile hazır
- [ ] Error handling iyileştirildi
- [ ] Input validation eklendi
- [ ] Crashlytics eklendi
- [ ] Analytics eklendi
- [ ] Offline support kontrol edildi
- [ ] Environment configuration yapıldı
- [ ] Image upload eklendi
- [ ] Push notifications eklendi
- [ ] Rate limiting eklendi
- [ ] Deep linking eklendi
- [ ] Testing yapıldı
- [ ] Performance optimize edildi

---

## 📞 Destek

Sorularınız için:
- Firebase dokümantasyonu: https://firebase.google.com/docs
- Flutter production guide: https://flutter.dev/docs/deployment

