/** Canonical public service categories (aligned with app registry IDs). */
export type ServiceCategory = {
  id: string;
  name: string;
  summary: string;
  image: string;
  slug?: string;
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "temizlik",
    name: "Temizlik",
    summary: "Ev, ofis ve inşaat sonrası temizlik talepleri.",
    image: "/categories/temizlik.jpg",
    slug: "ev-ofis-temizligi",
  },
  {
    id: "tesisat",
    name: "Su Tesisatı",
    summary: "Tesisat arıza, montaj ve bakım işleri.",
    image: "/categories/su-tesisati.jpg",
    slug: "su-tesisati",
  },
  {
    id: "elektrik",
    name: "Elektrik",
    summary: "Elektrik tesisatı, arıza ve montaj hizmetleri.",
    image: "/categories/elektrik.jpg",
    slug: "elektrik-ustasi",
  },
  {
    id: "boya",
    name: "Boya Badana",
    summary: "İç ve dış cephe boya uygulamaları.",
    image: "/categories/boya-badana.jpg",
    slug: "boya-badana",
  },
  {
    id: "fayans",
    name: "Fayans ve Seramik",
    summary: "Seramik, fayans döşeme ve yenileme.",
    image: "/categories/fayans-seramik.jpg",
    slug: "fayans-seramik",
  },
  {
    id: "montaj",
    name: "Montaj",
    summary: "Mobilya, ekipman ve aksesuar montajı.",
    image: "/categories/montaj.jpg",
    slug: "montaj",
  },
  {
    id: "tadilat",
    name: "Küçük Tadilat",
    summary: "Küçük ölçekli tadilat ve onarım işleri.",
    image: "/categories/kucuk-tadilat.jpg",
    slug: "tadilat-onarim",
  },
  {
    id: "pest_control",
    name: "İlaçlama",
    summary: "Haşere kontrolü ve ilaçlama hizmetleri.",
    image: "/categories/ilaclama.jpg",
    slug: "ilaclama",
  },
  {
    id: "periodic_maintenance",
    name: "Periyodik Bakım",
    summary: "Planlı bakım ve periyodik kontrol hizmetleri.",
    image: "/categories/periyodik-bakim.jpg",
    slug: "periyodik-bakim",
  },
  {
    id: "white_goods",
    name: "Beyaz Eşya",
    summary: "Beyaz eşya kurulum, bağlantı, bakım ve arıza talepleri.",
    image: "/categories/beyaz-esya.jpg",
  },
  {
    id: "boiler_ac",
    name: "Kombi ve Klima",
    summary: "Kombi ve klima bakım, arıza ve kurulum işleri.",
    image: "/categories/kombi-klima.jpg",
  },
  {
    id: "garden_outdoor",
    name: "Bahçe ve Dış Alan",
    summary: "Bahçe bakımı, budama ve dış alan düzenleme hizmetleri.",
    image: "/categories/bahce-dis-alan.jpg",
  },
  {
    id: "lock_door_window",
    name: "Çilingir, Kapı ve Pencere",
    summary: "Kilit, kapı, pencere, cam ve güvenli erişim işleri.",
    image: "/categories/cilingir-kapi-pencere.jpg",
  },
  {
    id: "ironwork",
    name: "Demir Doğrama",
    summary: "Metal kapı, korkuluk, kaynak ve özel imalat işleri.",
    image: "/categories/demir-dograma.jpg",
  },
  {
    id: "water_purification",
    name: "Su Arıtma",
    summary: "Su arıtma cihazı kurulum, filtre değişimi ve bakım işleri.",
    image: "/categories/su-aritma.jpg",
  },
];
