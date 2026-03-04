# 🍎 iOS Firebase Kurulum Rehberi - Cleanza

Bu rehber, iOS için Firebase entegrasyonunu sıfırdan, hiçbir adımı atlamadan detaylıca açıklar.

---

## 📋 ÖN HAZIRLIK

### Gereksinimler:
- ✅ Mac bilgisayar (Xcode sadece macOS'ta çalışır)
- ✅ Xcode yüklü olmalı (App Store'dan ücretsiz indirilebilir)
- ✅ CocoaPods yüklü olmalı (Flutter iOS için otomatik yüklenir)
- ✅ Firebase Console'da proje oluşturulmuş olmalı

---

## 📋 ADIM 1: Firebase Console'da iOS Uygulaması Ekleme

### 1.1. Firebase Console'a Giriş
1. Tarayıcınızda şu adrese gidin: **https://console.firebase.google.com**
2. Cleanza projenizi seçin (eğer zaten açıksa bu adımı atlayın)

### 1.2. iOS Uygulaması Ekleme Başlatma
1. Firebase Console ana sayfasında (Project Overview)
2. Uygulama kartlarının olduğu bölümde **🍎 iOS ikonu** bulun
3. **iOS ikonuna tıklayın**
   - Alternatif yol: Sol menüden **⚙️ Project Settings** > **"Your apps"** sekmesi > **"+ Add app"** > **"iOS"**

### 1.3. iOS Bundle ID Girme
1. Ekranda **"Register your app with Firebase"** başlığı görünecek
2. **"iOS bundle ID"** alanına şunu girin:
   ```
   com.birtakimyazilim.cleanza
   ```
   ⚠️ **ÖNEMLİ**: Bu değer iOS projenizdeki Bundle Identifier ile **TAM OLARAK AYNI** olmalıdır!

3. **"App nickname"** alanı (Opsiyonel):
   - Buraya `Cleanza iOS` yazabilirsiniz veya boş bırakabilirsiniz
   - Bu sadece Firebase Console'da görünür, uygulamanızı etkilemez

4. **"App Store ID"** alanı:
   - Şimdilik **boş bırakın** (henüz App Store'da yoksa)
   - Daha sonra App Store'da uygulama oluşturduğunuzda ekleyebilirsiniz

### 1.4. Register App
1. Tüm bilgileri girdikten sonra sağ alttaki **"Register app"** butonuna tıklayın
2. Firebase iOS uygulamanızı kaydedecek (1-2 saniye sürer)

---

## 📋 ADIM 2: GoogleService-Info.plist Dosyasını İndirme

### 2.1. İndirme Ekranı
1. **"Step 2: Add Firebase SDK"** ekranı açılacak
2. Bu ekranda **"Download GoogleService-Info.plist"** butonunu göreceksiniz
3. **"Download GoogleService-Info.plist"** butonuna tıklayın
4. Dosya bilgisayarınıza indirilecek
   - Genellikle **Downloads** klasörüne iner
   - Dosya adı: `GoogleService-Info.plist`

### 2.2. Dosyayı Kontrol Etme
1. İndirilen `GoogleService-Info.plist` dosyasını bulun
2. Dosyayı açarak (metin editörü ile) içeriğini kontrol edin
3. Dosyanın içinde şunları görmelisiniz:
   ```xml
   <key>PROJECT_ID</key>
   <string>your-project-id</string>
   <key>BUNDLE_ID</key>
   <string>com.birtakimyazilim.cleanza</string>
   ```
   - BUNDLE_ID değerinin doğru olduğundan emin olun

---

## 📋 ADIM 3: Xcode'u Açma

### 3.1. iOS Workspace Dosyasını Bulma
1. Terminal'i açın (Spotlight'ta "Terminal" yazın)
2. Proje klasörünüze gidin:
   ```bash
   cd /Users/mertuzel/cleanza
   ```
3. iOS workspace dosyasının yolunu kontrol edin:
   ```bash
   ls ios/
   ```
   - Şu dosyayı görmelisiniz: `Runner.xcworkspace`

### 3.2. Xcode'u Terminal'den Açma (Önerilen Yöntem)
Terminal'de şu komutu çalıştırın:
```bash
open ios/Runner.xcworkspace
```
⚠️ **ÖNEMLİ**: `.xcworkspace` dosyasını açmalısınız, `.xcodeproj` değil! (CocoaPods kullanıyoruz)

### 3.3. Alternatif: Xcode'u Manuel Açma
1. Xcode uygulamasını açın (Applications klasöründen veya Spotlight'tan)
2. Xcode açıldığında: **File** > **Open...**
3. Şu dosyayı seçin: `cleanza/ios/Runner.xcworkspace`
4. **"Open"** butonuna tıklayın

### 3.4. Xcode Yüklenmesi
1. Xcode projeyi açmaya başlayacak
2. İlk açılışta "Building index" işlemi başlayabilir (1-2 dakika sürebilir)
3. Sol panelde (Navigator) proje yapısını göreceksiniz

---

## 📋 ADIM 4: GoogleService-Info.plist Dosyasını Xcode'a Ekleme

### 4.1. Navigator'da Runner Klasörünü Bulma
1. Xcode'un sol panelinde (Navigator - ⌘1 tuşu ile açılır/kapanır)
2. En üstte **"Runner"** projesini göreceksiniz
3. **"Runner"** klasörünün altında birçok dosya var
4. **"Runner"** klasörünü bulun (sarı klasör ikonu)

### 4.2. GoogleService-Info.plist Dosyasını Ekleme

**Yöntem 1: Drag & Drop (En Kolay)**
1. Finder'da indirdiğiniz `GoogleService-Info.plist` dosyasını bulun
2. Dosyayı **sürükleyip bırakın** (drag & drop) Xcode'un sol panelindeki **"Runner"** klasörünün **ÜZERİNE**
3. Bir dialog kutusu açılacak:
   - ✅ **"Copy items if needed"** checkbox'ını **İŞARETLEYİN** (önemli!)
   - ✅ **"Add to targets: Runner"** checkbox'ının işaretli olduğundan emin olun
   - **"Finish"** veya **"Add"** butonuna tıklayın

**Yöntem 2: Right-Click Menu**
1. Xcode'da sol panelde **"Runner"** klasörüne **sağ tıklayın**
2. Açılan menüden **"Add Files to Runner..."** seçeneğini seçin
3. Açılan dosya seçici penceresinde indirdiğiniz `GoogleService-Info.plist` dosyasını bulun
4. Dosyayı seçin
5. Dialog kutusunda:
   - ✅ **"Copy items if needed"** checkbox'ını **İŞARETLEYİN**
   - ✅ **"Add to targets: Runner"** checkbox'ının işaretli olduğundan emin olun
6. **"Add"** butonuna tıklayın

### 4.3. Dosyanın Doğru Yerde Olduğunu Kontrol Etme
1. Sol panelde **"Runner"** klasörünün altında
2. **"GoogleService-Info.plist"** dosyasını görmelisiniz
3. Dosya ikonu mavi renkte bir dosya olmalı (plist dosyası)
4. Dosyanın konumu şöyle olmalı:
   ```
   Runner/
     ├── AppDelegate.swift
     ├── GoogleService-Info.plist  ← BURADA OLMALI
     ├── Info.plist
     └── ...
   ```

### 4.4. Dosyanın Target'a Eklendiğini Kontrol Etme
1. Sol panelde **"GoogleService-Info.plist"** dosyasına tıklayın
2. Sağ panelde (Inspector - ⌘⌥1) **"Target Membership"** bölümünü bulun
3. **"Runner"** checkbox'ının **işaretli** olduğundan emin olun
   - Eğer işaretli değilse, işaretleyin

---

## 📋 ADIM 5: Firebase iOS SDK'nın Yüklenmesini Kontrol Etme

### 5.1. Podfile Kontrolü
Flutter projelerinde CocoaPods otomatik olarak Firebase paketlerini yönetir. Kontrol edelim:

1. Terminal'de proje klasörüne gidin:
   ```bash
   cd /Users/mertuzel/cleanza
   ```
2. iOS klasörüne gidin:
   ```bash
   cd ios
   ```
3. Podfile dosyasını kontrol edin:
   ```bash
   cat Podfile
   ```
   - Bu dosyada Firebase paketleri otomatik olarak eklenmiş olmalı (Flutter Firebase plugin'leri sayesinde)

### 5.2. Pod'ları Yükleme/Güncelleme
1. Terminal'de `ios` klasöründeyken şu komutu çalıştırın:
   ```bash
   pod install
   ```
   veya
   ```bash
   pod install --repo-update
   ```
2. Bu işlem birkaç dakika sürebilir
3. İşlem tamamlandığında şu mesajı göreceksiniz:
   ```
   Pod installation complete! There are X dependencies from the Podfile.
   ```

### 5.3. Xcode'u Yeniden Açma (Gerekirse)
1. Eğer Xcode açıksa, kapatın (⌘Q)
2. Terminal'den tekrar açın:
   ```bash
   open ios/Runner.xcworkspace
   ```
   ⚠️ **Yine `.xcworkspace` dosyasını açın, `.xcodeproj` değil!**

---

## 📋 ADIM 6: Bundle Identifier Kontrolü

### 6.1. Bundle Identifier'ı Kontrol Etme
1. Xcode'da sol panelde en üstte **"Runner"** projesine tıklayın (mavi ikon)
2. Orta panelde **"TARGETS"** altında **"Runner"** seçeneğini seçin
3. Üstte **"Signing & Capabilities"** sekmesine tıklayın
4. **"Bundle Identifier"** alanını bulun
5. Değer şu olmalı:
   ```
   com.birtakimyazilim.cleanza
   ```
   ⚠️ **ÖNEMLİ**: Bu değer Firebase Console'da girdiğiniz Bundle ID ile **TAM OLARAK AYNI** olmalıdır!

### 6.2. Bundle Identifier'ı Değiştirme (Gerekirse)
1. Eğer Bundle Identifier farklıysa:
   - **"Bundle Identifier"** alanına `com.birtakimyazilim.cleanza` yazın
   - Xcode otomatik olarak kaydedecek

---

## 📋 ADIM 7: Firebase'i iOS'ta Başlatma (Opsiyonel - Flutter Otomatik Yapıyor)

Flutter Firebase plugin'leri otomatik olarak Firebase'i başlatır, ancak manuel kontrol edebilirsiniz:

### 7.1. AppDelegate.swift Kontrolü
1. Xcode'da sol panelde **"Runner"** klasörü altında **"AppDelegate.swift"** dosyasını bulun
2. Dosyaya tıklayarak açın
3. Dosyanın başında şu import'lar olmalı:
   ```swift
   import UIKit
   import Flutter
   ```
4. Firebase import'u Flutter plugin'leri tarafından otomatik eklenir (görünmeyebilir, bu normal)

### 7.2. Flutter Plugin Registrant Kontrolü
Flutter Firebase plugin'leri `GeneratedPluginRegistrant.swift` dosyası üzerinden otomatik başlatılır. Manuel bir şey yapmanıza gerek yok.

---

## 📋 ADIM 8: Build ve Test Etme

### 8.1. Xcode'da Build Etme
1. Xcode'da üst menüden **Product** > **Clean Build Folder** (⌘⇧K) yapın
2. Ardından **Product** > **Build** (⌘B) yapın
3. Hata yoksa "Build Succeeded" mesajını göreceksiniz

### 8.2. Simulator'de Çalıştırma
1. Xcode'da üstte simulator seçin (örneğin: "iPhone 15 Pro")
2. **Product** > **Run** (⌘R) yapın
3. Uygulama simulator'de açılacak

### 8.3. Flutter ile Çalıştırma (Önerilen)
1. Terminal'de proje root klasörüne gidin:
   ```bash
   cd /Users/mertuzel/cleanza
   ```
2. iOS simulator'ü başlatın (Flutter otomatik başlatır) veya:
   ```bash
   open -a Simulator
   ```
3. Flutter ile çalıştırın:
   ```bash
   flutter run
   ```
   veya belirli bir cihaz için:
   ```bash
   flutter run -d ios
   ```

---

## 📋 ADIM 9: Firebase Bağlantısını Test Etme

### 9.1. Uygulamayı Çalıştırma
1. Uygulamayı simulator veya gerçek cihazda çalıştırın
2. Uygulama açıldığında Firebase başlatılıyor olmalı
3. Eğer bir hata görürseniz, console loglarını kontrol edin

### 9.2. Firebase Console'da Kontrol
1. Firebase Console'a gidin: https://console.firebase.google.com
2. Projenizi seçin
3. Sol menüden **"Authentication"** > **"Users"** sekmesine gidin
4. Şimdilik boş olacak, bu normal (henüz kullanıcı kaydı yok)

---

## ✅ KONTROL LİSTESİ

iOS Firebase kurulumunun başarılı olduğunu kontrol etmek için:

- [ ] Firebase Console'da iOS uygulaması eklendi (Bundle ID: `com.birtakimyazilim.cleanza`)
- [ ] `GoogleService-Info.plist` dosyası indirildi
- [ ] `GoogleService-Info.plist` dosyası `ios/Runner/` klasörüne eklendi
- [ ] Xcode'da dosya görünüyor (sol panelde)
- [ ] Dosyanın Target Membership'ında "Runner" işaretli
- [ ] Bundle Identifier doğru (`com.birtakimyazilim.cleanza`)
- [ ] `pod install` komutu çalıştırıldı ve başarılı oldu
- [ ] Xcode'da build başarılı (hata yok)
- [ ] Uygulama simulator'de çalışıyor
- [ ] Firebase initialization hatası yok

---

## 🐛 YAYGIN HATALAR VE ÇÖZÜMLERİ

### Hata 1: "GoogleService-Info.plist file not found"
**Çözüm**: 
- Dosyanın `ios/Runner/GoogleService-Info.plist` yolunda olduğundan emin olun
- Xcode'da dosyayı silip tekrar ekleyin
- "Copy items if needed" checkbox'ını işaretleyin

### Hata 2: "Bundle ID mismatch"
**Çözüm**: 
- Xcode'da Bundle Identifier'ı kontrol edin: `com.birtakimyazilim.cleanza`
- Firebase Console'daki Bundle ID ile aynı olmalı
- `GoogleService-Info.plist` dosyasını açın ve `BUNDLE_ID` değerini kontrol edin

### Hata 3: "No such module 'FirebaseCore'"
**Çözüm**: 
- Terminal'de `ios` klasörüne gidin
- `pod install` komutunu çalıştırın
- Xcode'u kapatıp `.xcworkspace` dosyasını tekrar açın

### Hata 4: "The file couldn't be opened because you don't have permission"
**Çözüm**: 
- Xcode'u tamamen kapatın
- Terminal'den `pod deintegrate` çalıştırın
- Ardından `pod install` çalıştırın
- Xcode'u `.xcworkspace` dosyası ile açın

### Hata 5: Build hatası
**Çözüm**: 
- Xcode'da **Product** > **Clean Build Folder** (⌘⇧K) yapın
- `flutter clean` komutunu çalıştırın
- `cd ios && pod install && cd ..` çalıştırın
- `flutter pub get` çalıştırın
- Tekrar build edin

---

## 📝 ÖNEMLİ NOTLAR

1. **`.xcworkspace` vs `.xcodeproj`**: 
   - Her zaman **`.xcworkspace`** dosyasını açın (CocoaPods kullandığımız için)
   - `.xcodeproj` dosyasını açarsanız Firebase bağlantısı çalışmaz

2. **Bundle ID**: 
   - Bundle ID Firebase Console'da girdiğiniz ile **TAM OLARAK AYNI** olmalıdır
   - Büyük/küçük harf duyarlıdır

3. **GoogleService-Info.plist**: 
   - Bu dosya her Firebase projesi için farklıdır
   - Dosyayı başka bir projede kullanmayın
   - Dosyayı Git'e eklemek istiyorsanız ekleyebilirsiniz (gizli bilgi içermez, ama genelde .gitignore'a eklenir)

4. **Pod Install**: 
   - Flutter plugin'lerini eklediğinizde veya güncellediğinizde `pod install` çalıştırmanız gerekebilir
   - `pubspec.yaml`'a yeni Firebase paketi eklendiğinde `pod install` gerekir

---

## 🎉 TEBRİKLER!

iOS Firebase kurulumu tamamlandı! Artık iOS'ta Firebase Authentication ve Firestore'u kullanabilirsiniz.

Herhangi bir sorunla karşılaşırsanız yukarıdaki "Yaygın Hatalar" bölümüne bakın veya hata mesajını paylaşın.

