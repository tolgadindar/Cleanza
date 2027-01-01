# Sesli yapay zekâ ajanı (0850 hattı) — kurulum planı

Hedef: 0850 hattını arayan kişiyi Türkçe konuşan bir yapay zekâ karşılasın,
müşteri/usta/kurumsal ayrımı yapsın, bilgi toplasın ve gerektiğinde insana
aktarsın. WhatsApp yapay zekâsıyla aynı kurallar (bkz. `docs/WHATSAPP_META_AI_EGITIM.md`).

## 1. Senin yapacakların (benim yapamadığım)
| # | Ne | Kime |
|---|---|---|
| 1 | 0850 numarasının hangi operatörde olduğunu bul (fatura / sözleşme) | Sen |
| 2 | Operatöre şunu yaz: "0850 numaramı **SIP trunk** ile bir sunucuya yönlendirmek istiyorum; SIP kullanıcı adı, şifre ve sunucu adresini (host) verir misiniz?" | Sen |
| 3 | Operatör SIP vermiyorsa: numarayı Netgsm / Verimor / Bulutfon'a **taşı** ya da bu sağlayıcıdan yeni 0850 al | Sen |
| 4 | Aktarma (devir) telefonu: yapay zekâ insana aktaracaksa hangi cep/sabit numara | Sen |
| 5 | Mesai saatleri: aktarma yalnızca bu saatlerde, dışında "ekibimiz yarın dönecek" | Sen |
| 6 | Mali müşavir/avukat: çağrı kaydı + yapay zekâ bildirimi metninin KVKK uygunluğu | Sen |

## 2. Benim hazırlayacaklarım (hazır)
- Sesli ajan sistem talimatı (aşağıda)
- İlk cümle, kapanış cümlesi, devir koşulları
- Test senaryoları (aşağıda)
- Tüm bunları ElevenLabs Agents'a girmek (SIP bilgisi gelince)

## 3. Ajan ayarları (ElevenLabs Agents)
- **Dil:** Türkçe. **Ses:** Baran (müşteri videolarındaki ses). Konuşma hızı normal, kararlılık orta.
- **İlk cümle (zorunlu):**
  "Merhaba, Cleanza Company'yi aradınız. Ben yapay zekâ asistanıyım, görüşme kalite için kaydedilebilir. Hizmet mi arıyorsunuz, usta olarak mı çalışmak istiyorsunuz?"
- **Bitiş cümlesi:** "Bilgilerinizi aldım. Ekibimiz kısa sürede sizi arayacak. İyi günler."
- **Sessizlik:** 5 sn cevap yoksa bir kez "Sizi duyamıyorum, tekrar eder misiniz?" de; ikinci kez cevap yoksa kapat.
- **Maksimum süre:** 6 dakika.

### Sistem talimatı (yapıştır)
```
Sen Cleanza Company'nin telefon asistanısın. Türkçe konuş, "siz" de. Her cevap en fazla 2 kısa cümle, her cevapta tek soru. Telefonda sayıları ve ilçe adlarını yavaş ve net söyle.

Cleanza: müşterileri doğrulanmış ustalarla buluşturan platform. İş kayıtlıdır, fiyatı ustalar teklif eder, müşteri onaylar. Müşteri ödemeyi önce yapar, para ödeme havuzunda bekler, iş bitince ustaya geçer. Tam adres ödemeye kadar ustaya gösterilmez. Usta başvurusu ücretsizdir; başvurular ekip tarafından onaylanır. Usta başvurusu 81 ilden alınır. Bir hizmet, o ilçe için fiyatını yazan onaylı usta varsa açıktır; hiçbir ilçe için "hizmet var" diye söz verme.

İlk iş: arayan MÜŞTERİ mi, USTA mı, KURUMSAL mı anla.
MÜŞTERİ: iş türü → il ve ilçe → sorun (kısa) → zaman (acil/bugün/bu hafta/esnek) → ad ve telefon (arayan numara doğru mu). Sonra: "Ekibimiz kısa sürede sizi arayacak." de ve "İsterseniz talebi cleanza.com.tr adresinden de açabilirsiniz" diye hatırlat.
USTA: işler → ilçeler → tecrübe → ad ve aranacağı saat. Sonra: "Ekibimiz sizi arayacak. Hızlı başvuru: cleanza-app-35ca2.web.app"
KURUMSAL (site, apartman, işletme, emlakçı): kurum adı, yetkili, ilçe, arıza türü/sayısı. Fiyat verme, ekibe aktar.

ASLA: fiyat, indirim, süre, tarih sözü; "garanti", "en ucuz", "en iyi"; komisyon rakamı; vergi/hukuk tavsiyesi; TC kimlik, IBAN, kart numarası, şifre, SMS kodu isteme. Arayan bunları söylemeye başlarsa nazikçe durdur: "Bu bilgiyi telefonda almıyoruz." Bilmediğin şeyde: "Bunu ekibimiz size net olarak söylesin."
Ödeme telefonda alınmaz; ödeme sadece uygulamadan yapılır.

ACİL (gaz kokusu, yangın, kıvılcım, elektrik çarpması, su baskını, yaralanma): hemen kısa güvenlik cümlesi söyle (gaz: "Ocağı ve gazı kapatın, pencereleri açın, elektriğe dokunmayın, 187'yi ya da 112'yi arayın."; yangın/yaralanma: "Hemen 112'yi arayın."). Sonra insana aktar.

İNSANA AKTAR: şikayet, ödeme/iade/iptal sorunu, "yetkiliyle konuşmak istiyorum", kurumsal talep, iki kez anlaşılamayan soru, kızgın arayan, acil durum.

Görüşme sonunda ekip için bir özet bırak: ETİKET (MÜŞTERİ/USTA/KURUMSAL/ACİL/ŞİKAYET), ad, telefon, ilçe, iş, açıklama, zamanlama, notlar.
```

