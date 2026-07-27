/** Canonical public service categories (aligned with app registry IDs). */
export type ServiceCategory = {
  id: string;
  name: string;
  summary: string;
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "temizlik",
    name: "Temizlik",
    summary: "Ev, ofis ve inşaat sonrası temizlik talepleri.",
  },
  {
    id: "tesisat",
    name: "Su Tesisatı",
    summary: "Tesisat arıza, montaj ve bakım işleri.",
  },
  {
    id: "elektrik",
    name: "Elektrik",
    summary: "Elektrik tesisatı, arıza ve montaj hizmetleri.",
  },
  {
    id: "boya",
    name: "Boya Badana",
    summary: "İç ve dış cephe boya uygulamaları.",
  },
  {
    id: "fayans",
    name: "Fayans ve Seramik",
    summary: "Seramik, fayans döşeme ve yenileme.",
  },
  {
    id: "montaj",
    name: "Montaj",
    summary: "Mobilya, ekipman ve aksesuar montajı.",
  },
  {
    id: "tadilat",
    name: "Küçük Tadilat",
    summary: "Küçük ölçekli tadilat ve onarım işleri.",
  },
  {
    id: "pest_control",
    name: "İlaçlama",
    summary: "Haşere kontrolü ve ilaçlama hizmetleri.",
  },
  {
    id: "periodic_maintenance",
    name: "Periyodik Bakım",
    summary: "Planlı bakım ve periyodik kontrol hizmetleri.",
  },
];
