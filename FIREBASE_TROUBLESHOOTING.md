# 🔧 Firebase Sorun Giderme Rehberi

## ❌ Kategoriler Görünmüyor

### Sorun 1: Kategoriler Firestore'da yok
**Çözüm:**
1. Uygulamayı bir kez çalıştırın - kategoriler otomatik oluşturulacak
2. Firebase Console > Firestore Database > Data sekmesine gidin
3. `categories` collection'ının var olup olmadığını kontrol edin
4. Eğer yoksa, `lib/utils/firestore_init.dart` dosyasındaki `initializeCategories()` fonksiyonunu manuel çalıştırın

### Sorun 2: Security Rules kategorileri okumaya izin vermiyor
**Çözüm:**
1. Firebase Console > Firestore Database > Rules sekmesine gidin
2. `FIRESTORE_SECURITY_RULES.txt` dosyasındaki kuralları kopyalayıp yapıştırın
3. "Publish" butonuna tıklayın
4. Özellikle şu kuralın olduğundan emin olun:
   ```javascript
   match /categories/{categoryId} {
     allow read: if request.auth != null;
   }
   ```

### Sorun 3: OrderBy Index eksik
**Çözüm:**
1. Firebase Console > Firestore Database > Indexes sekmesine gidin
2. Eğer hata mesajı görürseniz, "Create Index" butonuna tıklayın
3. Şu index'i oluşturun:
   - Collection ID: `categories`
   - Fields to index: `order` (Ascending)
   - Query scope: Collection

**Alternatif:** Index oluşturmak istemiyorsanız, kod otomatik olarak index olmadan çalışacak şekilde güncellendi.

### Sorun 4: Kullanıcı giriş yapmamış
**Çözüm:**
- Kategoriler sadece giriş yapmış kullanıcılar tarafından görülebilir (Security Rules gereği)
- Önce kayıt olup giriş yapın

---

## 🔍 Debug Adımları

### 1. Terminal'de Kontrol
Uygulamayı çalıştırırken terminal'de şu mesajları arayın:
- ✅ `"✅ 12 kategori başarıyla eklendi!"` - Kategoriler eklendi
- ✅ `"Kategoriler zaten mevcut"` - Kategoriler zaten var
- ❌ `"❌ Kategori eklenirken hata oluştu"` - Hata var

### 2. Firebase Console'da Kontrol
1. Firestore Database > Data sekmesine gidin
2. `categories` collection'ına tıklayın
3. 12 doküman olmalı
4. Her dokümanda `name`, `icon`, `color`, `order` field'ları olmalı

### 3. Uygulama Console'da Kontrol
Flutter DevTools veya console'da şu hataları arayın:
- `Permission denied` - Security Rules sorunu
- `Index not found` - Index eksik (kod bunu handle ediyor)
- `Network error` - İnternet bağlantısı sorunu

---

## 📋 Kontrol Listesi

- [ ] Firebase projesi oluşturuldu
- [ ] `google-services.json` ve `GoogleService-Info.plist` eklendi
- [ ] Authentication etkinleştirildi (Email/Password)
- [ ] Firestore Database oluşturuldu
- [ ] Security Rules güncellendi
- [ ] Uygulama en az bir kez çalıştırıldı (kategoriler oluşturuldu)
- [ ] Kullanıcı kayıt olup giriş yaptı
- [ ] Firestore Console'da `categories` collection'ı var ve 12 doküman içeriyor

---

## 🚀 Hızlı Test

Eğer hala kategoriler görünmüyorsa:

1. **Uygulamayı tamamen kapatın**
2. **Flutter clean yapın:**
   ```bash
   flutter clean
   flutter pub get
   ```
3. **Uygulamayı yeniden çalıştırın:**
   ```bash
   flutter run
   ```
4. **Yeni bir hesap oluşturun ve giriş yapın**
5. **Ana sayfaya gidin ve kategorileri kontrol edin**

Eğer hala çalışmıyorsa, Firebase Console'da Firestore Database > Data sekmesine gidin ve `categories` collection'ının var olup olmadığını kontrol edin.

