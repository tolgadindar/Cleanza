/**
 * The jobs an usta can put a fixed price on, and their scope: data only. The
 * app reads the list from the server, so a job is added here and nowhere else.
 *
 * Owner, 2026-12-29: cover every subcategory that can carry a fixed price.
 * Left out, by subcategory of lib/core/catalog:
 * - Needs a licence: gas and boiler work, gas circuit of an air conditioner
 *   (installing or removing one included), electrical panel, new lines and
 *   fault repair, pest control, work at height, official inspections.
 * - Cannot be priced unseen: bathroom, kitchen and full renovation, renewing
 *   pipes, damp, demolition, anything made to measure, garden design.
 *
 * Never reuse or rename an id: ustas' saved prices are keyed by it. When a
 * scope changes in a way that changes the price, give the job a new id.
 */
/** basit: small and quick; orta: needs more skill, time or care; genis: a whole home. */
export type PriceScope = 'basit' | 'orta' | 'genis';

export type FixedPriceJob = {
  id: string;
  serviceId: string;
  /** Which usta tier may price it (usta_tier_core.ts). */
  scope: PriceScope;
  title: string;
  includes: string;
  excludes: string;
  /** Outside this range the app asks "are you sure?". A typing check, never a price rule. */
  askBelow: number;
  askAbove: number;
};

type ScopedJob = Omit<FixedPriceJob, 'serviceId' | 'scope'>;

const job = (
  id: string,
  title: string,
  includes: string,
  excludes: string,
  askBelow = 100,
  askAbove = 10000,
): ScopedJob => ({ id, title, includes, excludes, askBelow, askAbove });

const PAINT_LABOUR =
  'Duvar ve tavana iki kat boya, küçük çatlak tamiri, zemin ve eşya örtme. Boş ya da eşyası toplanmış ev.';
const PAINT_EXCLUDES = 'Rutubet, alçı, kapı ve pencere boyası.';

function paintJobs(id: string, home: string, below: number, above: number): ScopedJob[] {
  return [
    {
      id: `boya_${id}_iscilik`,
      title: `${home} boya, yalnız işçilik`,
      includes: PAINT_LABOUR,
      excludes: `Boya ve malzeme müşteriden. ${PAINT_EXCLUDES}`,
      askBelow: below,
      askAbove: above,
    },
    {
      id: `boya_${id}_malzemeli`,
      title: `${home} boya, malzeme dahil`,
      includes: `${PAINT_LABOUR} Silikonlu iç cephe boyası ve sarf malzemesi.`,
      excludes: PAINT_EXCLUDES,
      askBelow: Math.round(below * 1.3),
      askAbove: above * 2,
    },
  ];
}


/** Service id -> its name; the order customers and ustas see. */
export const FIXED_PRICE_SERVICES: Record<string, string> = {
  temizlik: 'Temizlik',
  su_tesisati: 'Su Tesisatı',
  elektrik: 'Elektrik',
  boya_badana: 'Boya Badana',
  montaj: 'Montaj',
  tadilat: 'Tadilat',
  beyaz_esya: 'Beyaz Eşya',
  klima: 'Kombi ve Klima',
  peyzaj: 'Peyzaj',
  kapi_pencere: 'Kapı / Pencere',
  cilingir: 'Çilingir',
  su_aritma: 'Su Arıtma',
  periodic_maintenance: 'Periyodik Bakım',
};

