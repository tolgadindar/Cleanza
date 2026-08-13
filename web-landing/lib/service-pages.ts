export type ServiceSeoPage = {
  slug: string;
  name: string;
  shortName: string;
  metaTitle: string;
  metaDescription: string;
  intro: string;
  commonJobs: string[];
  preparation: string[];
  searchTerms: string[];
};

export const SERVICE_SEO_PAGES: ServiceSeoPage[] = [
  {
    slug: "ev-ofis-temizligi",
    name: "İzmir Ev ve Ofis Temizliği",
    shortName: "Temizlik",
    metaTitle: "İzmir Ev ve Ofis Temizliği | Cleanza",
    metaDescription:
      "İzmir'de ev, ofis ve inşaat sonrası temizlik ihtiyacınızı anlatın; kapsamı netleştirin ve uygun hizmet sağlayıcılardan teklif alın.",
    intro:
      "Düzenli ev temizliği, taşınma öncesi veya sonrası temizlik, ofis temizliği ve inşaat sonrası detaylı temizlik için ihtiyacınızı tek talepte açıklayın.",
    commonJobs: ["Ev temizliği", "Ofis temizliği", "Taşınma temizliği", "İnşaat sonrası temizlik"],
    preparation: ["Temizlenecek alanın yaklaşık büyüklüğünü belirtin.", "Öncelikli odaları ve yüzeyleri yazın.", "Malzeme veya ekipman beklentinizi açıkça ekleyin."],
    searchTerms: ["İzmir temizlik", "ev temizliği", "ofis temizliği"],
  },
  {
    slug: "su-tesisati",
    name: "İzmir Su Tesisatı ve Tesisatçı Hizmetleri",
    shortName: "Su Tesisatı",
    metaTitle: "İzmir Su Tesisatçısı ve Tesisat Hizmetleri | Cleanza",
    metaDescription:
      "İzmir'de su kaçağı, musluk, lavabo, gider ve tesisat işleri için talep oluşturun; uygun tesisat ustalarından teklif alın.",
    intro:
      "Su kaçağı şüphesi, tıkanıklık, armatür değişimi, gider sorunu ve tesisat yenileme işlerinde arızanın belirtilerini ve erişim koşullarını paylaşın.",
    commonJobs: ["Su kaçağı kontrolü", "Musluk ve armatür montajı", "Lavabo ve gider açma", "Tesisat hattı yenileme"],
    preparation: ["Sorunun ne zaman başladığını belirtin.", "Mümkünse fotoğraf veya kısa video ekleyin.", "Ana vanaya ve arızalı bölgeye erişim durumunu yazın."],
    searchTerms: ["İzmir tesisatçı", "su tesisatı", "su kaçağı ustası"],
  },
  {
    slug: "elektrik-ustasi",
    name: "İzmir Elektrik Ustası Hizmetleri",
    shortName: "Elektrik",
    metaTitle: "İzmir Elektrik Ustası ve Elektrik Arıza Hizmeti | Cleanza",
    metaDescription:
      "İzmir'de elektrik arızası, priz, aydınlatma, sigorta ve tesisat işleri için kapsamı belirtin; uygun ustalardan teklif alın.",
    intro:
      "Elektrik kesintisi, sigorta atması, priz veya anahtar değişimi, aydınlatma montajı ve tesisat düzenleme işleri için güvenli ve anlaşılır bir talep oluşturun.",
    commonJobs: ["Elektrik arıza tespiti", "Priz ve anahtar değişimi", "Aydınlatma montajı", "Sigorta kutusu ve hat kontrolü"],
    preparation: ["Arızanın yalnızca bir noktada mı tüm mekânda mı olduğunu yazın.", "Yanık kokusu veya ısınma varsa sistemi kullanmayın.", "İstenen montaj noktası ve ürün bilgisini ekleyin."],
    searchTerms: ["İzmir elektrikçi", "elektrik ustası", "elektrik arıza"],
  },
  {
    slug: "boya-badana",
    name: "İzmir Boya Badana Hizmetleri",
    shortName: "Boya Badana",
    metaTitle: "İzmir Boya Badana Ustası | Cleanza",
    metaDescription:
      "İzmir'de iç cephe, dış cephe ve oda boya badana işleri için alanı ve yüzey durumunu paylaşın; ustalardan teklif alın.",
    intro:
      "Oda, daire, ofis ve ortak alan boya işlerinde metrekare, duvar durumu, renk değişimi ve eşya durumunu belirterek karşılaştırılabilir teklifler alın.",
    commonJobs: ["Oda ve daire boyama", "Ofis boyama", "Tavan boyası", "Yüzey düzeltme ve astar"],
    preparation: ["Yaklaşık metrekareyi ve oda sayısını yazın.", "Duvarlarda nem, çatlak veya kabarma varsa belirtin.", "Malzemenin kim tarafından sağlanacağını netleştirin."],
    searchTerms: ["İzmir boyacı", "boya badana ustası", "ev boyama"],
  },
  {
    slug: "fayans-seramik",
    name: "İzmir Fayans ve Seramik Ustası",
    shortName: "Fayans ve Seramik",
    metaTitle: "İzmir Fayans ve Seramik Ustası | Cleanza",
    metaDescription:
      "İzmir'de fayans, seramik, derz ve zemin kaplama işleri için ölçü ve yüzey bilgisini paylaşın; uygun ustalardan teklif alın.",
    intro:
      "Banyo, mutfak, balkon ve zemin seramik uygulamalarında alan ölçüsü, mevcut kaplama ve seçilen malzeme bilgisini paylaşarak işi netleştirin.",
    commonJobs: ["Banyo seramiği", "Mutfak tezgâh arası fayans", "Zemin seramiği", "Derz yenileme"],
    preparation: ["Uygulama alanının en ve boy ölçülerini ekleyin.", "Eski kaplamanın sökülüp sökülmeyeceğini belirtin.", "Seramik ölçüsü ve temin durumunu yazın."],
    searchTerms: ["İzmir fayans ustası", "seramik ustası", "derz yenileme"],
  },
  {
    slug: "montaj",
    name: "İzmir Montaj Ustası Hizmetleri",
    shortName: "Montaj",
    metaTitle: "İzmir Montaj Ustası ve Kurulum Hizmetleri | Cleanza",
    metaDescription:
      "İzmir'de mobilya, raf, TV ünitesi, perde ve ev ekipmanı montajı için talep oluşturun; uygun ustalardan teklif alın.",
    intro:
      "Mobilya kurulumu, duvar montajı ve ev ekipmanı sabitleme işlerinde ürün modeli, duvar türü ve montaj noktasını önceden paylaşın.",
    commonJobs: ["Mobilya kurulumu", "Raf ve aksesuar montajı", "TV ünitesi montajı", "Perde ve korniş montajı"],
    preparation: ["Ürün marka/modeli veya kurulum kılavuzunu ekleyin.", "Duvarın beton, tuğla veya alçıpan olduğunu belirtin.", "Eksik bağlantı parçası olup olmadığını kontrol edin."],
    searchTerms: ["İzmir montaj ustası", "mobilya montajı", "duvar montajı"],
  },
  {
    slug: "tadilat-onarim",
    name: "İzmir Küçük Tadilat ve Onarım",
    shortName: "Tadilat",
    metaTitle: "İzmir Tadilat ve Ev Onarım Ustası | Cleanza",
    metaDescription:
      "İzmir'de küçük tadilat ve ev onarım işleri için kapsamı açıklayın; gerekirse keşif planlayın ve uygun ekiplerden teklif alın.",
    intro:
      "Birden fazla iş kalemi içeren onarım ve yenilemelerde mevcut durumu, beklenen sonucu ve öncelikleri paylaşın; gerekli işlerde keşif ile kapsam netleştirilir.",
    commonJobs: ["Küçük ev onarımları", "Mutfak ve banyo yenileme", "Duvar ve zemin düzenleme", "Çok kalemli tadilat"],
    preparation: ["Tüm iş kalemlerini ayrı ayrı listeleyin.", "Mevcut alanın fotoğraflarını ekleyin.", "Bütçe yerine önce kapsam ve malzeme beklentisini netleştirin."],
    searchTerms: ["İzmir tadilat", "ev tadilat ustası", "küçük onarım"],
  },
  {
    slug: "ilaclama",
    name: "İzmir İlaçlama ve Haşere Kontrolü",
    shortName: "İlaçlama",
    metaTitle: "İzmir İlaçlama ve Haşere Kontrolü | Cleanza",
    metaDescription:
      "İzmir'de ev ve iş yeri ilaçlama ihtiyacı için haşere türü ve alan bilgisini paylaşın; yetkin hizmet sağlayıcılardan teklif alın.",
    intro:
      "Haşere türü, görüldüğü alanlar, yoğunluk ve daha önce yapılan uygulamalar belirtilerek uygun yöntem ve güvenlik hazırlıkları değerlendirilir.",
    commonJobs: ["Ev ilaçlama", "İş yeri ilaçlama", "Hamam böceği kontrolü", "Karınca ve diğer haşere kontrolü"],
    preparation: ["Görülen haşereyi ve sıklığını belirtin.", "Çocuk, evcil hayvan veya hassas birey bilgisini paylaşın.", "Uygulama sonrası havalandırma ve bekleme talimatlarına uyun."],
    searchTerms: ["İzmir ilaçlama", "ev ilaçlama", "haşere kontrolü"],
  },
  {
    slug: "periyodik-bakim",
    name: "İzmir Periyodik Bakım Hizmetleri",
    shortName: "Periyodik Bakım",
    metaTitle: "İzmir Periyodik Bakım Hizmetleri | Cleanza",
    metaDescription:
      "İzmir'de ev ve iş yerleri için planlı bakım ihtiyacınızı oluşturun; bakım kapsamını, sıklığını ve raporlama beklentisini belirleyin.",
    intro:
      "Tekrarlayan kontrol ve bakım ihtiyaçlarında ekipman listesi, bakım sıklığı, geçmiş arızalar ve raporlama beklentisi tek planda toplanır.",
    commonJobs: ["Düzenli tesis kontrolü", "İş yeri bakım planı", "Ekipman kontrolü", "Bakım ziyareti raporu"],
    preparation: ["Bakım yapılacak ekipmanları listeleyin.", "Önceki bakım tarihlerini paylaşın.", "İstenen periyot ve rapor formatını belirtin."],
    searchTerms: ["İzmir periyodik bakım", "iş yeri bakımı", "planlı bakım"],
  },
];

export function findServiceSeoPage(slug: string): ServiceSeoPage | undefined {
  return SERVICE_SEO_PAGES.find((service) => service.slug === slug);
}
