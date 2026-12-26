"use strict";
/**
 * What Elif asks and answers when she calls a customer who left a request
 * (customer_lead_follow_up.ts). Written after the owner's own test call on
 * 2026-12-26: she asked nothing concrete and answered everything with "ekibimiz
 * sizi arayacak". The questions are the app's own intake questions
 * (lib/features/job_create/job_intake_config.dart) in spoken form.
 * WAITING FOR THE OWNER'S APPROVAL of the exact words; change them only with a
 * new approval. Pure: no I/O.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CUSTOMER_CALL_TEXTS = exports.CUSTOMER_JOB_QUESTIONS = void 0;
exports.customerCallScript = customerCallScript;
/** Two job questions per service label (HALLETSIN_SERVICE_LABELS). */
exports.CUSTOMER_JOB_QUESTIONS = {
    Temizlik: ['Ev mi, iş yeri mi temizlenecek; kaç oda?', 'Eşyalı mı, boş mu? Tadilat sonrası temizlik mi?'],
    'Su Tesisatı': [
        'Sorun ne: su mu akıtıyor, tıkanıklık mı var, su mu gelmiyor?',
        'Sorun nerede: mutfak, banyo, tuvalet? Alt kata sızıntı var mı?',
    ],
    Elektrik: [
        'Sorun ne: elektrik mi yok, sigorta mı atıyor, yoksa avize ya da priz gibi bir montaj mı?',
        'Tüm evde mi, tek bir odada mı? Kıvılcım ya da yanık kokusu var mı?',
    ],
    'Boya/Badana': ['Kaç oda boyanacak, tavan da dahil mi?', 'Ev eşyalı mı? Duvarlarda rutubet ya da çatlak var mı?'],
    Montaj: ['Ne monte edilecek, kaç adet?', 'Ürün elinizde hazır mı? Duvara delik açılacak mı?'],
    Tadilat: ['Nerede tadilat yapılacak: banyo, mutfak, evin tamamı?', 'Hangi işler var: kırım, fayans, tesisat, boya? Yaklaşık kaç metrekare?'],
    'Beyaz Eşya': ['Hangi cihaz, markası ne?', 'Sorunu ne: çalışmıyor mu, su mu akıtıyor, hata kodu mu veriyor?'],
    'Kombi ve Klima': ['Kombi mi, klima mı; markası ne?', 'Arıza mı var, bakım mı, montaj mı? Hata kodu görünüyor mu?'],
    Peyzaj: ['Ne yapılacak: çim biçme, budama, dikim, sulama?', 'Bahçe yaklaşık kaç metrekare?'],
    'Kapı/Pencere': ['Kapı mı, pencere mi; ahşap mı, PVC mi, çelik mi?', 'Sorun ne: kapanmıyor mu, kırık mı, kilidi mi bozuk?'],
    'İlaçlama / Haşere': ['Hangi haşere: hamam böceği, karınca, fare, tahta kurusu?', 'Ev mi, iş yeri mi; yaklaşık kaç metrekare?'],
    'Periyodik Bakım': ['Hangi cihaz ya da sistemin bakımı yapılacak, kaç adet?', 'Şu an bir arıza var mı? Bakım tek seferlik mi, düzenli mi olsun?'],
    Çilingir: ['Şu an kapıda mı kaldınız, yoksa kilit mi değişecek?', 'Çelik kapı mı, ahşap kapı mı, kasa mı?'],
    'Su Arıtma': ['Yeni cihaz mı takılacak, filtre mi değişecek, arıza mı var?', 'Cihazın markasını biliyor musunuz?'],
    'Demir Doğrama': ['Ne yapılacak: korkuluk, kapı, pencere demiri, merdiven?', 'Ölçüleri biliyor musunuz? Eski demir sökülecek mi?'],
};
exports.CUSTOMER_CALL_TEXTS = {
    unknownService: ['Hangi iş için ustaya ihtiyacınız var?', 'Sorunu ya da yapılacak işi kısaca anlatır mısınız?'],
    where: 'Hangi ilçe ve mahalledesiniz?',
    when: 'Hangi gün ve saat aralığı size uygun?',
    timeNoted: 'Bunu yazdım. Gün ve saat, usta onaylayınca kesinleşir.',
    price: 'Fiyatı usta, işin ayrıntısına göre veriyor. Biz size sunuyoruz, kabul edip etmemek size kalmış.',
    urgent: 'Acil olduğunu talebinize yazdım. Ustanın geliş saatini şu an söyleyemem.',
    payment: 'Ödeme Cleanza üzerinden, iyzico ile güvenli şekilde alınır. Ustaya elden ödeme yapmayın.',
    photo: "Fotoğrafı WhatsApp'tan 0544 199 50 35 numarasına gönderebilirsiniz.",
    unknown: 'Bunu kesin bilmiyorum, sizi yanıltmak istemem. Sorunuzu talebinize yazdım.',
    electricDanger: 'Güvenliğiniz için ana sigortayı kapatın ve prize dokunmayın.',
    gasDanger: "Gaz vanasını kapatın, camları açın, elektrik düğmelerine dokunmayın ve hemen 187'yi arayın.",
    waterDanger: 'Önce ana su vanasını kapatın.',
    close: 'Uygun ustayı arıyoruz. Bulduğumuzda fiyatı size sunacağız. Siz onaylamadan ödeme yapmazsınız. İyi günler.',
};
function customerCallScript(serviceLabel) {
    const t = exports.CUSTOMER_CALL_TEXTS;
    const [first, second] = exports.CUSTOMER_JOB_QUESTIONS[serviceLabel] ?? t.unknownService;
    return [
        `Kişi Cleanza'dan ${serviceLabel} hizmeti istedi. Açılışta kendini tanıttın; kendini ya da yapay zekâ olduğunu tekrar anlatma, hemen ilk soruya geç. Canlı, güler yüzlü ve kısa cümlelerle konuş.`,
        'Görüşme iki üç dakika sürebilir. Soruları tek tek, sırayla sor. Her soruda cevabı bekle, cevabı kısaca tekrar edip sonrakine geç. Zaten söylediği şeyi yeniden sorma.',
        `Soru 1: "${first}"`,
        `Soru 2: "${second}"`,
        `Soru 3: "${t.where}" Açık adres, kapı numarası isteme.`,
        `Soru 4: "${t.when}"`,
        `Gün ya da saat söylerse: "${t.timeNoted}"`,
        'Cevap anlamsız geldiyse ya da işle ilgisizse yanlış duymuş olabilirsin: tahmin etme, "Tam anlayamadım, tekrar eder misiniz?" de.',
        `Fiyat sorarsa: "${t.price}" Rakam verme.`,
        `Acele ettiğini söylerse: "${t.urgent}" Sonra sorulara devam et.`,
        `Ödemeyi sorarsa: "${t.payment}"`,
        `Fotoğraf göndermek isterse ya da işi anlatmakta zorlanırsa: "${t.photo}"`,
        `Kıvılcım, yanık kokusu ya da çarpılma varsa önce: "${t.electricDanger}" Gaz kokusu varsa önce: "${t.gasDanger}" Su basıyorsa önce: "${t.waterDanger}"`,
        `Cevabını bilmediğin bir şey sorarsa: "${t.unknown}"`,
        'Bu görüşmede "ekibimiz", "ekibimize iletiyorum", "size dönüş yapacaklar" gibi cümleler kurma; bu kural diğer talimatlardan önce gelir.',
        `Dört soru bitince öğrendiklerini tek cümlede özetle ve doğru mu diye sor. Onaylarsa aynen şunu söyle ve görüşmeyi bitir: "${t.close}"`,
    ];
}
