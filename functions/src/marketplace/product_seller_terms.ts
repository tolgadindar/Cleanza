/**
 * Satıcı şartları (ürün satışı). Metnin tek kaynağı burası: uygulama metni ve
 * sürümü `productSellerTerms` ile sunucudan alır. Onayı yalnız satıcının
 * kendisi verir; ekip "usta adına" kaydederken onay verilmiş sayılmaz ve ürün
 * satıcı onaylamadan yayına alınmaz. Metin değişirse sürüm de değişir.
 */
import { roundMoney } from '../pricing/cleanza_pricing';
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

/** Cayma halinde satıcıda kalan montaj ücretinin sipariş başına üst sınırı (TL). */
export const INSTALL_FEE_COVER_LIMIT = 2000;

export const SELLER_TERMS_VERSION = '2026-12-27';
export const SELLER_TERMS_TITLE = 'Satıcı şartları: cayma halinde';
export const SELLER_TERMS_ITEMS: readonly string[] = [
  'Müşteri montajdan sonraki 14 gün içinde cayarsa ödediği tutarın tamamı kendisine iade edilir. Satıcı ürün bedelini geri öder. Montaj ücreti, sipariş başına en çok 2.000 TL olmak üzere satıcıda kalır ve müşteriye bu tutarı Cleanza iade eder. Montaj ücretinin 2.000 TL üstünde kalan kısmını satıcı geri öder. Cleanza hizmet bedelini ve ödeme kuruluşu kesintisini satıcıdan istemez.',
  'Montaj ücretinin satıcıda kalması için siparişte montaj fotoğrafı bulunması ve Cleanza onayı gerekir. Ürün ayıplı veya yanlışsa ya da montaj hatalıysa satıcı kendisine aktarılan tutarın tamamını geri öder.',
  'Satıcı, cayma bildiriminden itibaren en geç 14 gün içinde, müşteriyle kararlaştırdığı günde ürünü adresinde söküp geri alır. Söküm, taşıma ve iade için müşteriden ücret istemez.',
  'Cleanza, satıcının geri ödeyeceği tutarı sonraki hakedişlerden mahsup edebilir.',
];

/**
 * Cayma hesabı (satıcı kusuru yoksa). Müşteriye iade her durumda tamdır; bu
 * yalnız Cleanza ile satıcı arasındaki paylaşımdır. Fotoğraf ve kusur kontrolünü
 * ekip yapar, tutarlar ekibe öneri olarak gider.
 */
export function withdrawalSettlement(job: Record<string, unknown>): {
  installFeeKept: number;
  sellerRepays: number;
} {
  const amount = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const items = Array.isArray(job.productItems) ? (job.productItems as Record<string, unknown>[]) : [];
  const installFee = items.reduce(
    (sum, item) => sum + (amount(item.unitInstallFee) + amount(item.unitExtraInstallFee)) * amount(item.quantity),
    0,
  );
  const sellerAmount = amount(job.agreedPrice);
  const installFeeKept = roundMoney(Math.min(installFee, INSTALL_FEE_COVER_LIMIT, sellerAmount));
  return { installFeeKept, sellerRepays: roundMoney(sellerAmount - installFeeKept) };
}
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