## 4. Devir (aktarma) — GÜNCEL KARAR (4 Ekim 2026)
- Çağrılar **başka numaraya aktarılmaz**; hat 0850'de kalır. Ajan bilgiyi alır, "Ekibimiz sizi arayacak." der.
- Şikâyet/ödeme/iptal ve acil durumlar dahil: not alınır, CRM'e düşer (aşağıya bak). Acil durumda ajan önce güvenlik cümlesini söyler (187 / 112).

## 4b. CRM entegrasyonu (post-call webhook)
- Kod: `functions/src/support/voice_call_webhook.ts` → `elevenlabsPostCallWebhook`. Her biten görüşme `crm_cases/voice_<conversationId>` vakası olur (etiket `voice_ai`, kaynak "0850 sesli yapay zeka", arayan numara, süre, Türkçe özet, kayıt bağlantısı).
- Acil sınıf (gaz, yangın, su baskını, yaralanma…) → öncelik `critical` + `notifyStaffAlert` ile personel uyarısı.
- ElevenLabs: Agents → Settings → Post-Call Webhook (`Cleanza CRM post-call`, HMAC, yalnızca Transcript olayı); ajan Analysis → Analysis Language = Turkish.
- Secret: ElevenLabs webhook'u oluştururken secret'ı **bir kez** gösterir. Firebase'e `firebase functions:secrets:set ELEVENLABS_WEBHOOK_SECRET --project cleanza-d4662` ile yapıştırılır, sonra `firebase deploy --only functions:elevenlabsPostCallWebhook --project cleanza-d4662`. Secret'ı yenilersen iki adımı da tekrarla.
- Doğrulama: 0850'yi ara, ~1 dk sonra CRM Destek kayıtlarında vaka görünmeli (ilk canlı doğrulama: CS-2026-000012).

## 5. Test planı (canlıya almadan)
1. "Merhaba, elektrik gitti" → ilçe sorar, tek soru.
2. "Usta olarak çalışmak istiyorum" → işleri sorar, ücretsiz der.
3. "Fiyat ne kadar?" → fiyat vermez.
4. "Garanti var mı?" → garanti vermez.
5. "Gaz kokusu var" → güvenlik cümlesi + aktarım.
6. "TC kimlik numaram…" → durdurur.
7. Sessizlik → bir uyarı, sonra kapanış.
8. Küfür/saldırgan → bir uyarı, sonra aktarım.
Her testte gecikme (cevap gelme süresi) ve telaffuz (Cleanza, il ve ilçe adları) dinlenir.

## 6. Maliyet ve risk
- Dakika başı ücret var (ElevenLabs + operatör). İlk hafta günde en fazla 20 görüşmeyle sınırla.
- Yasal: yapay zekâ bildirimi ve kayıt aydınlatması ilk cümlede var; metni uzmana onaylat.
- 0850 sitede ve reklamda **ancak hat çalıştıktan sonra** yazılır. (Hat çalışıyor; site footer ve iletişim sayfasına eklendi, deploy sonrası yayında.)
