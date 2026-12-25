/**
 * Satıcı şartları (ürün satışı). Metnin tek kaynağı burası: uygulama metni ve
 * sürümü `productSellerTerms` ile sunucudan alır. Onayı yalnız satıcının
 * kendisi verir; ekip "usta adına" kaydederken onay verilmiş sayılmaz ve ürün
 * satıcı onaylamadan yayına alınmaz. Metin değişirse sürüm de değişir.
 */
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

export const SELLER_TERMS_VERSION = '2026-12-24';
export const SELLER_TERMS_TITLE = 'Satıcı şartları: cayma halinde';
export const SELLER_TERMS_ITEMS: readonly string[] = [
  'Müşteri cayarsa satıcı kendisine aktarılan tutarı geri öder ve müşteriye iade edilen Cleanza hizmet bedelini de karşılar. Cleanza bu tutarları sonraki hakedişlerden mahsup edebilir.',
  'Satıcı, cayma bildiriminden itibaren en geç 14 gün içinde, müşteriyle kararlaştırdığı günde ürünü adresinde söküp geri alır. Söküm, taşıma ve iade için müşteriden ücret istemez.',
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