const JOBS_BY_SERVICE: Record<string, readonly ScopedJob[]> = {
  temizlik: [
    job('ev_temizligi_1_1', '1+1 ev temizliği (net 60 m²’ye kadar)', 'Zeminlerin süpürülüp silinmesi, toz alma, mutfak ve banyonun yüzey temizliği.', 'Temizlik malzemesi, dolap içi, cam, halı ve koltuk yıkama, ütü.', 500, 15000),
    job('ev_temizligi_2_1', '2+1 ev temizliği (net 90 m²’ye kadar)', 'Zeminlerin süpürülüp silinmesi, toz alma, mutfak ve banyonun yüzey temizliği.', 'Temizlik malzemesi, dolap içi, cam, halı ve koltuk yıkama, ütü.', 500, 15000),
    job('ev_temizligi_3_1', '3+1 ev temizliği (net 120 m²’ye kadar)', 'Zeminlerin süpürülüp silinmesi, toz alma, mutfak ve banyonun yüzey temizliği.', 'Temizlik malzemesi, dolap içi, cam, halı ve koltuk yıkama, ütü.', 500, 15000),
    job('bos_ev_temizligi_1_1', '1+1 boş ev temizliği (net 60 m²’ye kadar)', 'Boş evde zemin, kapı, dolap içi, mutfak, banyo ve camların iç yüzü. Temizlik malzemesi dahil.', 'Boya, harç ve inşaat kalıntısı, camların dış yüzü.', 800, 25000),
    job('bos_ev_temizligi_2_1', '2+1 boş ev temizliği (net 90 m²’ye kadar)', 'Boş evde zemin, kapı, dolap içi, mutfak, banyo ve camların iç yüzü. Temizlik malzemesi dahil.', 'Boya, harç ve inşaat kalıntısı, camların dış yüzü.', 800, 25000),
    job('bos_ev_temizligi_3_1', '3+1 boş ev temizliği (net 120 m²’ye kadar)', 'Boş evde zemin, kapı, dolap içi, mutfak, banyo ve camların iç yüzü. Temizlik malzemesi dahil.', 'Boya, harç ve inşaat kalıntısı, camların dış yüzü.', 800, 25000),
    job('ofis_temizligi', 'Ofis temizliği (100 m²’ye kadar)', 'Zemin, masa üstü, mutfak ve tuvalet temizliği, çöplerin toplanması. Tek sefer.', 'Temizlik malzemesi, cam ve halı yıkama.', 500, 15000),
    job('mutfak_derin', 'Mutfak derin temizliği', 'Dolapların içi ve dışı, tezgâh, fayans, ocak, fırın ve davlumbazın yağdan arındırılması.', 'Buzdolabı arkası, davlumbazın sökülmesi, camın dış yüzü.', 300, 10000),
    job('banyo_derin', 'Banyo derin temizliği', 'Bir banyoda fayans, derz yüzeyi, duşakabin, klozet ve bataryaların kireçten arındırılması.', 'Derz yenileme, silikon değişimi, küf için boya.', 300, 10000),
    job('cam_temizligi', 'Cam temizliği (10 pencereye kadar)', 'Camların iç yüzü ve içeriden güvenle erişilen dış yüzü, çerçeve ve pervazlar.', 'Dışarıdan erişim, cam balkon, panjur.', 300, 10000),
    job('merdiven_temizligi', 'Apartman merdiveni temizliği (5 kata kadar)', 'Merdiven, sahanlık, korkuluk ve giriş zemininin süpürülüp silinmesi. Tek sefer.', 'Bodrum, otopark, cam ve asansör içi detay temizliği.', 200, 10000),
    job('koltuk_takimi', 'Koltuk takımı yıkama', 'Yerinde makineyle yıkama. İki üçlü ve iki tekliye kadar bir kumaş takım.', 'Deri koltuk, kuruma süresi, çıkmayan leke için garanti.', 300, 10000),
    job('kose_koltuk', 'Köşe koltuk yıkama', 'Altı kişiliğe kadar bir kumaş köşe koltuğun yerinde makineyle yıkanması.', 'Deri koltuk, çıkmayan leke için garanti.', 300, 10000),
    job('tekli_koltuk', 'Tekli koltuk ya da berjer yıkama', 'Bir kumaş tekli koltuğun yerinde makineyle yıkanması.', 'Deri koltuk, çıkmayan leke için garanti.'),
    job('yatak_tek', 'Tek kişilik yatak yıkama', 'Yatağın iki yüzünün yerinde makineyle yıkanması.', 'Baza ve başlık, çıkmayan leke için garanti.'),
    job('yatak_cift', 'Çift kişilik yatak yıkama', 'Yatağın iki yüzünün yerinde makineyle yıkanması.', 'Baza ve başlık, çıkmayan leke için garanti.'),
    job('hali_yikama', 'Halı yıkama (6 m²’ye kadar bir halı)', 'Halının evden alınması, yıkanması, kurutulması ve geri getirilmesi.', 'İpek, yün ve el dokuması halı, saçak ve overlok tamiri.'),
    job('perde_yikama', 'Perde yıkama (bir pencere)', 'Bir pencerenin tül ve fon perdesinin sökülmesi, yıkanması ve yeniden asılması.', 'Stor, zebra ve jaluzi perde, ütü isteyen özel kumaş.'),
  ],
  su_tesisati: [
    job('klozet_kapagi', 'Klozet kapağı değişimi', 'Eski kapağın sökülmesi, yeni kapağın takılması.', 'Kapağın kendisi.'),
    job('batarya', 'Batarya değişimi', 'Lavabo, eviye ya da banyo bataryasının sökülmesi, yenisinin takılması, sızdırma kontrolü.', 'Batarya, ankastre batarya, duvar içi boru işi.'),
    job('sifon', 'Sifon değişimi', 'Lavabo ya da eviye sifonunun değişimi, sızdırma kontrolü.', 'Sifonun kendisi.'),
    job('klozet_ic_takim', 'Klozet iç takım değişimi', 'Görünür rezervuarın iç takımının değişimi, su ayarı.', 'İç takımın kendisi, gömme rezervuar.'),
    job('basit_gider_acma', 'Basit gider açma', 'Tek lavabo, eviye ya da duş giderinin el aletiyle açılması.', 'Ana hat, kırma ve kameralı işlem.'),
    job('ara_musluk', 'Ara musluk değişimi', 'Taharet, çamaşır makinesi ya da lavabo altı musluğunun değişimi, sızdırma kontrolü.', 'Musluğun kendisi, duvar içinde kırılan boru.'),
    job('dus_seti', 'Duş başlığı ve hortumu değişimi', 'Duş başlığı, hortum ve askısının değişimi, sızdırma kontrolü.', 'Duş setinin kendisi, ankastre sistem.'),
    job('rezervuar', 'Görünür rezervuar değişimi', 'Eski rezervuarın sökülmesi, yenisinin takılması, su ayarı ve sızdırma kontrolü.', 'Rezervuarın kendisi, gömme rezervuar.'),
    job('klozet_degisimi', 'Klozet değişimi', 'Eski klozetin sökülmesi, yenisinin aynı gidere takılması, silikon ve sızdırma kontrolü.', 'Klozetin kendisi, gider yerinin değişmesi, fayans işi, eskisinin atılması.', 300, 15000),
    job('lavabo_degisimi', 'Lavabo değişimi', 'Eski lavabonun sökülmesi, yenisinin aynı yere takılması, sifon ve batarya bağlantısı.', 'Lavabo ve batarya, dolap, fayans işi.', 200, 15000),
    job('eviye_degisimi', 'Eviye değişimi', 'Aynı ölçüde eviyenin değişimi, sifon ve batarya bağlantısı, silikon.', 'Eviye ve batarya, tezgâh kesimi.', 200, 15000),
    job('termosifon', 'Elektrikli termosifon montajı', '80 litreye kadar termosifonun duvara asılması, hazır su bağlantısı ve prize takılması.', 'Termosifon, yeni su ya da elektrik hattı, eski cihazın atılması.', 300, 15000),
    job('klozet_tikanikligi', 'Klozet tıkanıklığı açma', 'Tek klozetin el aletiyle açılması ve denenmesi.', 'Klozetin sökülmesi, ana hat, kırma işi.'),
    job('makineli_gider_acma', 'Makineyle gider açma', 'Tek giderin 10 metreye kadar makineyle açılması ve denenmesi.', 'Bina ana hattı, kırma, kameralı görüntüleme.', 200, 15000),
    job('yer_suzgeci', 'Yer süzgeci yenileme', 'Süzgeç ızgarası ve koku önleyicinin değişimi.', 'Süzgecin kendisi, fayans kırma, süzgeç gövdesinin değişimi.'),
    job('su_kacagi_tespiti', 'Cihazla su kaçağı tespiti', 'Bir dairede kaçak yerinin cihazla aranması ve sonucun fotoğrafla bildirilmesi.', 'Onarım, kırma, resmî rapor.', 300, 20000),
    job('radyator_vanasi', 'Radyatör vanası değişimi', 'Bir petekte giriş ya da dönüş vanasının değişimi, su alma ve sızdırma kontrolü.', 'Vananın kendisi, kombiye müdahale, boru değişimi.'),
  ],
  elektrik: [
    job('avize_takma', 'Avize takma', 'Hazır tavan bağlantısına bir avizenin takılması ve denenmesi.', 'Avize, yeni kablo çekme, 3 metreden yüksek tavan.'),
    job('priz_anahtar', 'Priz veya anahtar değişimi', 'Bir priz ya da anahtarın aynı yerde değişimi.', 'Priz ya da anahtarın kendisi, yeni hat çekme.'),
    job('spot_degisimi', 'Spot değişimi', 'Bir spotun aynı yerde değişimi ve denenmesi.', 'Spotun kendisi, yeni delik ve kablo.'),
    job('aplik', 'Aplik takma', 'Hazır duvar bağlantısına bir apliğin takılması ve denenmesi.', 'Aplik, yeni kablo çekme.'),
    job('tavan_armaturu', 'Tavan armatürü değişimi', 'LED panel, floresan ya da plafonyerin aynı yerde değişimi ve denenmesi.', 'Armatürün kendisi, yeni kablo, 3 metreden yüksek tavan.'),
    job('ray_spot', 'Ray spot takma', '2 metreye kadar rayın hazır tavan bağlantısına takılması, spotların yerleştirilmesi.', 'Ray ve spotlar, yeni kablo, 3 metreden yüksek tavan.'),
    job('vantilatorlu_avize', 'Vantilatörlü avize takma', 'Hazır tavan bağlantısına kurulması, sabitlenmesi ve denenmesi.', 'Avize, yeni kablo, asma tavan güçlendirme.'),
    job('sensorlu_lamba', 'Sensörlü lamba takma', 'Hazır bağlantıya bir sensörlü lambanın takılması ve ayarı.', 'Lamba, yeni kablo çekme.'),
    job('kapi_zili', 'Kapı zili değişimi', 'Bir zilin ve butonunun aynı yerde değişimi ya da kablosuz zil takılması.', 'Zilin kendisi, yeni kablo, apartman zil panosu.'),
    job('diafon', 'Daire içi diafon değişimi', 'Daire içindeki diafonun, sisteme uyumlu yenisiyle değişimi ve denenmesi.', 'Diafonun kendisi, kapı önü paneli, bina hattı.'),
    job('kablosuz_kamera', 'Kablosuz kamera kurulumu', 'Bir kameranın takılması, internete bağlanması ve telefonda açılması.', 'Kamera, yeni priz ya da kablo, kayıt cihazı.'),
    job('banyo_aspiratoru', 'Banyo aspiratörü değişimi', 'Aspiratörün aynı deliğe ve hazır bağlantıya takılması, denenmesi.', 'Aspiratör, delik açma, baca işi.'),
  ],
  boya_badana: [
    job('boya_oda_iscilik', 'Tek oda boya, yalnız işçilik', `20 m² tabana kadar bir oda. ${PAINT_LABOUR}`, `Boya ve malzeme müşteriden. ${PAINT_EXCLUDES}`, 1000, 30000),
    job('boya_oda_malzemeli', 'Tek oda boya, malzeme dahil', `20 m² tabana kadar bir oda. ${PAINT_LABOUR} Silikonlu iç cephe boyası ve sarf malzemesi.`, PAINT_EXCLUDES, 1300, 60000),
    ...paintJobs('1_1', '1+1 ev (net 60 m²’ye kadar)', 3000, 60000),
    ...paintJobs('2_1', '2+1 ev (net 90 m²’ye kadar)', 4000, 90000),
    ...paintJobs('3_1', '3+1 ev (net 120 m²’ye kadar)', 5000, 120000),
    ...paintJobs('4_1', '4+1 ev (net 150 m²’ye kadar)', 6000, 150000),
    job('boya_tavan_iscilik', 'Tek oda tavan boyası, yalnız işçilik', '20 m²’ye kadar bir tavana iki kat boya, zemin ve eşya örtme.', 'Boya ve malzeme müşteriden. Rutubet, alçı, kartonpiyer onarımı.', 500, 20000),
    job('boya_tavan_malzemeli', 'Tek oda tavan boyası, malzeme dahil', '20 m²’ye kadar bir tavana iki kat boya, zemin ve eşya örtme. Tavan boyası ve sarf malzemesi.', 'Rutubet, alçı, kartonpiyer onarımı.', 650, 40000),
    job('boya_rotus', 'Tek duvar boya (10 m²’ye kadar)', 'Bir duvara iki kat boya, küçük delik ve çatlak tamiri, zemin örtme.', 'Boya müşteriden. Rutubet, renk tutturma garantisi.', 200, 15000),
    job('boya_ic_kapi', 'İç kapı boyama (bir kapı)', 'Bir ahşap kapı ve kasasının zımparalanması, iki kat boyanması.', 'Boya müşteriden. Lake ve vernik, kapı tamiri.', 200, 15000),
    job('duvar_kagidi', 'Duvar kâğıdı uygulama (tek duvar, 12 m²’ye kadar)', 'Düz bir duvara kâğıdın kesilip yapıştırılması. Yapıştırıcı dahil.', 'Kâğıdın kendisi, eski kâğıdın sökülmesi, duvar düzeltme.', 300, 15000),
  ],
  montaj: [
    job('tv_askisi', 'TV duvara asma', '65 inçe kadar TV askısının duvara, TV’nin askıya takılması.', 'Askı aparatı, kablo gizleme, alçıpan duvar güçlendirme.'),
    job('kornis', 'Korniş takma', 'Bir pencereye 3 metreye kadar korniş takılması.', 'Kornişin kendisi, perde dikimi.'),
    job('stor_perde', 'Stor perde takma', 'Bir pencereye hazır stor ya da zebra perdenin takılması.', 'Perdenin kendisi.'),
    job('raf', 'Raf takma', 'Bir duvar rafının takılması.', 'Rafın kendisi.'),
    job('gardirop_kurulum', 'Gardırop kurulumu', 'Kutulu, dışa açılan en fazla 3 kapılı bir gardırobun kurulması ve duvara sabitlenmesi.', 'Gardırop, sürgülü kapı, taşıma, eski dolabın sökülmesi.'),
    job('tv_askisi_buyuk', 'Büyük TV duvara asma (66 ile 85 inç)', 'TV askısının duvara, TV’nin iki kişiyle askıya takılması.', 'Askı aparatı, kablo gizleme, alçıpan duvar güçlendirme.', 200, 15000),
    job('gardirop_buyuk', 'Büyük gardırop kurulumu (4 ile 6 kapılı)', 'Kutulu, dışa açılan kapılı gardırobun kurulması ve duvara sabitlenmesi.', 'Gardırop, sürgülü kapı, taşıma, eski dolabın sökülmesi.', 300, 20000),
    job('gardirop_surgulu', 'Sürgülü gardırop kurulumu (3 kapıya kadar)', 'Kutulu, sürgülü kapılı bir gardırobun kurulması, kapı raylarının ayarı ve duvara sabitlenmesi.', 'Gardırop, taşıma, eski dolabın sökülmesi.', 300, 20000),
    job('karyola_baza', 'Karyola ya da baza kurulumu', 'Bir karyola ya da bazanın ve başlığının kurulması.', 'Ürünün kendisi, taşıma, eski yatağın sökülmesi.'),
    job('sifonyer', 'Şifonyer ya da komodin kurulumu', 'Kutulu, en fazla 6 çekmeceli bir ürünün kurulması ve sabitlenmesi.', 'Ürünün kendisi, taşıma.'),
    job('kitaplik', 'Kitaplık kurulumu', 'Kutulu, 2 metreye kadar bir kitaplığın kurulması ve duvara sabitlenmesi.', 'Ürünün kendisi, taşıma.'),
    job('tv_unitesi', 'TV ünitesi kurulumu', 'Kutulu bir TV ünitesinin kurulması, varsa duvar rafının takılması.', 'Ürünün kendisi, TV’nin asılması, taşıma.'),
    job('calisma_masasi', 'Çalışma masası ve koltuğu kurulumu', 'Ev ya da ofis için bir masa ile bir koltuğun kurulması.', 'Ürünlerin kendisi, taşıma, kablo düzeni.'),
    job('yemek_masasi', 'Yemek masası takımı kurulumu', 'Bir masa ile en fazla 6 sandalyenin kurulması.', 'Ürünlerin kendisi, taşıma.'),
    job('ayna', 'Ayna asma', '1 m²’ye kadar bir aynanın duvara sabitlenmesi.', 'Aynanın kendisi, cam kesimi, elektrik bağlantısı.'),
    job('banyo_aksesuari', 'Banyo aksesuarı takma (5 parçaya kadar)', 'Havluluk, sabunluk, kâğıtlık gibi parçaların delinerek takılması.', 'Aksesuarlar, kırılan fayansın değişimi.'),
    job('tablo_asma', 'Tablo asma (5 parçaya kadar)', 'Tabloların ölçülüp duvara asılması.', 'Tablolar, ağır taş ya da metal pano.'),
    job('camasir_askisi', 'Duvar ya da tavan çamaşır askısı takma', 'Bir askının sabitlenmesi ve denenmesi.', 'Askının kendisi, alçıpan güçlendirme.'),
    job('dusakabin', 'Duşakabin montajı', 'Hazır, 100x100 cm’ye kadar bir kabinin kurulması ve silikonlanması.', 'Kabin, duş teknesi, eski kabinin sökülmesi, cam kesimi.', 300, 20000),
    job('ankastre_firin', 'Ankastre fırın takma', 'Elektrikli fırının hazır yuvaya yerleştirilmesi, sabitlenmesi ve prize takılması.', 'Fırın, dolap kesimi, yeni elektrik hattı.'),
    job('davlumbaz', 'Davlumbaz takma', 'Davlumbazın duvara ya da dolaba takılması, hazır baca çıkışına bağlanması.', 'Davlumbaz, baca açma, yeni elektrik hattı.'),
    job('kapi_hidroligi', 'Kapı hidroliği takma', 'Bir kapıya hidrolik kapatıcının takılması ve ayarı.', 'Hidroliğin kendisi, yangın kapısı.'),
    job('beyaz_tahta', 'Ofis panosu ya da projeksiyon askısı takma', 'Bir pano, beyaz tahta ya da projeksiyon askısının duvara veya tavana takılması.', 'Ürünün kendisi, kablo çekme.'),
  ],
  tadilat: [
    job('silikon_yenileme', 'Silikon yenileme', 'Bir banyo ya da mutfakta 5 metreye kadar eski silikonun sökülmesi ve yenisinin çekilmesi.', 'Fayans ve derz işi, küfün altındaki rutubetin giderilmesi.'),
    job('derz_yenileme', 'Derz yenileme (10 m²’ye kadar)', 'Eski derzin kazınması, yeni derzin çekilmesi ve temizlenmesi. Derz malzemesi dahil.', 'Kırık fayans değişimi, epoksi derz.', 300, 20000),
    job('kirik_fayans', 'Kırık fayans değişimi (3 adede kadar)', 'Kırık fayansın sökülmesi, yenisinin yapıştırılması ve derz.', 'Fayansın kendisi, altındaki tesisat işi.'),
    job('duvar_tamiri', 'Küçük duvar tamiri (3 noktaya kadar)', 'El büyüklüğüne kadar delik ya da çatlağın alçıyla kapatılması ve zımpara.', 'Boya, rutubet, yapısal çatlak.'),
    job('dolap_ayari', 'Dolap kapağı ayarı ve menteşe değişimi (5 kapağa kadar)', 'Kapakların ayarlanması, bozuk menteşelerin değişimi.', 'Menteşeler, kapak ve gövde değişimi.'),
    job('cekmece_rayi', 'Çekmece rayı değişimi (3 çekmeceye kadar)', 'Eski rayların sökülmesi, yenilerinin takılması ve ayarı.', 'Raylar, çekmece gövdesi tamiri.'),
    job('laminat_oda', 'Tek oda laminat parke döşeme, yalnız işçilik', '20 m²’ye kadar boş ve düz zemine şilte ve parkenin döşenmesi.', 'Parke, şilte ve süpürgelik, eski zeminin sökülmesi, tesviye, kapı kesimi.', 1000, 40000),
    job('supurgelik', 'Süpürgelik takma (20 metreye kadar)', 'Bir odada süpürgeliğin kesilmesi ve takılması.', 'Süpürgelik, eskisinin sökülmesi, duvar tamiri.', 300, 15000),
  ],
  beyaz_esya: [
    job('camasir_makinesi_ariza_tespiti', 'Çamaşır makinesi arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Onarım, yedek parça, cihazın servise taşınması.'),
    job('bulasik_makinesi_ariza_tespiti', 'Bulaşık makinesi arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Onarım, yedek parça, cihazın servise taşınması.'),
    job('buzdolabi_ariza_tespiti', 'Buzdolabı arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Onarım, yedek parça, cihazın servise taşınması.'),
    job('kurutma_makinesi_ariza_tespiti', 'Kurutma makinesi arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Onarım, yedek parça, cihazın servise taşınması.'),
    job('elektrikli_firin_ariza_tespiti', 'Elektrikli fırın ya da ocak arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Gazlı ve gaz bağlantılı cihaz, onarım, yedek parça.'),
    job('camasir_makinesi_kurulum', 'Çamaşır makinesi kurulumu', 'Yerine yerleştirme, hazır musluk, gider ve prize bağlama, denge ayarı ve deneme.', 'Yeni tesisat, taşıma, garanti başlatma.'),
    job('bulasik_makinesi_kurulum', 'Bulaşık makinesi kurulumu', 'Hazır musluk, gider ve prize bağlama, denge ayarı ve deneme.', 'Yeni tesisat, dolap kesimi, ankastre kapak takma, garanti başlatma.'),
    job('kurutma_makinesi_kurulum', 'Kurutma makinesi kurulumu', 'Yere ya da çamaşır makinesinin üstüne kurulması ve denenmesi.', 'Bağlantı kiti, yeni elektrik ya da gider hattı.'),
    job('camasir_makinesi_bakim', 'Çamaşır makinesi bakımı', 'Filtre, deterjan gözü ve conta temizliği, hortum ve denge kontrolü.', 'Yedek parça, makinenin içinin sökülmesi.'),
  ],
  klima: [
    job('klima_bakim', 'Duvar tipi klima bakımı', 'Bir duvar tipi klimanın iç ve dış ünite temizliği, filtre ve gider kontrolü.', 'Gaz dolumu, parça, sepetli ya da iskeleli erişim.'),
    job('salon_klima_bakim', 'Salon tipi klima bakımı', 'Bir salon tipi klimanın iç ve dış ünite temizliği, filtre ve gider kontrolü.', 'Gaz dolumu, parça, sepetli ya da iskeleli erişim.', 200, 15000),
    job('klima_ariza_tespiti', 'Klima arıza tespiti', 'Bir klimanın kontrolü, arızanın bulunması ve onarım fiyatının önceden söylenmesi.', 'Gaz devresine müdahale, gaz dolumu, onarım, parça.'),
    job('petek_temizligi_6', 'Petek temizliği (6 peteğe kadar)', 'Tesisatın makine ve ilaçla yıkanması, su alma ve hava alma.', 'Kombi bakımı, petek ya da vana değişimi.', 300, 20000),
    job('petek_temizligi_10', 'Petek temizliği (7 ile 10 petek)', 'Tesisatın makine ve ilaçla yıkanması, su alma ve hava alma.', 'Kombi bakımı, petek ya da vana değişimi.', 300, 25000),
    job('oda_termostati', 'Oda termostatı değişimi', 'Duvardaki termostatın, uyumlu yenisiyle aynı yerde değişimi ve ayarı.', 'Termostatın kendisi, kombi kapağının açılması, yeni kablo.'),
  ],
  peyzaj: [
    job('cim_bicme_100', 'Çim biçme (100 m²’ye kadar)', 'Düz bahçede çimin bir kez biçilmesi, kenarların düzeltilmesi, çimin torbalanması.', 'Diz boyunu geçmiş ot, atığın taşınması, eğimli arazi.', 200, 10000),
    job('cim_bicme_250', 'Çim biçme (250 m²’ye kadar)', 'Düz bahçede çimin bir kez biçilmesi, kenarların düzeltilmesi, çimin torbalanması.', 'Diz boyunu geçmiş ot, atığın taşınması, eğimli arazi.', 200, 15000),
    job('cim_bicme_500', 'Çim biçme (500 m²’ye kadar)', 'Düz bahçede çimin bir kez biçilmesi, kenarların düzeltilmesi, çimin torbalanması.', 'Diz boyunu geçmiş ot, atığın taşınması, eğimli arazi.', 200, 25000),
    job('bahce_temizligi_100', 'Bahçe temizliği (100 m²’ye kadar)', 'Yabani otun kesilmesi, yaprak ve küçük dalların toplanıp torbalanması.', 'Ağaç budama, moloz, atığın taşınması, ot ilacı.', 300, 15000),
    job('bahce_temizligi_250', 'Bahçe temizliği (250 m²’ye kadar)', 'Yabani otun kesilmesi, yaprak ve küçük dalların toplanıp torbalanması.', 'Ağaç budama, moloz, atığın taşınması, ot ilacı.', 300, 25000),
    job('agac_budama', 'Ağaç budama (4 metreye kadar bir ağaç)', 'Yerden ya da merdivenle erişilen bir ağacın budanması, dalların toplanması.', 'Palmiye, ağaç kesimi, izin gereken ağaç, elektrik hattına yakın iş, atığın taşınması.', 200, 15000),
    job('cit_budama', 'Çit bitkisi budama (20 metreye kadar)', '2 metre yüksekliğe kadar çit bitkisinin düzeltilmesi, dalların toplanması.', 'Atığın taşınması, kök sökümü.', 200, 15000),
    job('fidan_dikimi', 'Fidan dikimi (5 adede kadar)', 'Çukurların açılması, fidanların dikilmesi ve ilk sulama.', 'Fidan, toprak ve gübre, 1 metreden büyük kök yumağı.'),
    job('cim_bakimi', 'Çim gübreleme ve havalandırma (100 m²’ye kadar)', 'Çimin havalandırılması ve gübrenin atılması. Tek sefer.', 'Gübre, tohum, ilaç, biçme.', 200, 15000),
    job('sulama_basligi', 'Sulama başlığı değişimi (5 adede kadar)', 'Bozuk başlıkların değişimi ve yön ayarı.', 'Başlıklar, boru, vana ve kontrol ünitesi.'),
  ],
  kapi_pencere: [
    job('ic_kapi_ayari', 'İç kapı ayarı', 'Sürten ya da kapanmayan bir iç kapının ayarlanması.', 'Menteşe ve kilit değişimi, kasa değişimi.'),
    job('celik_kapi_ayari', 'Çelik kapı ayarı', 'Bir çelik kapının menteşe ve kilit karşılığı ayarı.', 'Kilit, fitil ve menteşe değişimi, kaynak.'),
    job('kapi_mentesesi', 'Kapı menteşesi değişimi (bir kapı)', 'Bir iç kapının menteşelerinin değişimi ve ayarı.', 'Menteşeler, kasa ya da kanat tamiri.'),
    job('kapi_kolu', 'Kapı kolu değişimi', 'Bir iç kapı kolunun aynı ölçüde değişimi.', 'Kolun kendisi, kapıda yeni delik açma.'),
    job('ic_kapi_kilidi', 'İç kapı kilidi değişimi', 'Bir iç kapının gömme kilidinin aynı ölçüde değişimi.', 'Kilidin kendisi, çelik kapı, kapıda yeni yuva açma.'),
    job('pvc_pencere_ayari', 'PVC pencere ayarı (3 kanada kadar)', 'Kanatların ayarlanması ve hareketli parçaların yağlanması.', 'Parça ve cam değişimi.'),
    job('pencere_kolu', 'Pencere kolu değişimi (3 adede kadar)', 'PVC pencere kollarının değişimi ve denenmesi.', 'Kollar, ispanyolet mekanizması.'),
    job('ispanyolet', 'Pencere mekanizması değişimi (bir kanat)', 'Bir PVC kanatta ispanyoletin uyumlu parçayla değişimi ve ayarı.', 'Parçanın kendisi, cam ve kanat değişimi.'),
    job('pencere_fitili', 'Pencere fitili değişimi (bir pencere)', 'Eski fitilin sökülmesi, yenisinin takılması. İki kanada kadar.', 'Fitilin kendisi, cam değişimi.'),
    job('sineklik_tulu', 'Sineklik tülü değişimi (bir kanat)', 'Var olan sineklik çerçevesine yeni tül takılması. Tül dahil.', 'Yeni çerçeve, pileli sineklik.'),
    job('panjur_ipi', 'Panjur ipi değişimi', 'Elle açılan bir panjurun ipinin değişimi ve denenmesi.', 'Motorlu panjur, lamel değişimi, dışarıdan erişim.'),
  ],
  cilingir: [
    job('kapi_acma_gunduz', 'Gündüz kapı açma', '08.00 ile 19.00 arasında kilitli kalmamış, çekilmiş bir daire kapısının açılması.', 'Kilitlenmiş kapı, kasa, yeni kilit. Usta kapıda kimlik ve oturma bilgisi ister.'),
    job('barel_degisimi', 'Barel değişimi', 'Standart bir barelin sökülmesi, yenisinin takılması.', 'Barelin kendisi, çelik kapı kilit gövdesi.'),
    job('kapi_acma_gece', 'Gece kapı açma', '19.00 ile 08.00 arasında kilitli kalmamış, çekilmiş bir daire kapısının açılması.', 'Kilitlenmiş kapı, kasa, yeni kilit. Usta kapıda kimlik ve oturma bilgisi ister.', 100, 15000),
    job('gomme_kilit', 'Dış kapı gömme kilit değişimi', 'Ahşap bir dış kapının gömme kilidinin aynı ölçüde değişimi.', 'Kilidin kendisi, çelik kapı, kapıda yeni yuva açma.'),
    job('ek_kilit', 'Ek emniyet kilidi takma', 'Ahşap ya da çelik kapıya bir ek kilit, sürgü ya da zincir takılması.', 'Kilidin kendisi, elektronik kilit.'),
  ],
  su_aritma: [
    job('aritma_filtre_iscilik', 'Su arıtma filtresi değişimi, yalnız işçilik', 'Tezgâh altı bir cihazda filtrelerin değişimi, yıkama ve sızdırma kontrolü.', 'Filtreler müşteriden. Membran, tank ve pompa.'),
    job('aritma_filtre_dahil', 'Su arıtma filtresi değişimi, filtreler dahil', 'Tezgâh altı bir cihazda üç ön filtrenin sağlanması ve değişimi, yıkama ve sızdırma kontrolü.', 'Membran, tank ve pompa.', 200, 15000),
    job('aritma_kurulum', 'Tezgâh altı su arıtma cihazı kurulumu', 'Cihazın yerleştirilmesi, su ve gider bağlantısı, musluğun takılması ve deneme.', 'Cihaz, mermer ya da granit delme, yeni su hattı.'),
    job('aritma_ariza_tespiti', 'Su arıtma cihazı arıza tespiti', 'Cihazın yerinde kontrolü, arızanın bulunması ve onarım fiyatının onarımdan önce söylenmesi.', 'Onarım, yedek parça, cihazın servise taşınması.'),
  ],
  periodic_maintenance: [
    job('ev_bakim_kontrolu', 'Ev bakım kontrolü (120 m²’ye kadar)', 'Musluk, sifon, silikon, kapı, pencere ve dolapların gözle kontrolü, eksiklerin fotoğraflı listesi.', 'Onarım, elektrik ve doğal gaz muayenesi, resmî rapor.', 200, 10000),
  ],
};

