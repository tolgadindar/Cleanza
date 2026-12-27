"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUYER_ORDERS_PATH = exports.DISTANCE_SALES_URL = void 0;
exports.trDate = trDate;
exports.trMoney = trMoney;
exports.orderInfoEmail = orderInfoEmail;
exports.withdrawalReceiptEmail = withdrawalReceiptEmail;
exports.withdrawalSellerText = withdrawalSellerText;
/**
 * Ürün + montaj siparişinde alıcıya ve satıcıya giden kalıcı yazılar:
 * sipariş sonrası ön bilgiler ve koşullar, cayma bildirimi teyidi
 * (Mesafeli Sözleşmeler Yönetmeliği). Metin `web/mesafeli-satis.html` ürün
 * bölümüyle birlikte değişir. Yalnız metin kurar; gönderim çağıranda.
 */
const legal_company_config_1 = require("../config/legal_company_config");
const product_checkout_return_1 = require("./product_checkout_return");
// company.appUrl (app.cleanza.com.tr) DNS'te yok; cleanza.com.tr'deki koşullar
// sayfasında da ürün bölümü yok. İkisi de uygulama sitesinden verilir.
exports.DISTANCE_SALES_URL = `${product_checkout_return_1.PRODUCT_PAGE_ORIGIN}/mesafeli-satis`;
exports.BUYER_ORDERS_PATH = `${product_checkout_return_1.PRODUCT_PAGE_ORIGIN.replace('https://', '')} adresinde telefon numaranızla giriş yapın, "Ürün Siparişlerim"`;
function trDate(ms) {
    return new Intl.DateTimeFormat('tr-TR', {
        timeZone: 'Europe/Istanbul',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(new Date(ms));
}
function trMoney(value) {
    return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} TL`;
}
function orderInfoEmail(input) {
    const seller = input.seller;
    const sellerTitle = seller?.title || input.sellerName;
    const sellerRows = seller
        ? [
            `Unvan: ${seller.title}`,
            seller.taxNumber ? `Vergi no: ${seller.taxNumber}` : '',
            `Adres: ${seller.address}`,
            `Telefon: ${seller.phone}`,
        ]
        : [`Ad: ${input.sellerName}`];
    const body = [
        input.customerName ? `Merhaba ${input.customerName},` : 'Merhaba,',
        '',
        'Ödemeniz alındı. Siparişinizin bilgileri ve koşulları aşağıda; bu e-postayı saklayın.',
        '',
        'SİPARİŞ',
        `Sipariş no: ${input.orderNo}`,
        `Sipariş tarihi: ${trDate(input.orderedAtMs)}`,
        ...input.lines.map((l) => `${l.quantity} adet ${l.title} (montaj dahil)`),
        `Toplam (ürün, montaj, hizmet bedeli ve vergiler dahil): ${trMoney(input.total)}`,
        `Montaj ilçesi: ${input.district} / ${input.city}`,
        input.installWish ? `Seçtiğiniz montaj zamanı: ${input.installWish}` : '',
        'Ödeme: iyzico güvenli ödeme sayfasında kartla. Açık onayınız olmadan sizden ek ücret istenmez.',
        '',
        'SATICI',
        ...sellerRows,
        '',
        'ARACI HİZMET SAĞLAYICI',
        `${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (Cleanza)`,
        `MERSİS: ${legal_company_config_1.LegalCompanyConfig.mersisNumber}`,
        `Vergi dairesi ve no: ${legal_company_config_1.LegalCompanyConfig.taxOffice} ${legal_company_config_1.LegalCompanyConfig.taxNumber}`,
        `Adres: ${legal_company_config_1.LegalCompanyConfig.registeredAddress}`,
        `E-posta: ${legal_company_config_1.LegalCompanyConfig.legalEmail}`,
        `Telefon: ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}`,
        '',
        'TESLİM VE MONTAJ',
        'Ürün, montaj günü adresinize teslim edilir ve takılır. Montaj günü sipariş tarihinden en çok 30 gün sonrası olabilir. Usta siparişi 24 saat içinde onaylar. Onaylamazsa ödemenizin tamamı en geç 14 gün içinde iade edilir.',
        '',
        'MONTAJDAN ÖNCE İPTAL',
        `Ürün takılana kadar siparişi iptal edebilirsiniz: ${exports.BUYER_ORDERS_PATH} bölümünden, ${legal_company_config_1.LegalCompanyConfig.legalEmail} adresine yazarak ya da ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay} numarasını arayarak. Ödemenizin tamamı, bildiriminizin ulaşmasından itibaren en geç 14 gün içinde iade edilir.`,
        '',
        'CAYMA HAKKI',
        'Ürünü teslim aldığınız günden başlayarak 14 gün içinde, gerekçe göstermeden ve ceza ödemeden sözleşmeden cayabilirsiniz. Ürünü talimatına uygun kullanmaktan doğan değişikliklerden sorumlu olmazsınız.',
        'İsteğinize veya kişisel ihtiyacınıza göre özel hazırlanan ürünlerde cayma hakkı kullanılamaz. Böyle bir ürün, ürün sayfasında ayrıca belirtilir.',
        `Caymak için ${exports.BUYER_ORDERS_PATH} bölümündeki "Cayma bildir" düğmesine basın. Dilerseniz ${legal_company_config_1.LegalCompanyConfig.legalEmail} adresine sipariş numaranızı yazın ya da satıcıya bildirin. Bildiriminizi aldığımızı size teyit eder, satıcıya iletiriz.`,
        '',
        'Aşağıdaki formu da kullanabilirsiniz:',
        `Kime: ${sellerTitle}${seller ? `, ${seller.address}` : ''} ve ${legal_company_config_1.LegalCompanyConfig.legalEntityTitle} (Cleanza), ${legal_company_config_1.LegalCompanyConfig.registeredAddress}, ${legal_company_config_1.LegalCompanyConfig.legalEmail}`,
        'Aşağıdaki sözleşmeden cayma hakkımı kullandığımı beyan ederim.',
        `Sipariş numarası: ${input.orderNo}`,
        'Sipariş tarihi veya teslim tarihi:',
        'Cayılan ürün ve hizmet:',
        'Bedeli:',
        'Ad soyad:',
        'Adres:',
        'İmza (yalnız kâğıtta gönderilirse):',
        'Tarih:',
        '',
        'ÜRÜNÜN GERİ ALINMASI',
        'Satıcı, cayma bildiriminizden itibaren en geç 14 gün içinde, sizinle kararlaştırdığı günde ürünü adresinizde söküp geri alır. Söküm, taşıma ve iade için sizden ücret istenmez.',
        '',
        'PARA İADESİ',
        'Montajdan önce cayarsanız: bildiriminizin ulaştığı tarihten itibaren en geç 14 gün içinde.',
        'Montajdan sonra cayarsanız: ürün satıcıya teslim edildiği tarihten itibaren en geç 14 gün içinde. Satıcı ürünü 14 gün içinde almazsa iade süresi bu 14 günün sonunda başlar.',
        'Ödemenin tamamı, montaj dahil, ödediğiniz karta tek seferde ve masrafsız iade edilir. Tutarın hesabınıza yansıma süresi bankanıza bağlıdır.',
        '',
        'SİPARİŞ YERİNE GETİRİLEMEZSE',
        'Satıcı ürünü teslim etmez veya montajı süresinde yapmazsa sözleşmeyi sona erdirebilirsiniz; ödemeniz, bildiriminizden itibaren 14 gün içinde yasal faiziyle iade edilir. Siparişin yerine getirilmesi imkânsız hale gelirse, bunun öğrenildiği tarihten itibaren 3 gün içinde size yazılı olarak bildirilir ve ödemeniz bildirimden itibaren en geç 14 gün içinde iade edilir. Ürünün stokta olmaması imkânsızlık sayılmaz.',
        '',
        'AYIPLI ÜRÜN VE FATURA',
        "6502 sayılı Tüketicinin Korunması Hakkında Kanun'dan doğan ayıplı mal ve hizmet haklarınız saklıdır. Ürün ve montaj faturasını satıcı düzenler.",
        '',
        'ŞİKÂYET',
        `Şikâyetinizi ${legal_company_config_1.LegalCompanyConfig.legalEmail} veya ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay} üzerinden iletebilirsiniz. Tüketici hakem heyetine veya, 6502 sayılı Kanun'un 73/A maddesi uyarınca dava açılmadan önce arabulucuya başvurmak şartıyla, tüketici mahkemesine başvurabilirsiniz.`,
        '',
        `Mesafeli satış koşulları: ${exports.DISTANCE_SALES_URL}`,
    ];
    return {
        subject: `Cleanza siparişiniz: bilgiler ve koşullar (${input.orderNo})`,
        body: body.filter((row, i) => row !== '' || body[i - 1] !== '').join('\n'),
    };
}
function withdrawalReceiptEmail(input) {
    return {
        subject: `Cleanza: Cayma bildiriminiz alındı (${input.orderNo})`,
        body: [
            'Merhaba,',
            '',
            `${trDate(input.noticeAtMs)} tarihli cayma bildiriminizi aldık ve satıcıya ilettik.`,
            `Sipariş no: ${input.orderNo}`,
            `Ürün: ${input.title}`,
            '',
            `Satıcı en geç ${trDate(input.takeBackByMs)} gününe kadar, sizinle kararlaştıracağı günde ürünü adresinizden söküp geri alır. Sizden ücret istenmez.`,
            'Ödemenizin tamamı, ürün satıcıya teslim edildikten sonra en geç 14 gün içinde ödediğiniz karta iade edilir. Satıcı ürünü bu süre içinde almazsa iade süresi yukarıdaki günün sonunda başlar.',
            '',
            `Sorunuz olursa: ${legal_company_config_1.LegalCompanyConfig.legalEmail}, ${legal_company_config_1.LegalCompanyConfig.supportPhoneDisplay}.`,
        ].join('\n'),
    };
}
function withdrawalSellerText(input) {
    return {
        title: 'Müşteri cayma bildirdi',
        body: `${input.title}: ${trDate(input.takeBackByMs)} gününe kadar müşteriyle gün kararlaştırın ve ürünü ücretsiz söküp geri alın. Montaj ücretinizin sizde kalması ve geri ödeyeceğiniz tutar satıcı şartlarına göre belirlenir; sonucu size bildiririz.`,
    };
}
