# KEŞİF MOTORU (Discovery Engine) - Detaylı Açıklama

## 📋 NE İŞ YAPAR?

Keşif Motoru, müşteri bir iş talebi oluşturduğunda **otomatik olarak** keşif türünü belirleyen bir algoritmadır.

---

## 🎯 İKİ TÜR KEŞİF VAR:

### 1. ✅ **ÜCRETSİZ ÖN İNCELEME** (Foto/Video ile)
- **Ne zaman?**
  - İş türü: **Arıza**, **Onarım** veya **Montaj**
  - Risk etiketleri: **Yok** veya **Düşük risk**
  - Foto/video ile sorun görülebilir

- **Nasıl çalışır?**
  - Müşteri foto/video yükler
  - Usta foto/videoyu görüp değerlendirme yapar
  - Keşif ücreti alınmaz
  - Usta doğrudan teklif verebilir

### 2. 💰 **ÜCRETLİ YERİNDE KEŞİF**
- **Ne zaman?** (Aşağıdakilerden biri varsa)
  - İş türü: **Yenileme** veya **Proje**
  - Risk etiketleri: **Yüksek risk** (Alt kata su, Elektrik çarpma riski, Kırma gerekir)
  - Foto/video yeterli değil, yerinde inceleme şart

- **Nasıl çalışır?**
  - Usta yerinde keşif yapmak için müşterinin evine/yerine gelir
  - Keşif ücreti alınır (örnek: 200-500 TL)
  - Keşif sonrası usta detaylı teklif verir

---

## 🔄 UYGULAMA AKIŞI:

```
Müşteri İş Talebi Oluşturur
        ↓
[Keşif Motoru Devreye Girer]
        ↓
    İş Türü? Risk?
        ↓
   ┌─────────────┴─────────────┐
   ↓                           ↓
Arıza/Onarım/Montaj    Yenileme/Proje
Risk Yok                   veya Yüksek Risk
   ↓                           ↓
ÜCRETSİZ                 ÜCRETLİ YERİNDE
ÖN İNCELEME                 KEŞİF
   ↓                           ↓
Foto/Video yeterli     Usta yerine gelir
   ↓                           ↓
Usta teklif verir      Keşif → Teklif
```

---

## 💡 ÖRNEKLER:

### Örnek 1: Su Tesisatı Arızası (Ücretsiz)
- **İş Türü:** Arıza
- **Risk:** Yok
- **Sonuç:** ✅ Ücretsiz ön inceleme
- **Açıklama:** Müşteri musluktan sızan suyun fotoğrafını çeker, usta fotoğrafla değerlendirme yapar

### Örnek 2: Mutfak Yenileme (Ücretli)
- **İş Türü:** Yenileme
- **Risk:** Kırma gerekir
- **Sonuç:** 💰 Ücretli yerinde keşif
- **Açıklama:** Usta mutfağı görmek için yerinde keşif yapmalı, keşif ücreti alınır

### Örnek 3: Kombi Montajı (Ücretsiz)
- **İş Türü:** Montaj
- **Risk:** Yok
- **Sonuç:** ✅ Ücretsiz ön inceleme
- **Açıklama:** Montaj yerini fotoğrafla görmek yeterli

### Örnek 4: Elektrik Arızası - Yanık Kokusu (Ücretli)
- **İş Türü:** Arıza
- **Risk:** Yanık kokusu, Elektrik çarpma riski
- **Sonuç:** 💰 Ücretli yerinde keşif
- **Açıklama:** Güvenlik riski var, yerinde inceleme şart

---

## 🎨 UI'DA NASIL GÖRÜNÜR?

Müşteri iş talebi oluştururken:

```
┌─────────────────────────────────────┐
│  🎯 KEŞİF TÜRÜ                       │
│                                     │
│  ✅ Foto/video ile ücretsiz ön      │
│     inceleme                        │
│                                     │
│  📸 Foto/video yükleyerek usta      │
│     değerlendirme yapabilir         │
└─────────────────────────────────────┘
```

VEYA

```
┌─────────────────────────────────────┐
│  🎯 KEŞİF TÜRÜ                       │
│                                     │
│  💰 Yerinde keşif (ücretli)         │
│                                     │
│  ⚠️  Bu iş için usta yerinde        │
│     inceleme yapmalı                │
│                                     │
│  💵 Keşif Ücreti: 200-500 TL        │
└─────────────────────────────────────┘
```

---

## ⚙️ TEKNİK DETAYLAR:

### Algoritma Kuralları:

```dart
if (iş_türü == Yenileme VEYA Proje) {
    return ÜCRETLİ_YERİNDE_KEŞİF;
}

if (risk_etiketleri içinde YÜKSEK_RİSK var) {
    return ÜCRETLİ_YERİNDE_KEŞİF;
}

// Diğer durumlarda
return ÜCRETSİZ_ÖN_İNCELEME;
```

### Yüksek Risk Etiketleri:
- `altKataSu` - Alt kata su sızıyor
- `yanikKokusu` - Yanık kokusu var (elektrik riski)
- `kirmaGerekir` - Kırma/dökme işlemi gerekiyor
- `elektrikCarpmaRiski` - Elektrik çarpma riski var

---

## 📱 UYGULAMADA KULLANIM:

1. **Müşteri iş talebi oluşturur** → `CreateRequestScreen`
2. **İş türü ve risk etiketlerini seçer**
3. **Keşif Motoru otomatik devreye girer**
4. **Ekranda keşif türü gösterilir** (Ücretsiz veya Ücretli)
5. **İş kartı oluşturulur** → Keşif bilgisi JobCard'a eklenir
6. **Usta işi görür** → Keşif türünü görür, ona göre teklif verir

---

## 🎯 ÖNEMİ:

- ✅ Müşteri ne bekleyeceğini bilir (ücretsiz mi, ücretli mi)
- ✅ Usta işi doğru değerlendirir
- ✅ Gereksiz keşif ücreti alınmaz
- ✅ Güvenlik riski olan işlerde yerinde inceleme zorunlu
- ✅ Süreç şeffaf ve otomatik

---

## 📝 NOTLAR:

- Keşif ücreti miktarı admin panelden ayarlanabilir (gelecek geliştirme)
- Foto/video yükleme zorunluluğu iş türüne göre değişebilir
- İleride makine öğrenmesi ile keşif türü tahmini yapılabilir