/**
 * Jobs that are not `basit` (owner decision 2 Jan 2027). Every service keeps
 * simple jobs: a new usta of any trade needs something to start with.
 */
export const MEDIUM_JOBS: readonly string[] = [
  'bos_ev_temizligi_1_1', 'bos_ev_temizligi_2_1', 'bos_ev_temizligi_3_1',
  'klozet_degisimi', 'lavabo_degisimi', 'eviye_degisimi', 'termosifon', 'makineli_gider_acma', 'su_kacagi_tespiti',
  'radyator_vanasi',
  'ray_spot', 'vantilatorlu_avize', 'diafon', 'banyo_aspiratoru',
  'boya_1_1_iscilik', 'boya_1_1_malzemeli', 'boya_2_1_iscilik', 'boya_2_1_malzemeli', 'duvar_kagidi',
  'tv_askisi_buyuk', 'gardirop_buyuk', 'gardirop_surgulu', 'dusakabin', 'ankastre_firin', 'davlumbaz',
  'derz_yenileme', 'laminat_oda',
  'salon_klima_bakim', 'petek_temizligi_6', 'petek_temizligi_10',
  'cim_bicme_500', 'bahce_temizligi_250', 'agac_budama',
  'ispanyolet',
  'gomme_kilit',
  'aritma_kurulum',
];
export const LARGE_JOBS: readonly string[] = [
  'boya_3_1_iscilik', 'boya_3_1_malzemeli', 'boya_4_1_iscilik', 'boya_4_1_malzemeli',
];

const scopeOf = (id: string): PriceScope =>
  LARGE_JOBS.includes(id) ? 'genis' : MEDIUM_JOBS.includes(id) ? 'orta' : 'basit';

export const FIXED_PRICE_JOBS: readonly FixedPriceJob[] = Object.entries(JOBS_BY_SERVICE).flatMap(
  ([serviceId, jobs]) => jobs.map((scoped) => ({ ...scoped, serviceId, scope: scopeOf(scoped.id) })),
);
