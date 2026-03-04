## Pricing Stats Cloud Function (precompute `pricing_stats`)

Bu dosya, Firebase Cloud Functions için hazır TypeScript kodu ve kurulum adımlarını içerir. Varsayılan fiyat alanı: **`jobs.price`** (tamamlanan/ödemesi alınmış işler). Aykırı filtre: p25–p75 dışını kırp (IQR trim). Minimum örnek: 10 altında doküman yazılmaz.

### Firestore şeması (çıktı)
Collection: `pricing_stats`

Doc ID örneği: `${category}_${city || 'all'}_${windowDays}`

Alanlar:
- `category`: string
- `city`: string (opsiyonel, yoksa `'all'`)
- `windowDays`: number (30/90/180/365)
- `sampleSize`: number
- `median`: number
- `p25`: number
- `p75`: number
- `avg`: number
- `updatedAt`: Timestamp

### Kaynak veri filtresi
- Collection: `jobs`
- `status` in [`completed`, `isTamamlandi` gibi] (uyarlayabilirsiniz)
- `paymentStatus` in [`odemeAlindi`, `isTamamlandi`] (isteğe bağlı, şu an comment’te)
- Tarih: `createdAt` son `windowDays`
- Fiyat: `price` (number > 0)

### Kurulum
```bash
cd functions
npm install firebase-admin firebase-functions
```

`functions/src/index.ts` içine aşağıdaki kodu ekleyin (veya ayrı dosya import edin):

```ts
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

admin.initializeApp();
const db = admin.firestore();

type PricingStat = {
  category: string;
  city?: string;
  windowDays: number;
  sampleSize: number;
  median: number;
  p25: number;
  p75: number;
  avg: number;
  updatedAt: FirebaseFirestore.Timestamp;
};

const WINDOWS = [30, 90, 180, 365];
const MIN_SAMPLE = 10;

// Yardımcı: persentil
const percentile = (arr: number[], p: number) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
};

const median = (arr: number[]) => percentile(arr, 50);

async function computeForWindow(windowDays: number) {
  const cutoff = admin.firestore.Timestamp.fromDate(
    new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000),
  );

  // jobs.price > 0, status completed
  const snap = await db
    .collection('jobs')
    .where('status', '==', 'completed')
    // .where('paymentStatus', 'in', ['odemeAlindi', 'isTamamlandi']) // istersen aç
    .where('createdAt', '>=', cutoff)
    .get();

  // category + city bucket
  const buckets = new Map<string, { category: string; city?: string; prices: number[] }>();

  snap.docs.forEach((d) => {
    const data = d.data();
    const cat = data.category as string | undefined;
    if (!cat) return;
    const city = (data.city as string | undefined) || 'all';
    const price = Number(data.price);
    if (!price || price <= 0) return;

    const key = `${cat}__${city}`;
    const bucket = buckets.get(key) || { category: cat, city, prices: [] };
    bucket.prices.push(price);
    buckets.set(key, bucket);
  });

  const writes: Promise<any>[] = [];

  for (const [, bucket] of buckets) {
    const { category, city, prices } = bucket;
    if (prices.length < MIN_SAMPLE) continue;

    // outlier trim (IQR)
    const p25 = percentile(prices, 25);
    const p75 = percentile(prices, 75);
    const trimmed = prices.filter((v) => v >= p25 && v <= p75);
    const arr = trimmed.length >= MIN_SAMPLE ? trimmed : prices;

    const stat: PricingStat = {
      category,
      city: city === 'all' ? undefined : city,
      windowDays,
      sampleSize: arr.length,
      median: median(arr),
      p25: percentile(arr, 25),
      p75: percentile(arr, 75),
      avg: arr.reduce((a, b) => a + b, 0) / arr.length,
      updatedAt: admin.firestore.Timestamp.now(),
    };

    const docId = `${category}_${city}_${windowDays}`;
    writes.push(db.collection('pricing_stats').doc(docId).set(stat, { merge: true }));
  }

  if (writes.length) {
    await Promise.all(writes);
  }
}

export const pricingStatsCron = functions.pubsub
  .schedule('0 2 * * *') // her gün 02:00
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    for (const w of WINDOWS) {
      await computeForWindow(w);
    }
  });

export const pricingStatsManual = functions.https.onRequest(async (req, res) => {
  const windowParam = req.query.windowDays ? Number(req.query.windowDays) : undefined;
  const windows = windowParam ? [windowParam] : WINDOWS;
  for (const w of windows) {
    await computeForWindow(w);
  }
  res.json({ ok: true, windows });
});
```

### Notlar
- Fiyat alanı: `jobs.price`. Kabul edilen teklif fiyatını kullanmak isterseniz `offers` koleksiyonundan accepted statüsüne göre sorgu ekleyip fallback yapabilirsiniz.
- Ayarları (MIN_SAMPLE, WINDOWS) kod içinde değiştirebilirsiniz.
- `paymentStatus` filtresi istiyorsanız yorum satırını açın.
- Cron saati: 02:00 Europe/Istanbul (isteğe göre değiştirin).
