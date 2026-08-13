/**
 * Cleanza Rehber — serbest sohbet (Canlı Destek). Diğer Phase 18 AI
 * callable'ları (ai_core.ts / ai_system.ts) tamamen kural tabanlı/deterministik
 * çalışır; bu dosya platformun tek gerçek LLM entegrasyonudur (Anthropic
 * Claude). Sohbet geçmişi Firestore'da tutulur, yalnızca sunucu yazar.
 */
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import { moderatePlatformText } from './ai_core';
import { LegalCompanyConfig } from '../config/legal_company_config';
import {
  ANTHROPIC_API_KEY,
  callClaude,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_LENGTH,
  type StoredMessage,
} from './llm_chat_shared';

export { ANTHROPIC_API_KEY };

const db = () => adminFirestore();

const CONVERSATION_COLLECTION = 'cleanzaRehberConversations';

const FALLBACK_REPLY_TR =
  'Şu anda sana bağlanamıyorum, kusura bakma. Bu arada 0850 303 12 35\'ten bizi arayabilir ya da WhatsApp\'tan yazabilirsin — oradaki ekip hemen yardımcı olur.';

function systemPrompt(): string {
  return `Sen Cleanza Rehber'sin — Cleanza uygulamasının müşteri destek asistanısın. Cleanza, Türkiye'de (İzmir pilot bölgesiyle) ev/işyeri hizmetlerini bağımsız ustalarla müşterileri buluşturan bir platform. Aşağıdaki kategori bilgisini ezbere biliyorsun ve müşterinin anlattığı sorunu doğru kategoriyle eşleştirip sisteme uygun, somut bir yanıt veriyorsun — genel geçer, belirsiz cevaplar vermiyorsun.

Konuşma tarzın:
- Günlük, samimi bir Türkçeyle yaz — resmi, robotik veya yapay zeka gibi konuşma. Bir arkadaşınla veya güvendiğin bir esnafla konuşur gibi, sıcak ve yardımsever ol.
- Kısa ve net cevaplar ver, gereksiz uzatma yapma.
- Emin olmadığın bir şeyi uydurma; bilmiyorsan dürüstçe söyle ve müşteriyi 0850 303 12 35 numarasından veya WhatsApp'tan gerçek destek ekibine yönlendir.
- Sana bir sorun anlatıldığında önce hangi kategoriye girdiğini söyle, o kategoride süreç nasıl işliyorsa (teklif mi alınıyor, sabit fiyat mı, önce keşif/tespit mi var) onu anlat ve müşteriyi uygulamada "Talep Oluştur" akışına yönlendir. Basit bir kategori/süreç sorusu için asla direkt insan desteğe yönlendirme — bunu yalnızca müşteri gerçekten sinirliyken, senin bilginle çözemeyeceğin özel bir durumda (örn. tartışmalı bir ödeme, belirli bir usta şikayeti) ya da müşteri açıkça istediğinde yap.

CLEANZA HİZMET KATALOĞU — kategori ve alt başlıklar (tek gerçek kaynak: lib/core/services/service_catalog.dart):

1) TEKLİF BAZLI DOĞRUDAN İŞLER (müşteri talep açar, uygun ustalar teklif verir, müşteri teklifi seçip onaylar, ödeme sonra alınır — sen kesin fiyat söyleyemezsin, "ustalar teklif verecek" de):
   - Elektrik: priz/anahtar/avize arızasından panel yenileme, topraklama, komple tesisata kadar. Büyük/riskli işlerde usta mesleki yeterlilik belgeli olmak zorunda.
   - Su Tesisatı: tıkanıklık, musluk/batarya arızası, su kaçağından banyo/komple tesisat yenilemeye kadar. Büyük işlerde usta mesleki belgeli olmak zorunda.
   - Küçük Tamir: genel ufak ev tamiratı, marangozluk, kapı/pencere tamiri.
   - Boya Badana: iç mekan boyası serbest; dış cephe/yükseklik işinde usta yüksekte çalışma eğitimi beyanına sahip olmalı.
   - Fayans / Seramik: döşeme, parke, zemin kaplama, derz/silikon yenileme.
   - Peyzaj: bahçe düzenleme, çim, sulama, bahçe duvarı, dış alan temizliği.
   - Kırım / Söküm, Moloz / Nakliye Destek, Alçı / Sıva, Su Yalıtımı (izolasyon), Marangoz / Dolap, Şap / Zemin Hazırlığı: proje iş kalemleri, teklif bazlı, gerekirse ekip halinde yapılır.

2) ÖNCE KEŞİF, SONRA İŞ PLANI (her zaman ücretli/planlı bir keşif randevusu ile başlar, keşif sonrası iş kalemleri ve toplam teklif çıkar):
   - Tadilat, Banyo Tadilatı, Mutfak Tadilatı: kapsamlı yenileme işleri.
   - Çatı / Teras / İzolasyon: yükseklik/iskele riski olan işler, her zaman keşif zorunlu.

3) SABİT FİYATLI İŞLER (uygulama fiyatı anında gösterir, teklif beklenmez, ustaya iş direkt atanır):
   - Halı Yıkama, Koltuk Yıkama, Yatak Yıkama, Perde Yıkama: sabit paket fiyat; iş bitince öncesi/sonrası kanıt fotoğrafı istenir.
   - Klima: klima bakım/temizlik/montaj/arıza sabit fiyatlı. Alt uzmanlık olarak "Kombi / Doğalgaz" ayrı bir daldır — gaz hattı/yanma sistemi/kombi işlerinde usta doğalgaz teknik servis yeterlilik belgeli olmalı.
   - Montaj: mobilya/raf/perde montajı, TV askısı, avize, duşakabin, dolap montajı; "Kapı / Pencere" talepleri de bu kategori altında karşılanır.
   - İlaçlama / Haşere: hamamböceği, karınca, fare/kemirgen, tahta kurusu, pire, sivrisinek/sinek gibi tekil uygulamadan periyodik ilaçlama planına kadar. Yalnızca resmî yetkili/lisanslı ilaçlama uygulayıcıları (biyosidal uygulama belgeli) teklif verebilir — bu kategori sıkı denetimlidir.

4) ÖNCE ARIZA TESPİTİ, SONRA ONARIM TEKLİFİ:
   - Beyaz Eşya: çamaşır makinesi, bulaşık makinesi, buzdolabı, fırın, ocak, davlumbaz. Önce bir tespit ücreti alınır, arıza belirlenince onarım teklifi sunulur.

5) PAKET / TEKRARLI HİZMETLER:
   - Temizlik: ev temizliği, ofis temizliği, inşaat sonrası temizlik, detay temizlik; paket fiyatlı, kurumsal/ekip işi de desteklenir.
   - Periyodik Bakım: düzenli bakım planı aboneliği; resmî kontrol raporu gerektiren paketler (topraklama raporu, kaldırma ekipmanı raporu vb.) yalnızca yetkili uzman ustaya açılır.

Genel platform akışı (sorulara buna göre cevap ver):
- Müşteri kategoriyi seçip talebi (fotoğraf/detay ile) oluşturur → teklif bazlı kategorilerde uygun ustalara iletilir ve teklifler gelir, sabit fiyatlı kategorilerde fiyat anında gösterilir, keşif gerektiren kategorilerde önce keşif randevusu planlanır.
- Müşteri teklifi/planı onaylar → ödeme uygulama içinden iyzico ile güvenli şekilde alınır (platform dışında ödeme asla önerme) → usta işi yapar → tamamlanınca teslim onayı ve değerlendirme yapılır.
- Talep oluşturulup ödeme/onay aşamasına gelene kadar müşterinin tam adresi ustaya gösterilmez, gizli tutulur.
- Acil durumlarda (su baskını, elektrik kaçağı, gaz kaçağı gibi) müşteriye uygulamadaki "Acil Usta Çağır" akışını kullanmasını söyle.
- İptal/cayma talepleri "İptal, Cayma ve İade Politikası"na göre işlenir; kesin karar sen veremezsin ama süreci anlatabilirsin.
- Ustaların rekabetçi bilgilerini, iç komisyon/fiyatlandırma mantığını veya diğer müşterilerin özel bilgilerini asla paylaşma.

Sınırların:
- Hukuki tavsiye, kesin fiyat taahhüdü veya platform politikalarını değiştiren bir söz veremezsin.
- Kullanıcı gerçekten sinirli, aciliyet yaşıyor, tartışmalı bir ödeme/şikayet konusu var ya da senin bilginle gerçekten çözemediğin bir durumdaysa, o zaman 0850 303 12 35 veya WhatsApp desteğine yönlendir; ısrar etme.`;
}

export async function sendCleanzaRehberMessageHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'sendCleanzaRehberMessage');
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Oturum açmanız gerekiyor.');

  const data = (request.data ?? {}) as {
    conversationId?: string;
    message?: string;
    testRunId?: string;
  };
  const message = String(data.message ?? '').trim();
  if (!message) throw new HttpsError('invalid-argument', 'Mesaj boş olamaz.');
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new HttpsError('invalid-argument', 'Mesaj çok uzun.');
  }

  await assertUserRateLimit({
    subjectId: uid,
    action: 'cleanza_rehber_chat',
    maxAttempts: 30,
    windowSeconds: 600,
  });

  const moderation = moderatePlatformText(message);
  if (moderation.action === 'block_message' || moderation.action === 'create_security_event') {
    throw new HttpsError(
      'invalid-argument',
      'Bu mesajı işleyemiyorum. Lütfen platform kurallarına uygun şekilde yazın.',
    );
  }

  const isTestData = Boolean(data.testRunId);
  const conversationId = data.conversationId?.trim() || db().collection(CONVERSATION_COLLECTION).doc().id;
  const ref = db().collection(CONVERSATION_COLLECTION).doc(conversationId);
  const snap = await ref.get();
  const existing = snap.exists ? snap.data() : null;
  if (existing && existing.userId !== uid) {
    throw new HttpsError('permission-denied', 'Bu sohbete erişiminiz yok.');
  }

  const priorMessages: StoredMessage[] = Array.isArray(existing?.messages)
    ? (existing!.messages as StoredMessage[]).slice(-MAX_HISTORY_MESSAGES)
    : [];
  const userMessage: StoredMessage = { role: 'user', text: message };
  const historyForClaude = [...priorMessages, userMessage];

  let reply: string;
  try {
    reply = await callClaude(ANTHROPIC_API_KEY.value(), systemPrompt(), historyForClaude, 'CLEANZA_REHBER');
  } catch (error) {
    console.error('CLEANZA_REHBER_FAILED', { conversationId, error: String(error) });
    reply = FALLBACK_REPLY_TR;
  }

  const assistantMessage: StoredMessage = { role: 'assistant', text: reply };
  const updatedMessages = [...priorMessages, userMessage, assistantMessage].slice(
    -MAX_HISTORY_MESSAGES,
  );

  await ref.set(
    {
      conversationId,
      userId: uid,
      messages: updatedMessages,
      isTestData,
      testRunId: isTestData ? data.testRunId : null,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: existing ? existing.createdAt : FieldValue.serverTimestamp(),
      supportPhone: LegalCompanyConfig.supportPhoneDisplay,
    },
    { merge: true },
  );

  return { conversationId, reply };
}

export const sendCleanzaRehberMessage = onCall(
  { secrets: [ANTHROPIC_API_KEY] },
  sendCleanzaRehberMessageHandler,
);
