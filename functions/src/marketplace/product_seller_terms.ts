/**
 * Satıcı şartları (ürün satışı). Metnin tek kaynağı burası: uygulama metni ve
 * sürümü `productSellerTerms` ile sunucudan alır. Onayı yalnız satıcının
 * kendisi verir; ekip "usta adına" kaydederken onay verilmiş sayılmaz ve ürün
 * satıcı onaylamadan yayına alınmaz. Metin değişirse sürüm de değişir.
 */
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

export const SELLER_TERMS_VERSION = '2026-12-27';
export const SELLER_TERMS_TITLE = 'Satıcı şartları: montaj ücreti ve cayma';
export const SELLER_TERMS_ITEMS: readonly string[] = [
  'Montajın ayrı hizmet olarak satıldığı siparişte müşteri montajdan sonraki 14 gün içinde cayarsa montaj ücreti satıcıda kalır. Satıcı yalnız ürün bedelini geri öder. Cleanza kendi hizmet bedelini müşteriye iade eder ve satıcıdan istemez.',
  'Montaj ücretinin satıcıda kalması için siparişte montaj fotoğrafı bulunmalıdır. Ürün ayıplı veya yanlışsa ya da montaj hatalıysa satıcı kendisine aktarılan tutarın tamamını geri öder.',
  'Klima, kombi ve sigorta grubu ile ayrı montaj seçeneği sunulmayan siparişler montaj dahil tek fiyatla satılır. Bu siparişlerde müşteri cayarsa satıcı kendisine aktarılan tutarın tamamını geri öder ve müşteriye iade edilen Cleanza hizmet bedelini de karşılar.',
  'Müşteri montaj istemezse ürünü, seçtiği gün ve saatte satıcının sipariş ekranında yazan adresinden kendisi teslim alır. Bu siparişte satıcıya yalnız ürün bedeli ödenir.',
  'Satıcı, cayma bildiriminden itibaren en geç 14 gün içinde, müşteriyle kararlaştırdığı günde ürünü adresinde söküp geri alır. Söküm, taşıma ve iade için müşteriden ücret istemez.',
  'Cleanza, satıcının geri ödeyeceği tutarı sonraki hakedişlerden mahsup edebilir.',
];
/** Eski uygulama onay kutusunu göstermez; mesaj ne yapacağını söyler. */
export const SELLER_TERMS_REQUIRED_MESSAGE =
  'Ürün kaydetmek için satıcı şartlarını onaylayın. Onay kutusunu görmüyorsanız uygulamayı güncelleyin ya da cleanza-app-35ca2.web.app adresinden girin.';

const db = () => adminFirestore();
const ref = (uid: string) => db().collection('productSellerTerms').doc(uid);

export async function hasAcceptedSellerTerms(uid: string): Promise<boolean> {
  return (await ref(uid).get()).data()?.version === SELLER_TERMS_VERSION;
}

/** Kim, ne zaman, hangi sürümü (ve hangi metni) onayladı. */
export async function recordSellerTermsAcceptance(
  uid: string,
  markers: { isTestData: boolean; testRunId: string | null },
): Promise<void> {
  const at = adminFieldValue().serverTimestamp();
  const batch = db().batch();
  batch.set(ref(uid), { sellerUid: uid, version: SELLER_TERMS_VERSION, acceptedAt: at, ...markers });
  batch.set(ref(uid).collection('acceptances').doc(SELLER_TERMS_VERSION), {
    version: SELLER_TERMS_VERSION,
    title: SELLER_TERMS_TITLE,
    items: [...SELLER_TERMS_ITEMS],
    acceptedByUid: uid,
    acceptedAt: at,
    ...markers,
  });
  await batch.commit();
}
