/**
 * Ürün + montaj siparişinde alıcıya ve satıcıya giden kalıcı yazılar:
 * sipariş sonrası ön bilgiler ve koşullar, cayma bildirimi teyidi
 * (Mesafeli Sözleşmeler Yönetmeliği). Metin `web/mesafeli-satis.html` ürün
 * bölümüyle birlikte değişir. Yalnız metin kurar; gönderim çağıranda.
 */
import { LegalCompanyConfig as company } from '../config/legal_company_config';
import type { BuyerFacingSeller } from '../payments/provider_finance_private';
import { PRODUCT_PAGE_ORIGIN } from './product_checkout_return';

// company.appUrl (app.cleanza.com.tr) DNS'te yok; cleanza.com.tr'deki koşullar
// sayfasında da ürün bölümü yok. İkisi de uygulama sitesinden verilir.
export const DISTANCE_SALES_URL = `${PRODUCT_PAGE_ORIGIN}/mesafeli-satis`;
export const BUYER_ORDERS_PATH = `${PRODUCT_PAGE_ORIGIN.replace('https://', '')} adresinde telefon numaranızla giriş yapın, "Ürün Siparişlerim"`;

export function trDate(ms: number): string {
  return new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(ms));
}

export function trMoney(value: number): string {
  return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} TL`;
}

export type OrderMail = { subject: string; body: string };

export function orderInfoEmail(input: {
  orderNo: string;
  customerName: string;
  orderedAtMs: number;
  lines: { title: string; quantity: number }[];
  total: number;
  district: string;
  city: string;
  installWish: string;
  seller: BuyerFacingSeller | null;
  sellerName: string;
}): OrderMail {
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
    `${company.legalEntityTitle} (Cleanza)`,
    `MERSİS: ${company.mersisNumber}`,
    `Vergi dairesi ve no: ${company.taxOffice} ${company.taxNumber}`,
    `Adres: ${company.registeredAddress}`,
    `E-posta: ${company.legalEmail}`,
    `Telefon: ${company.supportPhoneDisplay}`,
    '',
    'TESLİM VE MONTAJ',
    'Ürün, montaj günü adresinize teslim edilir ve takılır. Montaj günü sipariş tarihinden en çok 30 gün sonrası olabilir. Usta siparişi 24 saat içinde onaylar. Onaylamazsa ödemenizin tamamı en geç 14 gün içinde iade edilir.',
    '',
    'MONTAJDAN ÖNCE İPTAL',
    `Ürün takılana kadar siparişi iptal edebilirsiniz: ${BUYER_ORDERS_PATH} bölümünden, ${company.legalEmail} adresine yazarak ya da ${company.supportPhoneDisplay} numarasını arayarak. Ödemenizin tamamı, bildiriminizin ulaşmasından itibaren en geç 14 gün içinde iade edilir.`,
    '',
    'CAYMA HAKKI',
    'Ürünü teslim aldığınız günden başlayarak 14 gün içinde, gerekçe göstermeden ve ceza ödemeden sözleşmeden cayabilirsiniz. Ürünü talimatına uygun kullanmaktan doğan değişikliklerden sorumlu olmazsınız.',
    'İsteğinize veya kişisel ihtiyacınıza göre özel hazırlanan ürünlerde cayma hakkı kullanılamaz. Böyle bir ürün, ürün sayfasında ayrıca belirtilir.',
    `Caymak için ${BUYER_ORDERS_PATH} bölümündeki "Cayma bildir" düğmesine basın. Dilerseniz ${company.legalEmail} adresine sipariş numaranızı yazın ya da satıcıya bildirin. Bildiriminizi aldığımızı size teyit eder, satıcıya iletiriz.`,
    '',
    'Aşağıdaki formu da kullanabilirsiniz:',
    `Kime: ${sellerTitle}${seller ? `, ${seller.address}` : ''} ve ${company.legalEntityTitle} (Cleanza), ${company.registeredAddress}, ${company.legalEmail}`,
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
    `Şikâyetinizi ${company.legalEmail} veya ${company.supportPhoneDisplay} üzerinden iletebilirsiniz. Tüketici hakem heyetine veya, 6502 sayılı Kanun'un 73/A maddesi uyarınca dava açılmadan önce arabulucuya başvurmak şartıyla, tüketici mahkemesine başvurabilirsiniz.`,
    '',
    `Mesafeli satış koşulları: ${DISTANCE_SALES_URL}`,
  ];
  return {
    subject: `Cleanza siparişiniz: bilgiler ve koşullar (${input.orderNo})`,
    body: body.filter((row, i) => row !== '' || body[i - 1] !== '').join('\n'),
  };
}

export function withdrawalReceiptEmail(input: {
  orderNo: string;
  title: string;
  noticeAtMs: number;
  takeBackByMs: number;
}): OrderMail {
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
      `Sorunuz olursa: ${company.legalEmail}, ${company.supportPhoneDisplay}.`,
    ].join('\n'),
  };
}

export function withdrawalSellerText(input: { title: string; takeBackByMs: number }): { title: string; body: string } {
  return {
    title: 'Müşteri cayma bildirdi',
    body: `${input.title}: ${trDate(input.takeBackByMs)} gününe kadar müşteriyle gün kararlaştırın ve ürünü ücretsiz söküp geri alın. Montaj ücretinizin sizde kalması ve geri ödeyeceğiniz tutar satıcı şartlarına göre belirlenir; sonucu size bildiririz.`,
  };
}
