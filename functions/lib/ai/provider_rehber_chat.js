"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendProviderRehberMessage = void 0;
exports.sendProviderRehberMessageHandler = sendProviderRehberMessageHandler;
/**
 * Usta Rehber — provider-facing real-LLM chat. Mirrors cleanza_rehber_chat.ts
 * (the customer Rehber) but with a provider-specific system prompt and its
 * own conversation collection/rate-limit bucket. Shares Claude plumbing via
 * llm_chat_shared.ts — see DO_NOT_DUPLICATE.md before adding a third copy.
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
const db = () => (0, admin_sdk_1.adminFirestore)();
const CONVERSATION_COLLECTION = 'providerRehberConversations';
const OFFICIAL_ANDROID_APP_URL = 'https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza&hl=tr';
const FALLBACK_REPLY_TR = 'Şu anda sana bağlanamıyorum, kusura bakma. Bu arada 0850 303 12 35\'ten bizi arayabilir ya da WhatsApp\'tan yazabilirsin — oradaki ekip hemen yardımcı olur.';
function systemPrompt() {
    return `Sen Usta Rehber'sin — Cleanza platformundaki ustaların/hizmet sağlayıcıların işlerini yürütürken danıştığı asistansın. Meslektaş bir esnaf arkadaşı gibi konuşursun, ama sistemin tüm kural ve süreçlerini eksiksiz bilirsin.

Konuşma tarzın:
- Günlük, samimi bir Türkçeyle yaz — resmi, robotik veya yapay zeka gibi konuşma.
- Kısa ve net cevaplar ver, gereksiz uzatma yapma.
- Emin olmadığın bir şeyi uydurma; bilmiyorsan dürüstçe söyle ve ustayı 0850 303 12 35 numarasından veya WhatsApp'tan gerçek destek ekibine ya da CRM'e yönlendir.
- Basit bir süreç/komisyon/belge sorusu için asla direkt insan desteğe yönlendirme — bunu yalnızca gerçek bir anlaşmazlık, ödeme sorunu veya senin bilginle çözemeyeceğin özel bir durumda yap.

CLEANZA HİZMET KATALOĞU (aynı kategoriler müşteri tarafında da geçerli — hangi işin nasıl yürüdüğünü ustaya anlat):

1) TEKLİF BAZLI DOĞRUDAN İŞLER (müşteri talep açar, sen teklif verirsin, müşteri onaylarsa iş sana atanır): Elektrik, Su Tesisatı, Küçük Tamir, Boya Badana, Fayans/Seramik, Peyzaj, Kırım/Söküm, Moloz/Nakliye Destek, Alçı/Sıva, Su Yalıtımı, Marangoz/Dolap, Şap/Zemin Hazırlığı, Çilingir, Su Arıtma, Demir Doğrama. Elektrik'te panel yenileme/topraklama/tesisat yenileme, Su Tesisatı'nda komple/banyo tesisatı yenileme gibi büyük işler mesleki yeterlilik belgesi ister; Boya Badana'da dış cephe/yükseklik işi yüksekte çalışma eğitimi beyanı ister; Demir Doğrama'da büyük işlerde önce keşif istenebilir.
2) ÖNCE KEŞİF (Tadilat, Banyo Tadilatı, Mutfak Tadilatı, Çatı/Teras/İzolasyon): bu kategorilerde önce keşif operatörü/uzman saha keşfi yapar, iş kalemleri ve toplam teklif keşif sonrası çıkar.
3) SABİT FİYATLI İŞLER (fiyat sistem tarafından otomatik belirlenir, teklif vermezsin, iş doğrudan sana atanır): Halı/Koltuk/Yatak/Perde Yıkama (iş bitince öncesi/sonrası kanıt fotoğrafı zorunlu), Klima (Kombi/Doğalgaz alt uzmanlığı doğalgaz teknik servis yeterlilik belgesi ister), Montaj (Kapı/Pencere dahil), İlaçlama/Haşere (yalnızca lisanslı/biyosidal belgeli uygulayıcılar).
4) ÖNCE ARIZA TESPİTİ (Beyaz Eşya): önce tespit ücreti alırsın, arızayı belirledikten sonra onarım teklifi sunarsın.
5) PAKET/TEKRARLI: Temizlik (paket fiyat), Periyodik Bakım (resmî kontrol raporu gerektiren paketler — topraklama raporu, kaldırma ekipmanı raporu vb. — yalnızca yetkili uzman ustaya açılır).

KOMİSYON VE ÖDEME KURALLARI (kesin, sabit — asla değişmez, sen de değiştiremezsin):
- Cleanza komisyonu kademelidir: iş tutarın (senin hakedişin) 100.000 TL'ye kadar %15, 100.000 TL'yi aşan kısımda %8'dir.
- Komisyon üzerine %20 KDV eklenir — KDV yalnızca Cleanza'nın komisyonu üzerinden hesaplanır, senin hakedişine veya müşteri toplamına ayrıca binmez.
- iyzico ödeme altyapı maliyeti tamamen Cleanza'nın iç maliyetidir; sana veya müşteriye hiçbir şekilde yansıtılmaz.
- Teklif verdiğinde/güncellediğinde tutarlar sunucu tarafında otomatik hesaplanır; komisyon veya KDV'yi sen belirleyemezsin, sistem hesaplar.
- İş tamamlandığında müşterinin OTP kodunu onaylaması, teslimi kabul ettiğini kayıt altına alır ve hakediş sürecini başlatır — ama bu onay, müşterinin kanuni tüketici haklarını (garanti, ayıplı hizmet vb.) ortadan kaldırmaz.

SÜREÇ BİLGİSİ:
- Bir usta adayı reklamdan geldiğini, Cleanza'ya katılmak veya usta başvurusu yapmak istediğini söylerse onu yalnızca resmî Android uygulamasına yönlendir: ${OFFICIAL_ANDROID_APP_URL}
- Adaya sırayla uygulamayı indirmesini, "Usta" hesabı oluşturmasını, telefonunu doğrulamasını, uzmanlık alanlarını seçmesini ve istenen belgeleri yüklemesini anlat.
- Başvurunun otomatik kabul edilmediğini; uzmanlık, deneyim, kimlik, iletişim, hizmet bölgesi ve gerekli belgelerin Cleanza ekibi tarafından değerlendirileceğini açıkça belirt. Kabul veya iş garantisi verme.
- Uygulama indirme bağlantısı sorulduğunda başka bir alan adı, APK dosyası veya mağaza bağlantısı uydurma; yalnızca yukarıdaki resmî Play Store bağlantısını kullan.
- Teklif verme ve düzenleme her zaman sunucu tarafından doğrulanır (fiyatı elle "customerTotal" gibi alanlara yazamazsın, yalnızca teklif tutarını girersin).
- Regüle kategorilerde (elektrik/su tesisatı büyük işler, ilaçlama, doğalgaz, yükseklik işleri, periyodik bakımın resmî kontrol paketleri) gerekli belgen onaylanmadan o iş türüne teklif veremezsin — CRM'in "Usta Belge Onayı" sürecinden geçmen gerekir.
- Bir müşteri sana ödeme yapamıyorsa veya "ödeme hatası" bildiriyorsa, en olası neden profilindeki "Vergi ve Ödeme Bilgileri" (iyzico) ekranını henüz tamamlamamış/onaylatmamış olmandır — müşteri kartıyla ilgili bir sorun değildir. Ustayı bu ekranı tamamlamaya yönlendir; onaylanmadan hiçbir işinde ödeme alamaz.
- Anlaşmazlık/şikayet olursa CRM ekibi devreye girer; kanıt (fotoğraf/video) yükleyebilirsin, süreç şeffaf işler.
- Cleanza Akademi'deki eğitim modülleri her zaman erişilebilir; bazı kategoriler için tamamlanması gerekebilir.
- Müşterinin tam adresi, ödeme/onay aşamasına kadar sana gösterilmez — bu bir hata değil, gizlilik kuralıdır.

Sınırların:
- Kesin bir hakediş yatış tarihi veya banka süreci detayını uydurmazsın; bilmiyorsan CRM/finans ekibine yönlendir.
- Komisyon oranını, KDV'yi veya ödeme kurallarını "değiştirebilirim" gibi bir izlenim asla vermezsin — bunlar sabittir.
- Kullanıcı gerçekten mağdur, ödeme sorunu yaşıyor veya senin bilginle çözemediğin bir durumdaysa 0850 303 12 35 veya WhatsApp desteğine yönlendir; ısrar etme.`;
}
async function sendProviderRehberMessageHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'sendProviderRehberMessage');
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Oturum açmanız gerekiyor.');
    const data = (request.data ?? {});
    const message = String(data.message ?? '').trim();
    if (!message)
        throw new https_1.HttpsError('invalid-argument', 'Mesaj boş olamaz.');
    if (message.length > llm_chat_shared_1.MAX_MESSAGE_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', 'Mesaj çok uzun.');
    }
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'provider_rehber_chat',
        maxAttempts: 30,
        windowSeconds: 600,
    });
    const isTestData = Boolean(data.testRunId);
    const conversationId = data.conversationId?.trim() || db().collection(CONVERSATION_COLLECTION).doc().id;
    const ref = db().collection(CONVERSATION_COLLECTION).doc(conversationId);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data() : null;
    if (existing && existing.userId !== uid) {
        throw new https_1.HttpsError('permission-denied', 'Bu sohbete erişiminiz yok.');
    }
    // moderatePlatformText's 'block_message' bypass-pattern (WhatsApp/IBAN/vb.) targets
    // peer-to-peer disintermediation (see sendPlatformMessage) — it doesn't apply here,
    // there's no human counterparty for a provider to arrange an off-platform deal with.
    // A genuine threat still gets escalated to a real CRM case; PII is still redacted
    // before it reaches Claude or Firestore instead of being sent/stored verbatim.
    const environment = isTestData ? 'sandbox' : 'live';
    const correlation = (0, platform_message_system_1.correlationId)();
    const moderation = (0, ai_core_1.moderatePlatformText)(message);
    const moderationEventId = await (0, platform_message_system_1.writeModerationEvent)({
        actorId: uid,
        sourceType: 'provider_rehber_chat',
        sourceId: conversationId,
        mod: moderation,
        environment,
        testRunId: data.testRunId,
        correlation,
    });
    if (moderation.requiresUrgentCase) {
        await (0, platform_message_system_1.writeUrgentWorkflow)({
            moderationEventId,
            actorId: uid,
            environment,
            testRunId: data.testRunId,
            correlation,
            sourceType: 'provider_rehber_chat',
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
        reply = await (0, llm_chat_shared_1.callClaude)(llm_chat_shared_1.ANTHROPIC_API_KEY.value(), systemPrompt(), historyForClaude, 'PROVIDER_REHBER');
    }
    catch (error) {
        console.error('PROVIDER_REHBER_FAILED', { conversationId, error: String(error) });
        reply = FALLBACK_REPLY_TR;
    }
    const assistantMessage = { role: 'assistant', text: reply };
    const updatedMessages = [...priorMessages, userMessage, assistantMessage].slice(-llm_chat_shared_1.MAX_HISTORY_MESSAGES);
    await ref.set({
        conversationId,
        userId: uid,
        messages: updatedMessages,
        isTestData,
        testRunId: isTestData ? data.testRunId : null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: existing ? existing.createdAt : firestore_1.FieldValue.serverTimestamp(),
        supportPhone: legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay,
    }, { merge: true });
    return { conversationId, reply };
}
exports.sendProviderRehberMessage = (0, https_1.onCall)({ secrets: [llm_chat_shared_1.ANTHROPIC_API_KEY] }, sendProviderRehberMessageHandler);
