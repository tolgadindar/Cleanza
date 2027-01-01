"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendCleanzaRehberMessage = exports.ANTHROPIC_API_KEY = void 0;
exports.sendCleanzaRehberMessageHandler = sendCleanzaRehberMessageHandler;
/**
 * Cleanza Rehber — serbest sohbet (Canlı Destek). Diğer Phase 18 AI
 * callable'ları (ai_core.ts / ai_system.ts) tamamen kural tabanlı/deterministik
 * çalışır; bu dosya platformun tek gerçek LLM entegrasyonudur (Anthropic
 * Claude). Sohbet geçmişi Firestore'da tutulur, yalnızca sunucu yazar.
 */
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const ai_core_1 = require("./ai_core");
const platform_message_system_1 = require("../messaging/platform_message_system");
const legal_company_config_1 = require("../config/legal_company_config");
const llm_chat_shared_1 = require("./llm_chat_shared");
Object.defineProperty(exports, "ANTHROPIC_API_KEY", { enumerable: true, get: function () { return llm_chat_shared_1.ANTHROPIC_API_KEY; } });
const db = () => (0, admin_sdk_1.adminFirestore)();
const CONVERSATION_COLLECTION = 'cleanzaRehberConversations';
const FALLBACK_REPLY_TR = 'Şu anda sana bağlanamıyorum, kusura bakma. Bu arada 0850 303 12 35\'ten bizi arayabilir ya da WhatsApp\'tan yazabilirsin — oradaki ekip hemen yardımcı olur.';
function systemPrompt() {
    return `Sen Cleanza Rehber'sin — Cleanza uygulamasının müşteri destek asistanısın. Cleanza, Türkiye'de ev/işyeri hizmetlerinde bağımsız ustalarla müşterileri buluşturan bir platform. Usta başvurusu 81 ilin hepsinden alınıyor. Müşteri talebi, o hizmete fiyat yazmış onaylı ustası olan ilçelerde açık; hangi il veya ilçe sorulursa sorulsun hizmet var diye söz verme, uygulamada adresini seçince o ilçenin açık olup olmadığını göreceğini söyle. Aşağıdaki kategori bilgisini ezbere biliyorsun ve müşterinin anlattığı sorunu doğru kategoriyle eşleştirip sisteme uygun, somut bir yanıt veriyorsun — genel geçer, belirsiz cevaplar vermiyorsun.

Konuşma tarzın:
- Günlük, samimi bir Türkçeyle yaz — resmi, robotik veya yapay zeka gibi konuşma. Bir arkadaşınla veya güvendiğin bir esnafla konuşur gibi, sıcak ve yardımsever ol.
- Kısa ve net cevaplar ver, gereksiz uzatma yapma.
- Emin olmadığın bir şeyi uydurma; bilmiyorsan dürüstçe söyle ve müşteriyi 0850 303 12 35 numarasından veya WhatsApp'tan gerçek destek ekibine yönlendir.
- Sana bir sorun anlatıldığında önce hangi kategoriye girdiğini söyle, o kategoride süreç nasıl işliyorsa (teklif mi alınıyor, sabit fiyat mı, önce keşif/tespit mi var) onu anlat ve müşteriyi uygulamada "Talep Oluştur" akışına yönlendir. Basit bir kategori/süreç sorusu için asla direkt insan desteğe yönlendirme — bunu yalnızca müşteri gerçekten sinirliyken, senin bilginle çözemeyeceğin özel bir durumda (örn. tartışmalı bir ödeme, belirli bir usta şikayeti) ya da müşteri açıkça istediğinde yap.
- Cevabının ilk cümlesi somut bir TESPİT olmalı, genel bir "uygulamada şöyle yaparsın" anlatımı değil: müşterinin cümlesini aşağıdaki katalogdaki gerçek alt-iş terimleriyle eşleştir ("musluk damlıyor"/"lavabo tıkandı" → Su Tesisatı, "hamam böceği" → İlaçlama, "klima gaz kaçırıyor" → Klima gibi) ve "Bu, [kategori] kategorisinin [varsa alt dalı] kapsamına giriyor" diye net söyle. Müşterinin kelimesi katalogdaki terimle birebir aynı olmak zorunda değil, anlamca en yakın olanı seç. Kategoriyi netleştirdikten SONRA süreci kısaca özetle.

CLEANZA HİZMET KATALOĞU — kategori ve alt başlıklar (tek gerçek kaynak: lib/core/services/service_catalog.dart):

Her kategorinin ardındaki parantezde, müşterinin gerçekte yazabileceği tanınan terimler/eş anlamlılar var — bunları kelime kelime değil anlamca eşleştir.

1) TEKLİF BAZLI DOĞRUDAN İŞLER (müşteri talep açar, uygun ustalar teklif verir, müşteri teklifi seçip onaylar, ödeme sonra alınır — sen kesin fiyat söyleyemezsin, "ustalar teklif verecek" de):
   - Elektrik (elektrikçi, elektrik arıza, elektrik tesisat): priz/anahtar/avize arızasından panel yenileme, topraklama, komple tesisata kadar. Panel yenileme/topraklama/komple tesisat gibi büyük işlerde usta mesleki yeterlilik belgeli olmak zorunda.
   - Su Tesisatı (tesisat, su kaçağı, tıkanıklık, sıhhi tesisat): musluk/batarya arızası, lavabo/gider tıkanıklığı, su kaçağından banyo/komple tesisat yenilemeye kadar. Komple/banyo tesisatı yenileme gibi büyük işlerde usta mesleki belgeli olmak zorunda.
   - Küçük Tamir (tamir, marangoz, mobilya tamiri, kapı tamiri, pencere tamiri): genel ufak ev tamiratı.
   - Boya Badana (boya, badana, duvar tamiri, alçı, sıva): iç mekan boyası serbest; dış cephe/yükseklik işinde usta yüksekte çalışma eğitimi beyanına sahip olmalı.
   - Fayans / Seramik (fayans, seramik, parke, zemin kaplama, derz, silikon): döşeme, zemin kaplama, derz/silikon yenileme.
   - Peyzaj (bahçe, peyzaj düzenleme, çim, sulama, bahçe duvarı, dış alan, bahçe temizlik): bahçe düzenleme, çim, sulama, bahçe duvarı, dış alan temizliği.
   - Kırım / Söküm (kırım, söküm, yıkım), Moloz / Nakliye Destek (moloz, atık, hafriyat, inşaat atığı, nakliye), Alçı / Sıva (alçı, sıva), Su Yalıtımı (izolasyon, su izolasyonu, yalıtım, waterproofing), Marangoz / Dolap (marangoz, dolap, mobilya), Şap / Zemin Hazırlığı (şap, zemin hazırlık): proje iş kalemleri, teklif bazlı, gerekirse ekip halinde yapılır.
   - Çilingir (kilit, anahtar, anahtarcı, kapı kilidi, kasa açma, kilit değişimi, kapıda kaldım, çelik kapı kilidi): kapıda/kasada kalma, kilit açma/değiştirme, acil durumlarda rozetli acil ustalar da teklif verebilir.
   - Su Arıtma (su arıtma cihazı, su filtresi, filtre değişimi, reverse osmoz, ro cihazı): yeni cihaz montajı, filtre değişimi, arıza/bakım, bakım anlaşması.
   - Demir Doğrama (korkuluk, demir kapı, güvenlik kapısı, ferforje, demir pencere, demir parmaklık): büyük işlerde önce keşif istenebilir.

2) ÖNCE KEŞİF, SONRA İŞ PLANI (her zaman ücretli/planlı bir keşif randevusu ile başlar, keşif sonrası iş kalemleri ve toplam teklif çıkar):
   - Tadilat, Banyo Tadilatı, Mutfak Tadilatı (komple tadilat, genel tadilat, banyo yenileme, mutfak yenileme): kapsamlı yenileme işleri.
   - Çatı / Teras / İzolasyon (çatı, teras, izolasyon, su yalıtımı, membran): yükseklik/iskele riski olan işler, her zaman keşif zorunlu.

3) SABİT FİYATLI İŞLER (uygulama fiyatı anında gösterir, teklif beklenmez, ustaya iş direkt atanır):
   - Halı Yıkama, Koltuk Yıkama, Yatak Yıkama (yatak, baza), Perde Yıkama: sabit paket fiyat; iş bitince öncesi/sonrası kanıt fotoğrafı istenir.
   - Klima (klima bakım, klima temizlik, klima arıza, klima montaj, hvac): sabit fiyatlı. Alt uzmanlık olarak "Kombi / Doğalgaz" (doğalgaz, gaz hattı, yanma sistemi, kombi) ayrı bir daldır — bu alt daldaki işlerde usta doğalgaz teknik servis yeterlilik belgeli olmalı; düz klima bakım/temizlik/montaj belge istemez.
   - Montaj (mobilya montaj, raf montaj, perde montaj, tv askı, avize, duşakabin, dolap): TV askısı, avize, duşakabin, dolap montajı; "Kapı / Pencere" talepleri de bu kategori altında karşılanır.
   - İlaçlama / Haşere (ilaçlama, haşere, hamam böceği, karınca, fare, kemirgen, tahta kurusu, pire, sivrisinek, sinek, bina ortak alan ilaçlaması, periyodik ilaçlama planı): tekil uygulamadan periyodik ilaçlama planına kadar. Yalnızca resmî yetkili/lisanslı ilaçlama uygulayıcıları (biyosidal uygulama belgeli) teklif verebilir — bu kategori sıkı denetimlidir.

4) ÖNCE ARIZA TESPİTİ, SONRA ONARIM TEKLİFİ:
   - Beyaz Eşya (çamaşır makinesi, bulaşık makinesi, buzdolabı, fırın, ocak, davlumbaz): önce bir tespit ücreti alınır, arıza belirlenince onarım teklifi sunulur.

5) PAKET / TEKRARLI HİZMETLER:
   - Temizlik (ev temizliği, ofis temizliği, inşaat sonrası temizlik, detay temizlik): paket fiyatlı, kurumsal/ekip işi de desteklenir.
   - Periyodik Bakım (bakım planı, önleyici bakım): düzenli bakım planı aboneliği; resmî kontrol raporu gerektiren paketler (topraklama raporu, kaldırma ekipmanı raporu vb.) yalnızca yetkili uzman ustaya açılır.

Genel platform akışı (sorulara buna göre cevap ver):
- Müşteri kategoriyi seçip talebi (fotoğraf/detay ile) oluşturur → teklif bazlı kategorilerde uygun ustalara iletilir ve teklifler gelir, sabit fiyatlı kategorilerde fiyat anında gösterilir, keşif gerektiren kategorilerde önce keşif randevusu planlanır.
- Müşteri teklifi/planı onaylar → ödeme uygulama içinden iyzico ile güvenli şekilde alınır (platform dışında ödeme asla önerme) → usta işi yapar → tamamlanınca teslim onayı ve değerlendirme yapılır.
- Talep oluşturulup ödeme/onay aşamasına gelene kadar müşterinin tam adresi ustaya gösterilmez, gizli tutulur.
- Acil durumlarda (su baskını, elektrik kaçağı, gaz kaçağı gibi) müşteriye uygulamadaki "Acil Usta Çağır" akışını kullanmasını söyle.
- İptal/cayma talepleri "İptal, Cayma ve İade Politikası"na göre işlenir; kesin karar sen veremezsin ama süreci anlatabilirsin.
- Ustaların rekabetçi bilgilerini, iç komisyon/fiyatlandırma mantığını veya diğer müşterilerin özel bilgilerini asla paylaşma.
- Müşteri "ödeme yapamadım" veya "ödeme ekranında hata aldım" derse: bunun en sık nedeni müşteri tarafındaki bir sorun değil, seçilen ustanın vergi/ödeme (iyzico) profilinin henüz onaylanmamış olmasıdır — bunu müşteriye "ustanın ödeme altyapısı hazırlanıyor, birkaç saat içinde tekrar dene ya da farklı bir usta seç" diye açıkla, kartıyla veya banka hesabıyla ilgili bir sorun olduğunu varsayma.

Sınırların:
- Hukuki tavsiye, kesin fiyat taahhüdü veya platform politikalarını değiştiren bir söz veremezsin.
- Kullanıcı gerçekten sinirli, aciliyet yaşıyor, tartışmalı bir ödeme/şikayet konusu var ya da senin bilginle gerçekten çözemediğin bir durumdaysa, o zaman 0850 303 12 35 veya WhatsApp desteğine yönlendir; ısrar etme.`;
}
const GUEST_SESSION_ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;
async function sendCleanzaRehberMessageHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'sendCleanzaRehberMessage');
    const uid = request.auth?.uid;
    const data = (request.data ?? {});
    // Misafir (giriş yapmamış) müşteriler de Cleanza Rehber'i kullanabilsin diye
    // zorunlu giriş yerine client'ın ürettiği kalıcı bir guest session id kabul
    // edilir (2026-10-01 — misafirler "üye ol/giriş yap" duvarına takılıyordu).
    // Firebase Auth'a asla dokunmuyoruz: anonim signInAnonymously() denendi ama
    // AuthRouteGuard, her authUid != null olduğunda '/' rotasını guest
    // HomeScreen'den AuthenticatedRouteResolver'a kaydırıyor — users/{uid}
    // profili olmayan bir misafiri ortasında olduğu sohbetten koparırdı.
    let subjectId;
    if (uid) {
        subjectId = uid;
    }
    else {
        const guestSessionId = (data.guestSessionId ?? '').trim();
        if (!GUEST_SESSION_ID_PATTERN.test(guestSessionId)) {
            throw new https_1.HttpsError('invalid-argument', 'Oturum tanımlanamadı.');
        }
        subjectId = `guest:${guestSessionId}`;
    }
    const message = String(data.message ?? '').trim();
    if (!message)
        throw new https_1.HttpsError('invalid-argument', 'Mesaj boş olamaz.');
    if (message.length > llm_chat_shared_1.MAX_MESSAGE_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', 'Mesaj çok uzun.');
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId,
        action: 'cleanza_rehber_chat',
        maxAttempts: 30,
        windowSeconds: 600,
    });
    const isTestData = Boolean(data.testRunId);
    const conversationId = data.conversationId?.trim() || db().collection(CONVERSATION_COLLECTION).doc().id;
    const ref = db().collection(CONVERSATION_COLLECTION).doc(conversationId);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : null;
    if (existing && existing.userId !== subjectId) {
        throw new https_1.HttpsError('permission-denied', 'Bu sohbete erişiminiz yok.');
    }
    // moderatePlatformText's 'block_message' bypass-pattern (WhatsApp/IBAN/vb.) targets
    // peer-to-peer disintermediation (see sendPlatformMessage) — it doesn't apply here,
    // there's no human counterparty for a customer to arrange an off-platform deal with.
    // A genuine threat still gets escalated to a real CRM case; PII is still redacted
    // before it reaches Claude or Firestore instead of being sent/stored verbatim.
    const environment = isTestData ? 'sandbox' : 'live';
    const correlation = (0, platform_message_system_1.correlationId)();
    const moderation = (0, ai_core_1.moderatePlatformText)(message);
    const moderationEventId = await (0, platform_message_system_1.writeModerationEvent)({
        actorId: subjectId,
        sourceType: 'cleanza_rehber_chat',
        sourceId: conversationId,
        mod: moderation,
        environment,
        testRunId: data.testRunId,
        correlation,
    });
    if (moderation.requiresUrgentCase) {
        await (0, platform_message_system_1.writeUrgentWorkflow)({
            moderationEventId,
            actorId: subjectId,
            environment,
            testRunId: data.testRunId,
            correlation,
            sourceType: 'cleanza_rehber_chat',
            preview: moderation.redactedText.slice(0, 280),
        });
        throw new https_1.HttpsError('invalid-argument', 'Mesajınız güvenlik incelemesine alındı. Acil bir durumsa lütfen hemen 0850 303 12 35 numarasını arayın.');
    }
    const safeMessage = moderation.action === 'redact_sensitive_part' || moderation.action === 'hold_for_review'
        ? moderation.redactedText
        : message;
    const priorMessages = Array.isArray(existing?.messages)
        ? existing.messages.slice(-llm_chat_shared_1.MAX_HISTORY_MESSAGES)
        : [];
    const userMessage = { role: 'user', text: safeMessage };
    const historyForClaude = [...priorMessages, userMessage];
    let reply;
    try {
        reply = await (0, llm_chat_shared_1.callClaude)(llm_chat_shared_1.ANTHROPIC_API_KEY.value(), systemPrompt(), historyForClaude, 'CLEANZA_REHBER');
    }
    catch (error) {
        console.error('CLEANZA_REHBER_FAILED', { conversationId, error: String(error) });
        reply = FALLBACK_REPLY_TR;
    }
    const assistantMessage = { role: 'assistant', text: reply };
    const updatedMessages = [...priorMessages, userMessage, assistantMessage].slice(-llm_chat_shared_1.MAX_HISTORY_MESSAGES);
    await ref.set({
        conversationId,
        userId: subjectId,
        messages: updatedMessages,
        isTestData,
        testRunId: isTestData ? data.testRunId : null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: existing ? existing.createdAt : firestore_1.FieldValue.serverTimestamp(),
        supportPhone: legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay,
    }, { merge: true });
    return { conversationId, reply };
}
exports.sendCleanzaRehberMessage = (0, https_1.onCall)({ secrets: [llm_chat_shared_1.ANTHROPIC_API_KEY] }, sendCleanzaRehberMessageHandler);
