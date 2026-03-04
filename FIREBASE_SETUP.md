# 🔥 Firebase Console Kurulum Rehberi - Cleanza

Bu rehber, Firebase Console'da proje oluşturmaktan başlayarak tüm adımları detaylıca açıklar.

---

## 📋 ADIM 1: Firebase Console'a Giriş

1. Tarayıcınızda şu adrese gidin: **https://console.firebase.google.com**
2. Google hesabınızla giriş yapın (Cleanza projesi için kullandığınız Google hesabı)

---

## 📋 ADIM 2: Yeni Proje Oluşturma

### 2.1. Proje Oluşturma Butonuna Tıklayın
- Ana sayfada **"Proje ekle"** veya **"Add project"** butonuna tıklayın
- Eğer ilk projenizse, direkt olarak proje oluşturma ekranına yönlendirilirsiniz

### 2.2. Proje Adını Girin
- **Proje adı**: `Cleanza` (veya istediğiniz isim)
  - Bu isim sadece Firebase Console'da görünecek
  - Uygulama içinde görünmez
  - Daha sonra değiştirilebilir

### 2.3. Google Analytics (İsteğe Bağlı) ⚠️
**ÖNEMLİ**: Bu ekranda Analytics'i açıp kapatabilirsiniz. İki seçeneğiniz var:

**Ekranda gördüğünüz:**
- Başlık: "Google Analytics for your Firebase project"
- Toggle switch: "Enable Google Analytics for this project" (şu anda AÇIK - mavi)
- Altta: "Continue" butonu

**Seçenek A: Analytics'i Kapatmak (Geliştirme için önerilen)**
- **Toggle switch'i KAPATIN** (mavi yerine gri olacak)
- Ardından **"Continue"** butonuna tıklayın
- Firebase Authentication ve Firestore için Analytics gerekli değildir
- Daha sonra isterseniz Analytics'i ekleyebilirsiniz

**Seçenek B: Analytics'i Açık Bırakmak (Önerilen - Üretim için)**
- Toggle switch **AÇIK** kalabilir (şu anki durum gibi)
- **"Continue"** butonuna tıklayın
- Sonraki ekranda Analytics hesabı seçimi yapılır

### 2.4. Analytics Hesabı Seçimi (Eğer Analytics açıksa)
- Yeni bir Analytics hesabı oluşturabilir veya mevcut hesabı seçebilirsiniz
- Hesap adı: `Cleanza` (veya istediğiniz isim)
- Analytics location: **"United States"** veya size yakın bir bölge
- **"Create project"** butonuna tıklayın

### 2.4. Proje Oluşturma Onayı
- **"Proje oluştur"** veya **"Create project"** butonuna tıklayın
- Firebase projeyi oluşturmaya başlar (1-2 dakika sürebilir)
- "Proje oluşturuldu!" mesajını görünce **"Devam et"** butonuna tıklayın

---

## 📋 ADIM 3: Android Uygulaması Ekleme

### 3.1. Android Uygulaması Ekleme Başlatma
- Firebase Console ana sayfasında **Android ikonu** (🤖) tıklayın
- Veya sol menüden **"Project Settings" > "Your apps"** bölümüne gidin ve **"Add app"** > **"Android"** seçin

### 3.2. Android Package Name Girme
- **Android package name**: `com.birtakimyazilim.cleanza`
  - Bu değer, `android/app/build.gradle.kts` dosyasındaki `applicationId` ile aynı olmalıdır
  - Kontrol etmek için: Proje klasöründe `android/app/build.gradle.kts` dosyasını açın ve `applicationId = "com.birtakimyazilim.cleanza"` satırını kontrol edin

### 3.3. App nickname ve Debug signing certificate (İsteğe Bağlı)
- **App nickname**: `Cleanza Android` (opsiyonel, boş bırakılabilir)
- **Debug signing certificate SHA-1**: Şimdilik boş bırakabilirsiniz
  - Google Sign In kullanacaksanız daha sonra eklenebilir

### 3.4. Register App
- **"Register app"** butonuna tıklayın

### 3.5. google-services.json Dosyasını İndirme
- **Adım 2** ekranında **"Download google-services.json"** butonuna tıklayın
- Dosya bilgisayarınıza indirilecek
- **ÖNEMLİ**: Bu dosyayı kopyalayacağınız yer:
  ```
  android/app/google-services.json
  ```

