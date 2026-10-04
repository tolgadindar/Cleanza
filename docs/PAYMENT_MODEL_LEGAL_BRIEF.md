# Ödeme ve vergi modeli — hukukçu / mali müşavir için brif

Amaç: bugünkü geçici para akışını yasal ve sürdürülebilir bir modele
çevirmek. Bu belge **hukuki görüş değildir**; uzmana sorulacak soruları ve
seçenekleri toplar. Kararı uzman ve işletme sahibi verir; kod ona göre değişir.

## Bugün ne oluyor (olgular)

1. Müşteri iyzico ile öder. Tutar iyzico'da **alt üye iş yeri (sub-merchant)**
   mantığıyla ustaya ayrılır; Cleanza komisyonunu iyzico hesabına alır.
2. İlk gerçek işte usta, Cleanza Ekibi lideri hesabı (`cleanza.app@gmail.com`).
   Ödeme bu hesabın IBAN'ına yatar. Ekip üyelerine pay, **özelden havale** ile
   dağıtılacak. Uygulama sadece dağılımı kaydeder (para göndermez).
3. Bireysel ustalara ödeme **gider pusulası** ile belgelendirilir (vergi
   mükellefi olmayan, TC kimlik + IBAN ile kayıtlı usta). Şirket zorunlu değil.
4. Cleanza kendi komisyonuna fatura keser.

## Sorular (uzmana)

**A. Para dağıtımı**
- Lider hesaba yatan paranın üyelere özelden dağıtılması, ödeme hizmetleri
  mevzuatı (6493) bakımından "başkası adına tahsilat/dağıtım" sayılır mı?
- Lider hesabın gelir/KDV/stopaj yükü ne olur? Üyelere havale hangi belgeyle
  (gider pusulası, serbest meslek makbuzu, fatura) yapılmalı?

**B. Gider pusulası**
- Düzenli iş yapan bireysel ustaya sürekli gider pusulası kesmek, örtülü ticari
  faaliyet / vergi mükellefiyeti doğurur mu? Hangi sınır ve sıklıktan sonra
  şahıs şirketi şart olur?
- Stopaj/KDV kim, ne zaman yatırıyor? (Şu an sistem tutarları hesaplıyor,
  beyannameyi vermiyor.)

**C. Cleanza'nın rolü**
- Cleanza "aracı hizmet sağlayıcı" mı, hizmeti satan taraf mı? Müşteriye kesilen
  fatura kimin adına? ETBİS kaydı ve elektronik ticaret aracı hizmet sağlayıcı
  izni/bildirimi gerekli mi?
- Ödeme "havuzda" tutuluyor: müşteri onayına kadar tutma süresi ve iade
  kuralları için sözleşme/mevzuat gereği ne gerekli?

## Seçenekler (kod tarafı için)

| Seçenek | Ne değişir | Not |
|---|---|---|
| 1. Cleanza Ekibi'ni tüzel kişi yap | Lider yerine şirket alt üye iş yeri; üyeler şirkete bağlı çalışır | En temiz; muhasebe ve SGK sorusu doğurur |
| 2. Her üye kendi alt üye iş yeri | Pay dağıtımı iyzico'da otomatik, özelden havale biter | Her üyenin IBAN + (bireysel/şirket) profili onaylı olmalı; iş başına tek usta kısıtı değişir |
| 3. Mevcut hâl (geçici) | Değişiklik yok | Yalnızca çok kısa süre; A ve B cevaplanana kadar yeni ekip işi alma |

## Kod tarafında hazır olanlar
- Usta finans profili (bireysel gider pusulası / şahıs şirketi / şirket) ve
  IBAN + TC doğrulaması.
- Şirket açma teşvik bildirimi (yalnızca uygulama içi).
- Ekip hakediş dağılımı kaydı (`teamPayoutShares`), para hareketi yok.
- Ödeme doğrulama, yeniden doğrulama ve bildirimler.

## Karar sonrası yapılacaklar
- Seçenek 2 seçilirse: ekip işi için "birden çok alt üye iş yeri" ödeme bölme
  (`basketItems` her kalem için ayrı `subMerchantKey`) tasarımı.
- Gider pusulası sınırları belirlenirse: sistemde uyarı ve şirket geçişi akışı.
