# 🔥 Firestore Başlangıç Verileri

Bu dosya, Firestore'a eklenmesi gereken başlangıç verilerini içerir.

## ✅ Otomatik Oluşturma (ÖNERİLEN)

**Kategoriler artık otomatik olarak oluşturuluyor!**

Uygulama ilk açıldığında `lib/utils/firestore_init.dart` dosyasındaki `FirestoreInitializer` sınıfı otomatik olarak çalışır ve kategorileri Firestore'a ekler.

- ✅ Kategoriler zaten varsa tekrar eklenmez (idempotent)
- ✅ Uygulama her açıldığında kontrol edilir
- ✅ Manuel işlem gerektirmez

**Not:** Eğer kategoriler otomatik oluşturulmadıysa, aşağıdaki manuel yöntemi kullanabilirsiniz.

---

## 📋 Manuel Oluşturma (Opsiyonel)

Firebase Console'da Firestore Database > Data sekmesine gidin ve şu adımları takip edin:

### 1. Categories Collection Oluşturma

1. **"Start collection"** butonuna tıklayın
2. Collection ID: `categories`
3. İlk dokümanı oluşturun:

**Document ID**: `1` (veya otomatik ID)
```
{
  "name": "Su Tesisatı",
  "icon": "water_drop_outlined",
  "color": 4292992510,
  "order": 1
}
```

### 2. Tüm Kategorileri Ekleme

Aşağıdaki tüm kategorileri tek tek ekleyin:

#### Kategori 1
```
name: "Su Tesisatı"
icon: "water_drop_outlined"
color: 4292992510
order: 1
```

#### Kategori 2
```
name: "Elektrik"
icon: "bolt_outlined"
color: 4294965443
order: 2
```

#### Kategori 3
```
name: "Kombi/Isıtma"
icon: "fire_extinguisher_outlined"
color: 4291826914
order: 3
```

#### Kategori 4
```
name: "Gider/Kanal"
icon: "plumbing_outlined"
color: 4290311115
order: 4
```

#### Kategori 5
```
name: "Boya"
icon: "format_paint_outlined"
color: 4290118399
order: 5
```

#### Kategori 6
```
name: "Fayans"
icon: "grid_view_outlined"
color: 4288268286
order: 6
```

#### Kategori 7
```
name: "Temizlik"
icon: "cleaning_services_outlined"
color: 4286610689
order: 7
```

#### Kategori 8
```
name: "Montaj"
icon: "handyman_outlined"
color: 4294930901
order: 8
```

#### Kategori 9
```
name: "Pencere"
icon: "window_outlined"
color: 4291299307
order: 9
```

#### Kategori 10
```
name: "Tadilat"
icon: "construction_outlined"
color: 4292549887
order: 10
```

#### Kategori 11
```
name: "Nakliye"
icon: "local_shipping_outlined"
color: 4294967282
order: 11
```

#### Kategori 12
```
name: "Diğer"
icon: "more_horiz_outlined"
color: 4291714502
order: 12
```

---

## 🔧 Manuel Çalıştırma (Gerektiğinde)

Eğer kategorileri manuel olarak oluşturmak isterseniz, `main.dart` dosyasındaki initialization kodunu kontrol edin:

```dart
// main.dart içinde zaten var:
final initializer = FirestoreInitializer();
await initializer.initializeCategories();
```

Bu kod her uygulama açılışında çalışır, ancak kategoriler zaten varsa tekrar eklenmez.

---

## 🔒 Security Rules Güncellemesi

Firestore Security Rules'ı güncellemeniz gerekiyor. Firebase Console > Firestore Database > Rules sekmesine gidin:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Categories collection (herkes okuyabilir, sadece admin yazabilir)
    match /categories/{categoryId} {
      allow read: if request.auth != null;
      allow write: if false; // Sadece manuel olarak admin ekleyecek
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

---

## ✅ Kontrol Listesi

- [x] ✅ Kategoriler otomatik oluşturuluyor (`lib/utils/firestore_init.dart`)
- [ ] Security Rules güncellendi (aşağıdaki kuralları ekleyin)
- [ ] Kategoriler uygulamada görünüyor (uygulamayı çalıştırdıktan sonra kontrol edin)

**Önemli:** Security Rules'ı mutlaka güncelleyin, aksi halde kategoriler okunamayabilir!