### 3.6. google-services.json Dosyasını Projeye Ekleme
1. İndirdiğiniz `google-services.json` dosyasını bulun (genellikle Downloads klasöründe)
2. Bu dosyayı kopyalayın
3. Proje klasörünüzde şu yola yapıştırın:
   ```
   cleanza/android/app/google-services.json
   ```
4. Dosyanın doğru yerde olduğundan emin olun:
   - ✅ Doğru: `android/app/google-services.json`
   - ❌ Yanlış: `android/google-services.json` (yukarıda olmamalı)
   - ❌ Yanlış: `google-services.json` (root'ta olmamalı)

### 3.7. build.gradle Dosyaları Otomatik Güncellendi ✅
- ✅ `android/settings.gradle.kts` dosyasına Google Services plugin eklendi
- ✅ `android/app/build.gradle.kts` dosyasına Google Services plugin eklendi
- Bu değişiklikler otomatik olarak yapıldı, manuel bir işlem gerekmiyor!

### 3.8. Next Adımlarını Geçme
- Firebase Console'da **"Next"** butonlarına tıklayarak devam edin
- Son adımda **"Continue to console"** butonuna tıklayın

---

## 📋 ADIM 4: iOS Uygulaması Ekleme (Opsiyonel - Mac gerektirir)

> **Not**: Eğer sadece Android üzerinde çalışacaksanız bu adımı atlayabilirsiniz.

### 4.1. iOS Uygulaması Ekleme
- Firebase Console ana sayfasında **iOS ikonu** (🍎) tıklayın

### 4.2. iOS Bundle ID Girme
- **iOS bundle ID**: `com.birtakimyazilim.cleanza`
  - Bu değer, Xcode'da `ios/Runner.xcodeproj` projesindeki Bundle Identifier ile aynı olmalıdır

### 4.3. App nickname (İsteğe Bağlı)
- **App nickname**: `Cleanza iOS` (opsiyonel)

### 4.4. Register App
- **"Register app"** butonuna tıklayın

### 4.5. GoogleService-Info.plist Dosyasını İndirme
- **Adım 2** ekranında **"Download GoogleService-Info.plist"** butonuna tıklayın

### 4.6. GoogleService-Info.plist Dosyasını Projeye Ekleme
1. İndirdiğiniz `GoogleService-Info.plist` dosyasını bulun
2. Xcode'u açın: `open ios/Runner.xcworkspace`
3. Sol panelde `Runner` klasörüne sağ tıklayın
4. **"Add Files to Runner..."** seçin
5. İndirdiğiniz `GoogleService-Info.plist` dosyasını seçin
6. ✅ **"Copy items if needed"** işaretli olsun
7. ✅ **"Runner"** target seçili olsun
8. **"Add"** butonuna tıklayın
9. Dosyanın `ios/Runner/GoogleService-Info.plist` yolunda olduğundan emin olun

---

## 📋 ADIM 5: Authentication (Kimlik Doğrulama) Ayarları

### 5.1. Authentication'ı Etkinleştirme
1. Sol menüden **"Authentication"** sekmesine tıklayın
2. **"Get started"** butonuna tıklayın

### 5.2. Sign-in Method'ları Ayarlama
1. **"Sign-in method"** sekmesine tıklayın
2. **"Email/Password"** satırına tıklayın
3. **"Enable"** toggle'ını **AÇIK** yapın
4. **"Email link (passwordless sign-in)"** seçeneğini şimdilik kapalı bırakabilirsiniz
5. **"Save"** butonuna tıklayın

### 5.3. Google Sign-In (İsteğe Bağlı - Gelecekte)
- Eğer Google ile giriş eklemek isterseniz:
  1. **"Google"** satırına tıklayın
  2. **"Enable"** toggle'ını açın
  3. Support email seçin
  4. **"Save"** butonuna tıklayın

---

## 📋 ADIM 6: Firestore Database Oluşturma

### 6.1. Firestore Database Başlatma
1. Sol menüden **"Firestore Database"** sekmesine tıklayın
2. **"Create database"** butonuna tıklayın

### 6.2. Security Rules Seçimi
- İki seçenek sunulur:
  - **"Start in production mode"**: Üretim modu (güvenli, ancak geliştirme için zor)
  - **"Start in test mode"**: Test modu (30 gün geçerli, geliştirme için ideal)
  
- **Şimdilik "Start in test mode" seçin** (geliştirme için)
- Test modunda, 30 gün boyunca tüm okuma/yazma işlemleri izin verilir

### 6.3. Database Location Seçimi
- **Location**: En yakın bölgeyi seçin
  - Türkiye için: **`europe-west1`** (Belgium) veya **`europe-central2`** (Warsaw)
  - Seçtiğiniz bölgeyi değiştiremezsiniz, dikkatli seçin!
- **"Enable"** butonuna tıklayın
- Firestore database oluşturulması 1-2 dakika sürebilir

### 6.4. Security Rules Güncelleme (Önerilen)
1. Firestore Database sayfasında **"Rules"** sekmesine tıklayın
2. Aşağıdaki kuralları yapıştırın (geliştirme için basit versiyon):

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Jobs collection
    match /jobs/{jobId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
        (resource.data.customerId == request.auth.uid || 
         resource.data.providerId == request.auth.uid);
      allow delete: if request.auth != null && 
        resource.data.customerId == request.auth.uid;
    }
    
    // Offers collection
    match /offers/{offerId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
        resource.data.providerId == request.auth.uid;
    }
  }
}
```

3. **"Publish"** butonuna tıklayın

---

## 📋 ADIM 7: Android build.gradle Dosyaları (OTOMATIK YAPILDI ✅)

### 7.1. Otomatik Güncelleme
- ✅ `android/settings.gradle.kts` - Google Services plugin eklendi
- ✅ `android/app/build.gradle.kts` - Google Services plugin eklendi

**Bu adım otomatik olarak tamamlandı!** Manuel bir işlem yapmanıza gerek yok.

---

## 📋 ADIM 8: Test Etme

### 8.1. Uygulamayı Çalıştırma
1. Terminal'de proje klasörüne gidin
2. Şu komutu çalıştırın:
   ```bash
   flutter clean
   flutter pub get
   flutter run
   ```

### 8.2. Hata Kontrolü
- Eğer Firebase initialization hatası alırsanız:
  - `google-services.json` dosyasının doğru yerde olduğunu kontrol edin
  - Android Studio'da projeyi sync edin
  - `flutter clean` ve `flutter pub get` komutlarını çalıştırın

---

## ✅ Kontrol Listesi

Firebase kurulumunun başarılı olduğunu kontrol etmek için:

- [ ] Firebase Console'da proje oluşturuldu
- [ ] Android uygulaması eklendi (package name: `com.birtakimyazilim.cleanza`)
- [ ] `google-services.json` dosyası `android/app/` klasöründe
- [ ] `android/build.gradle.kts` dosyasında Google Services plugin eklendi
- [ ] `android/app/build.gradle.kts` dosyasında Google Services plugin eklendi
- [ ] Authentication etkinleştirildi (Email/Password)
- [ ] Firestore Database oluşturuldu
- [ ] Security Rules güncellendi
- [ ] Uygulama hatasız çalışıyor

---

## 🐛 Yaygın Hatalar ve Çözümleri

### Hata 1: "Default FirebaseApp is not initialized"
**Çözüm**: 
- `google-services.json` dosyasının `android/app/` klasöründe olduğundan emin olun
- Android Studio'da **File > Sync Project with Gradle Files** yapın

### Hata 2: "Package name mismatch"
**Çözüm**: 
- `google-services.json` dosyasını açın ve `package_name` değerinin `com.birtakimyazilim.cleanza` olduğunu kontrol edin
- Firebase Console'da Android uygulamasının package name'ini kontrol edin

### Hata 3: "Firestore permission denied"
**Çözüm**: 
- Firestore Security Rules'un doğru olduğunu kontrol edin
- Authentication'ın etkin olduğundan emin olun

---

## 📞 Yardım

Eğer bir sorunla karşılaşırsanız:
1. Firebase Console'da proje ayarlarını kontrol edin
2. `google-services.json` dosyasının doğru yerde olduğundan emin olun
3. `flutter clean` ve `flutter pub get` komutlarını çalıştırın
4. Hata mesajlarını okuyun ve yukarıdaki çözümlere bakın

