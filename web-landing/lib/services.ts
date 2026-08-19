/** Canonical public service categories (aligned with app registry IDs). */
export type ServiceCategory = {
  id: string;
  name: string;
  summary: string;
  slug?: string;
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "temizlik",
    name: "Temizlik",
    summary: "Ev, ofis ve inşaat sonrası temizlik talepleri.",
    slug: "ev-ofis-temizligi",
  },
  {
    id: "tesisat",
    name: "Su Tesisatı",
    summary: "Tesisat arıza, montaj ve bakım işleri.",
    slug: "su-tesisati",
  },
  {
    id: "elektrik",
    name: "Elektrik",
    summary: "Elektrik tesisatı, arıza ve montaj hizmetleri.",
    slug: "elektrik-ustasi",
  },
  {
    id: "boya",
    name: "Boya Badana",
    summary: "İç ve dış cephe boya uygulamaları.",
    slug: "boya-badana",
  },
  {
    id: "fayans",
    name: "Fayans ve Seramik",
    summary: "Seramik, fayans döşeme ve yenileme.",
    slug: "fayans-seramik",
  },
  {
    id: "montaj",
    name: "Montaj",
    summary: "Mobilya, ekipman ve aksesuar montajı.",
    slug: "montaj",
  },
  {
    id: "tadilat",
    name: "Küçük Tadilat",
    summary: "Küçük ölçekli tadilat ve onarım işleri.",
    slug: "tadilat-onarim",
  },
  {
    id: "pest_control",
    name: "İlaçlama",
    summary: "Haşere kontrolü ve ilaçlama hizmetleri.",
    slug: "ilaclama",
  },
  {
    id: "periodic_maintenance",
    name: "Periyodik Bakım",
    summary: "Planlı bakım ve periyodik kontrol hizmetleri.",
    slug: "periyodik-bakim",
  },
  {
    id: "white_goods",
    name: "Beyaz Eşya",
    summary: "Beyaz eşya kurulum, bağlantı, bakım ve arıza talepleri.",
  },
  {
    id: "boiler_ac",
    name: "Kombi ve Klima",
    summary: "Kombi ve klima bakım, arıza ve kurulum işleri.",
  },
  {
    id: "garden_outdoor",
    name: "Bahçe ve Dış Alan",
    summary: "Bahçe bakımı, budama ve dış alan düzenleme hizmetleri.",
  },
  {
    id: "lock_door_window",
    name: "Çilingir, Kapı ve Pencere",
    summary: "Kilit, kapı, pencere, cam ve güvenli erişim işleri.",
  },
  {
    id: "ironwork",
    name: "Demir Doğrama",
    summary: "Metal kapı, korkuluk, kaynak ve özel imalat işleri.",
  },
  {
    id: "water_purification",
    name: "Su Arıtma",
    summary: "Su arıtma cihazı kurulum, filtre değişimi ve bakım işleri.",
  },
];
