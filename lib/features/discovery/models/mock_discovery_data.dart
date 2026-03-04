import 'discovery_form_model.dart';

class MockDiscoveryData {
  static final Map<String, dynamic> plumbingFormJson = {
    "id": "plumbing_discovery",
    "title": "Su Tesisatı Keşif Formu",
    "version": 2,
    "steps": [
      // 1. ADIM: SORUN TÜRÜ (Ana Kırılım) - ZORUNLU
      {
        "id": "step_main_type",
        "title": "Sorun Türü",
        "description": "Lütfen yaşadığınız sorunu seçin",
        "questions": [
          {
            "id": "q_main_type",
            "label": "Ne tür bir hizmete ihtiyacınız var?",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "ariza", "label": "Arıza (kaçak, tıkanıklık, akıtma)"},
              {"id": "onarim", "label": "Onarım (parça değişimi / tamir)"},
              {"id": "montaj", "label": "Montaj (yeni ürün takılması)"},
              {"id": "komple", "label": "Komple Değişim / Yenileme"},
              {"id": "unsure", "label": "Emin değilim (usta yönlendirsin)"},
            ],
          },
        ],
      },

      // --- ARIZA SEÇİLDİYSE ---
      {
        "id": "step_ariza_detail",
        "title": "Arıza Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "ariza",
        },
        "questions": [
          {
            "id": "q_ariza_type",
            "label": "Arıza türü",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "kacak", "label": "Su kaçağı"},
              {"id": "tikaniklik", "label": "Gider tıkanıklığı"},
              {"id": "musluk", "label": "Musluk / batarya akıtıyor"},
              {"id": "klozet", "label": "Klozet / rezervuar arızası"},
              {"id": "kombi_su", "label": "Kombi bağlantısı su kaçırıyor"},
              {"id": "duvar", "label": "Duvardan / zeminden su geliyor"},
            ],
          },
          {
            "id": "q_ariza_loc",
            "label": "Arızanın yeri",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "mutfak", "label": "Mutfak"},
              {"id": "banyo", "label": "Banyo"},
              {"id": "tuvalet", "label": "Tuvalet"},
              {"id": "balkon", "label": "Balkon"},
              {"id": "daire", "label": "Daire içi tesisat"},
              {"id": "ortak", "label": "Ortak alan"},
            ],
          },
          {
            "id": "q_urgency",
            "label": "Aciliyet",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "urgent",
                "label": "Acil (su akıyor, kullanamıyorum)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "medium", "label": "Orta (kullanılıyor ama sorun var)"},
              {"id": "low", "label": "Acil değil"},
            ],
          },
        ],
      },

      // --- ONARIM SEÇİLDİYSE ---
      {
        "id": "step_onarim_detail",
        "title": "Onarım Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "onarim",
        },
        "questions": [
          {
            "id": "q_onarim_subject",
            "label": "Onarım konusu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "gider_boru", "label": "Gider borusu tamiri"},
              {"id": "temiz_su", "label": "Temiz su borusu tamiri"},
              {"id": "klozet_ic", "label": "Klozet iç takım değişimi"},
              {"id": "batarya", "label": "Batarya / musluk değişimi"},
              {"id": "flex", "label": "Flex hortum değişimi"},
              {"id": "vana", "label": "Vana değişimi"},
            ],
          },
          {
            "id": "q_prev_attempt",
            "label": "Daha önce işlem yapıldı mı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "no", "label": "Hayır"},
              {"id": "yes_1", "label": "Evet, 1 kez"},
              {
                "id": "yes_2plus",
                "label": "Evet, 2+ kez",
                "system_warning":
                    "Sık arızalanan tesisat için işlem garantisi verilemez, komple değişim önerilmektedir.",
                "flags": ["SUGGEST_REPLACEMENT"],
              },
            ],
          },
        ],
      },

      // --- MONTAJ SEÇİLDİYSE ---
      {
        "id": "step_montaj_detail",
        "title": "Montaj Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "montaj",
        },
        "questions": [
          {
            "id": "q_montaj_product",
            "label": "Monte edilecek ürün",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "lavabo", "label": "Lavabo"},
              {"id": "batarya", "label": "Batarya (mutfak / banyo)"},
              {"id": "klozet", "label": "Klozet"},
              {"id": "dus_seti", "label": "Duş seti"},
              {
                "id": "makine_baglanti",
                "label": "Çamaşır / bulaşık makinesi bağlantısı",
              },
              {
                "id": "sofen_baglanti",
                "label": "Şofben / termosifon bağlantısı",
              },
            ],
          },
          {
            "id": "q_product_status",
            "label": "Ürün durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ready", "label": "Ürün hazır (bende var)"},
              {"id": "pro_supply", "label": "Usta temin etsin"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },

      // --- KOMPLE DEĞİŞİM SEÇİLDİYSE ---
      {
        "id": "step_komple_detail",
        "title": "Komple Değişim Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "komple",
        },
        "questions": [
          {
            "id": "q_degisim_scope",
            "label": "Değişim kapsamı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "gider_borulari", "label": "Sadece gider boruları"},
              {"id": "temiz_su_tesisat", "label": "Sadece temiz su tesisatı"},
              {"id": "tum_daire", "label": "Tüm daire tesisatı"},
              {"id": "banyo_komple", "label": "Banyo tesisatı komple"},
            ],
          },
        ],
      },

      // --- ALAN BİLGİSİ (HERKES GÖRÜR) ---
      {
        "id": "step_area_info",
        "title": "Alan Bilgisi",
        "questions": [
          {
            "id": "q_property_type",
            "label": "Alan bilgisi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "İş yeri"},
            ],
          },
        ],
      },

      // --- MALZEME & KOŞUL BİLGİSİ (ÇOKLU SEÇİM) ---
      {
        "id": "step_material_condition",
        "title": "Malzeme & Koşul Bilgisi",
        "questions": [
          {
            "id": "q_material_condition",
            "label": "Malzeme & Koşul Bilgisi",
            "type": "multipleChoice",
            "is_required": true,
            "options": [
              {"id": "with_material", "label": "Malzemeli (usta getirsin)"},
              {"id": "without_material", "label": "Malzemesiz"},
              {"id": "break_needed", "label": "Kırım gerekebilir"},
              {"id": "no_break", "label": "Kırım istemiyorum (bilgi amaçlı)"},
            ],
          },
        ],
      },

      // --- ERİŞİM & ÇALIŞMA KOŞULLARI (ÇOKLU SEÇİM) ---
      {
        "id": "step_access_conditions",
        "title": "Erişim & Çalışma Koşulları",
        "questions": [
          {
            "id": "q_access_conditions",
            "label": "Erişim & Çalışma Koşulları",
            "type": "multipleChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içinde müsaitim"},
              {"id": "evening", "label": "Akşam saatleri"},
              {"id": "weekend", "label": "Hafta sonu"},
              {"id": "site_admin", "label": "Site / apartman yönetimi var"},
              {"id": "parking_issue", "label": "Park sorunu olabilir"},
            ],
          },
        ],
      },

      // --- GÖRSEL & EK BİLGİ ---
      // GÖRSEL & EK BİLGİ
      {
        "id": "step_photos",
        "title": "Görsel & Ek Bilgi",
        "description": "Ücretsiz keşif için görsel önemlidir.",
        "questions": [
          {
            "id": "q_photos",
            "label": "En az 2 fotoğraf yükleyin",
            "type": "photo",
            "is_required": true,
          },
          {
            "id": "q_note",
            "label": "Ek Açıklama (Opsiyonel)",
            "type": "text",
            "placeholder": "Örn: Banyo giderinden su geri geliyor...",
            "is_required": false,
          },
        ],
      },
    ],
  };

  // --- TEMİZLİK HİZMETLERİ MOCK FORM ---
  static final Map<String, dynamic> cleaningFormJson = {
    "id": "cleaning_discovery",
    "title": "Temizlik Hizmetleri Formu",
    "version": 2,
    "steps": [
      // 1. TEMİZLİK TÜRÜ
      {
        "id": "step_cleaning_type",
        "title": "Temizlik Türü",
        "questions": [
          {
            "id": "q_cleaning_type",
            "label": "Ne tür temizlik hizmeti istiyorsunuz?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "home_general", "label": "Ev temizliği (genel)"},
              {"id": "office", "label": "Ofis / İş yeri temizliği"},
              {"id": "construction", "label": "İnşaat sonrası temizlik"},
              {"id": "moving", "label": "Taşınma öncesi / sonrası"},
              {"id": "deep", "label": "Detaylı (dip köşe) temizlik"},
              {"id": "periodic", "label": "Periyodik (haftalık / aylık)"},
              {"id": "unsure", "label": "Emin değilim (yönlendirme istiyorum)"},
            ],
          },
        ],
      },
      // 2. ALAN & METRAJ
      {
        "id": "step_area_info",
        "title": "Alan & Metraj",
        "questions": [
          {
            "id": "q_place_type",
            "label": "Mekan tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "Ofis"},
              {"id": "shop", "label": "Dükkan"},
            ],
          },
          {
            "id": "q_approx_area",
            "label": "Yaklaşık alan",
            "type": "singleChoice",
            "options": [
              {"id": "under_50", "label": "50 m² altı"},
              {"id": "50_80", "label": "50–80 m²"},
              {"id": "80_120", "label": "80–120 m²"},
              {"id": "over_120", "label": "120 m² üzeri"},
            ],
          },
        ],
      },
      // 3. TEMİZLİK KAPSAMI (Multi-select grupları)
      {
        "id": "step_scope_general",
        "title": "Temizlik Kapsamı - Genel Alanlar",
        "questions": [
          {
            "id": "q_general_areas",
            "label": "Genel alanlar",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "floor_sweep", "label": "Zemin süpürme & silme"},
              {"id": "dusting", "label": "Toz alma"},
              {"id": "doors_frames", "label": "Kapılar & pervazlar"},
              {"id": "sockets", "label": "Priz & anahtarlar"},
              {"id": "windows_inside", "label": "Cam içleri"},
            ],
          },
        ],
      },
      {
        "id": "step_scope_kitchen",
        "title": "Temizlik Kapsamı - Mutfak",
        "questions": [
          {
            "id": "q_kitchen_areas",
            "label": "Mutfak",
            "type": "multiChoice",
            "options": [
              {"id": "counters", "label": "Tezgah & dolap dışı"},
              {"id": "cabinet_inside", "label": "Dolap içleri"},
              {"id": "oven", "label": "Fırın / ocak"},
              {"id": "range_hood", "label": "Davlumbaz"},
            ],
          },
        ],
      },
      {
        "id": "step_scope_bathroom",
        "title": "Temizlik Kapsamı - Banyo / WC",
        "questions": [
          {
            "id": "q_bathroom_areas",
            "label": "Banyo / WC",
            "type": "multiChoice",
            "options": [
              {"id": "toilet_sink", "label": "Klozet & lavabo"},
              {"id": "shower", "label": "Duşakabin"},
              {"id": "tiles", "label": "Fayans & derz"},
              {"id": "mirror", "label": "Ayna"},
            ],
          },
        ],
      },
      // 4. EV DURUMU
      {
        "id": "step_home_condition",
        "title": "Ev Durumu",
        "description": "Fiyatı doğrudan etkiler",
        "questions": [
          {
            "id": "q_home_status",
            "label": "Evin mevcut durumu",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "empty", "label": "Boş"},
              {"id": "furnished", "label": "Eşyalı"},
              {"id": "light_furniture", "label": "Az eşyalı"},
              {"id": "very_dirty", "label": "Çok kirli"},
              {"id": "pets", "label": "Evcil hayvan var"},
              {"id": "smoking", "label": "Sigara içiliyor"},
            ],
          },
        ],
      },
      // 5. İNŞAAT / TADİLAT (Conditional)
      {
        "id": "step_construction",
        "title": "İnşaat / Tadilat Durumu",
        "depends_on": {
          "step_id": "step_cleaning_type",
          "question_id": "q_cleaning_type",
          "value": "construction",
        },
        "questions": [
          {
            "id": "q_construction_details",
            "label": "İnşaat sonrası durumu",
            "type": "multiChoice",
            "options": [
              {"id": "post_construction", "label": "İnşaat sonrası"},
              {"id": "plaster_paint", "label": "Alçı / boya kalıntısı var"},
              {"id": "silicone_mortar", "label": "Camlarda silikon / harç"},
              {"id": "debris", "label": "Yoğun moloz kalıntısı"},
            ],
          },
        ],
      },
      // 6. MALZEME & EKİPMAN
      {
        "id": "step_materials",
        "title": "Malzeme & Ekipman",
        "questions": [
          {
            "id": "q_material_supply",
            "label": "Malzeme tedariği",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "with_material", "label": "Malzemeli (Usta getirsin)"},
              {
                "id": "without_material",
                "label": "Malzemesiz (Ben temin ederim)",
              },
              {"id": "special_chemical", "label": "Özel kimyasal istiyorum"},
              {"id": "steam", "label": "Buharlı temizlik"},
            ],
          },
        ],
      },
      // 7. PERSONEL & SÜRE
      {
        "id": "step_staff",
        "title": "Personel & Süre",
        "questions": [
          {
            "id": "q_staff_count",
            "label": "Personel sayısı tercihi",
            "type": "singleChoice",
            "options": [
              {"id": "1_person", "label": "1 personel yeterli"},
              {"id": "2_person", "label": "2 personel"},
              {"id": "3_plus", "label": "3+ personel"},
              {"id": "unknown", "label": "Kaç saat süreceğini bilmiyorum"},
            ],
          },
        ],
      },
      // 9. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_timing",
            "label": "Çalışma zamanı tercihi",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
            ],
          },
          {
            "id": "q_access_notes",
            "label": "Özel durumlar",
            "type": "multiChoice",
            "options": [
              {"id": "elevator_yes", "label": "Asansör var"},
              {"id": "elevator_no", "label": "Asansör yok"},
              {"id": "parking_issue", "label": "Park sorunu olabilir"},
              {"id": "site_rules", "label": "Site kuralları var"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- BOYA BADANA MOCK FORM ---
  static final Map<String, dynamic> paintingFormJson = {
    "id": "painting_discovery",
    "title": "Boya / Badana Formu",
    "version": 3,
    "steps": [
      // 1. İŞ TÜRÜ
      {
        "id": "step_job_type",
        "title": "İş Türü",
        "questions": [
          {
            "id": "q_job_type",
            "label": "Ne tür bir boya işi yapılacak?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "interior", "label": "İç cephe boya"},
              {"id": "exterior", "label": "Dış cephe boya"},
              {"id": "ceiling", "label": "Tavan boya"},
              {"id": "specific_rooms", "label": "Sadece belirli odalar"},
              {"id": "full_renovation", "label": "Tam tadilat kapsamında boya"},
              {"id": "unsure", "label": "Emin değilim (Usta yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. ALAN BİLGİSİ
      {
        "id": "step_area_info",
        "title": "Alan Bilgisi",
        "description": "Fiyatlandırma için kritik bilgiler",
        "questions": [
          {
            "id": "q_property_type",
            "label": "Konut tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "Ofis"},
              {"id": "shop", "label": "Dükkan"},
            ],
          },
          {
            "id": "q_net_area",
            "label": "Yaklaşık net alan",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "under_50", "label": "50 m² altı"},
              {"id": "50_80", "label": "50–80 m²"},
              {"id": "80_120", "label": "80–120 m²"},
              {"id": "over_120", "label": "120 m² üzeri"},
            ],
          },
        ],
      },
      // 3. BOYANACAK ALANLAR (Multi-select)
      {
        "id": "step_paint_areas",
        "title": "Boyanacak Alanlar",
        "questions": [
          {
            "id": "q_rooms",
            "label": "Hangi alanlar boyanacak?",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "living_room", "label": "Salon"},
              {"id": "bedroom", "label": "Yatak odası"},
              {"id": "kids_room", "label": "Çocuk odası"},
              {"id": "kitchen", "label": "Mutfak"},
              {"id": "bathroom", "label": "Banyo"},
              {"id": "corridor", "label": "Koridor"},
              {"id": "ceilings", "label": "Tavanlar"},
              {"id": "doors", "label": "Kapılar"},
              {"id": "windows", "label": "Pencereler / Pervazlar"},
            ],
          },
        ],
      },
      // 4. MEVCUT DUVAR DURUMU (Multi-select)
      {
        "id": "step_wall_condition",
        "title": "Mevcut Duvar Durumu",
        "questions": [
          {
            "id": "q_wall_status",
            "label": "Duvarların mevcut durumu",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "smooth", "label": "Duvarlar düzgün"},
              {"id": "cracks", "label": "Çatlaklar var"},
              {"id": "peeling", "label": "Kabarmalar var"},
              {"id": "moisture", "label": "Nem / Rutubet izi var"},
              {"id": "dark_color", "label": "Önceden koyu renk vardı"},
              {"id": "wallpaper", "label": "Duvar kağıdı sökülecek"},
            ],
          },
        ],
      },
      // 5. BOYA TERCİHİ
      {
        "id": "step_paint_preference",
        "title": "Boya Tercihi",
        "questions": [
          {
            "id": "q_paint_type",
            "label": "Boya türü",
            "type": "singleChoice",
            "options": [
              {"id": "plastic", "label": "Plastik"},
              {"id": "silicone", "label": "Silikonlu"},
              {"id": "satin", "label": "Saten"},
              {"id": "acrylic", "label": "Akrilik"},
              {"id": "antibacterial", "label": "Antibakteriyel"},
              {"id": "recommendation", "label": "Marka önerisi istiyorum"},
            ],
          },
          {
            "id": "q_color_situation",
            "label": "Renk durumu",
            "type": "singleChoice",
            "options": [
              {"id": "same", "label": "Aynı renk"},
              {"id": "light_to_light", "label": "Açık renkten açık renge"},
              {"id": "dark_to_light", "label": "Koyu renkten açık renge"},
              {"id": "different_rooms", "label": "Farklı odalara farklı renk"},
            ],
          },
        ],
      },
      // 6. MALZEME DURUMU
      {
        "id": "step_material",
        "title": "Malzeme Durumu",
        "questions": [
          {
            "id": "q_material_supply",
            "label": "Malzeme tedariği",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "with_material", "label": "Malzemeli (Usta getirsin)"},
              {"id": "without_material", "label": "Malzemesiz"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 7. HAZIRLIK & KORUMA
      {
        "id": "step_preparation",
        "title": "Hazırlık & Koruma",
        "description": "Fiyatı etkiler",
        "questions": [
          {
            "id": "q_furniture_status",
            "label": "Ev durumu ve koruma",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "furnished", "label": "Eşyalı ev"},
              {"id": "empty", "label": "Boş ev"},
              {"id": "cover_furniture", "label": "Eşyalar kaplanacak"},
              {"id": "floor_protection", "label": "Zemin koruma istiyorum"},
              {"id": "tape_doors", "label": "Kapı/pencere bantlama"},
            ],
          },
        ],
      },
      // 8. DAHA ÖNCE BOYA YAPILDI MI?
      {
        "id": "step_paint_history",
        "title": "Geçmiş Boya",
        "questions": [
          {
            "id": "q_last_paint",
            "label": "En son ne zaman boya yapıldı?",
            "type": "singleChoice",
            "options": [
              {"id": "1_year", "label": "1 yıl içinde"},
              {"id": "1_3_years", "label": "1–3 yıl"},
              {"id": "3_plus", "label": "3+ yıl"},
              {"id": "unknown", "label": "Bilmiyorum"},
            ],
          },
        ],
      },
      // 10. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_timing",
            "label": "Çalışma zamanı tercihi",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
            ],
          },
          {
            "id": "q_access_notes",
            "label": "Özel durumlar",
            "type": "multiChoice",
            "options": [
              {"id": "site_rules", "label": "Site / Apartman kuralları var"},
              {"id": "elevator_yes", "label": "Asansör var"},
              {"id": "elevator_no", "label": "Asansör yok"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- ELEKTRİK MOCK FORM ---
  static final Map<String, dynamic> electricFormJson = {
    "id": "electric_discovery",
    "title": "Elektrik Hizmeti Formu",
    "version": 2,
    "steps": [
      // 1. ADIM: SORUN TÜRÜ (Ana Kırılım) - ZORUNLU
      {
        "id": "step_main_type",
        "title": "Sorun Türü",
        "description": "Lütfen yaşadığınız sorunu seçin",
        "questions": [
          {
            "id": "q_main_type",
            "label": "Ne tür bir hizmete ihtiyacınız var?",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "ariza", "label": "Arıza"},
              {"id": "onarim", "label": "Onarım"},
              {"id": "montaj", "label": "Montaj"},
              {"id": "pano", "label": "Pano Yenileme / Güç Artışı"},
              {"id": "komple", "label": "Komple Tesisat Yenileme"},
              {"id": "unsure", "label": "Emin değilim (usta yönlendirsin)"},
            ],
          },
        ],
      },

      // --- ARIZA SEÇİLDİYSE ---
      {
        "id": "step_ariza_detail",
        "title": "Arıza Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "ariza",
        },
        "questions": [
          {
            "id": "q_ariza_type",
            "label": "Arıza tipi",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "sigorta_atiyor", "label": "Sigorta sürekli atıyor"},
              {"id": "priz_calismiyor", "label": "Priz çalışmıyor"},
              {"id": "aydinlatma", "label": "Aydınlatma yanmıyor / titriyor"},
              {"id": "kacak_akim", "label": "Kaçak akım rölesi atıyor"},
              {"id": "kablo_isiniyor", "label": "Kablo ısınıyor / koku var"},
              {
                "id": "elektrik_gitti_daire",
                "label": "Elektrik tamamen gitti (daire içi)",
              },
              {
                "id": "elektrik_gitti_bina",
                "label": "Elektrik tamamen gitti (bina kaynaklı)",
              },
            ],
          },
          {
            "id": "q_ariza_loc",
            "label": "Arızanın yeri",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "salon", "label": "Salon"},
              {"id": "mutfak", "label": "Mutfak"},
              {"id": "banyo", "label": "Banyo"},
              {"id": "oda", "label": "Oda"},
              {"id": "balkon", "label": "Balkon"},
              {"id": "tum_daire", "label": "Tüm daire"},
            ],
          },
          {
            "id": "q_urgency",
            "label": "Aciliyet",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "very_urgent",
                "label": "Çok acil (koku, duman, risk var)",
                "flags": ["URGENT_TEAM"],
              },
              {
                "id": "urgent",
                "label": "Acil (elektrik yok / kullanılamıyor)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "low", "label": "Acil değil"},
            ],
          },
        ],
      },

      // --- ONARIM SEÇİLDİYSE ---
      {
        "id": "step_onarim_detail",
        "title": "Onarım Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "onarim",
        },
        "questions": [
          {
            "id": "q_onarim_subject",
            "label": "Onarım konusu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "priz_degisim", "label": "Priz değişimi"},
              {"id": "anahtar_degisim", "label": "Anahtar değişimi"},
              {"id": "kablo_onarim", "label": "Kablo onarımı"},
              {"id": "sigorta_degisim", "label": "Sigorta değişimi"},
              {
                "id": "kacak_akim_degisim",
                "label": "Kaçak akım rölesi değişimi",
              },
              {
                "id": "avize_baglanti",
                "label": "Avize / armatür bağlantı onarımı",
              },
            ],
          },
          {
            "id": "q_prev_attempt",
            "label": "Daha önce işlem yapıldı mı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "no", "label": "Hayır"},
              {"id": "yes_1", "label": "Evet, 1 kez"},
              {"id": "yes_2plus", "label": "Evet, 2+ kez"},
            ],
          },
        ],
      },

      // --- MONTAJ SEÇİLDİYSE ---
      {
        "id": "step_montaj_detail",
        "title": "Montaj Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "montaj",
        },
        "questions": [
          {
            "id": "q_montaj_product",
            "label": "Monte edilecek ürün",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "avize", "label": "Avize / plafonyer"},
              {"id": "led_spot", "label": "LED spot"},
              {"id": "priz", "label": "Priz"},
              {"id": "anahtar", "label": "Anahtar"},
              {"id": "sigorta", "label": "Sigorta"},
              {"id": "kacak_akim", "label": "Kaçak akım rölesi"},
              {"id": "ocak_hatti", "label": "Elektrikli ocak / fırın hattı"},
              {"id": "klima_hatti", "label": "Klima hattı"},
            ],
          },
          {
            "id": "q_product_status",
            "label": "Ürün durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ready", "label": "Ürün hazır"},
              {"id": "pro_supply", "label": "Usta temin etsin"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },

      // --- PANO YENİLEME / GÜÇ ARTIŞI SEÇİLDİYSE ---
      {
        "id": "step_pano_detail",
        "title": "Pano Yenileme / Güç Artışı Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "pano",
        },
        "questions": [
          {
            "id": "q_pano_status",
            "label": "Pano durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "eski_tip", "label": "Eski tip (seramik sigorta)"},
              {"id": "yeni_yetersiz", "label": "Yeni tip ama yetersiz"},
              {"id": "kacak_akim_yok", "label": "Kaçak akım yok"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
          {
            "id": "q_talep",
            "label": "Talep",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "sigorta_kutusu", "label": "Sigorta kutusu yenilenecek"},
              {"id": "kacak_akim_ekle", "label": "Kaçak akım eklenecek"},
              {
                "id": "hatlar_ayrilacak",
                "label": "Hatlar ayrılacak (mutfak, klima vs.)",
              },
              {"id": "guc_artirimi", "label": "Güç artırımı (yük artışı)"},
            ],
          },
          {
            "id": "q_usage_type",
            "label": "Kullanım tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "konut", "label": "Konut"},
              {"id": "ofis", "label": "Ofis"},
              {"id": "dukkan", "label": "Dükkan"},
              {"id": "atolye", "label": "Atölye"},
            ],
          },
        ],
      },

      // --- KOMPLE TESİSAT YENİLEME SEÇİLDİYSE ---
      {
        "id": "step_komple_detail",
        "title": "Komple Tesisat Yenileme Detayları",
        "depends_on": {
          "step_id": "step_main_type",
          "question_id": "q_main_type",
          "value": "komple",
        },
        "questions": [
          {
            "id": "q_yenileme_alan",
            "label": "Yenileme alanı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "sadece_mutfak", "label": "Sadece mutfak"},
              {"id": "sadece_banyo", "label": "Sadece banyo"},
              {"id": "tum_daire", "label": "Tüm daire"},
              {"id": "is_yeri", "label": "İş yeri"},
            ],
          },
        ],
      },

      // --- ALAN BİLGİSİ (HERKES GÖRÜR) ---
      {
        "id": "step_area_info",
        "title": "Alan Bilgisi",
        "questions": [
          {
            "id": "q_property_type",
            "label": "Alan bilgisi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "İş yeri"},
            ],
          },
        ],
      },

      // --- MALZEME & ÇALIŞMA KOŞULLARI (ÇOKLU SEÇİM) ---
      {
        "id": "step_material_condition",
        "title": "Malzeme & Çalışma Koşulları",
        "questions": [
          {
            "id": "q_material_condition",
            "label": "Malzeme & Çalışma Koşulları",
            "type": "multipleChoice",
            "is_required": true,
            "options": [
              {"id": "with_material", "label": "Malzemeli"},
              {"id": "without_material", "label": "Malzemesiz"},
              {"id": "break_needed", "label": "Kırım gerekir"},
              {"id": "no_break", "label": "Kırım istemiyorum"},
              {"id": "ceiling_drywall", "label": "Tavan alçıpan"},
            ],
          },
        ],
      },

      // --- ERİŞİM & ZAMANLAMA (ÇOKLU SEÇİM) ---
      {
        "id": "step_access_timing",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_access_timing",
            "label": "Erişim & Zamanlama",
            "type": "multipleChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
              {"id": "site_admin", "label": "Site / apartman yönetimi var"},
              {"id": "parking_issue", "label": "Park sorunu olabilir"},
            ],
          },
        ],
      },

      // --- GÖRSEL & EK BİLGİ ---
      {
        "id": "step_photos",
        "title": "Görsel & Ek Bilgi",
        "description": "Ücretsiz keşif için görsel önemlidir.",
        "questions": [
          {
            "id": "q_photos",
            "label": "İşlem yapılacak yerin fotoğrafı",
            "type": "photo",
            "is_required": true,
          },
          {
            "id": "q_note",
            "label": "Ek Açıklama (Opsiyonel)",
            "type": "text",
            "placeholder": "Örn: Sigorta sürekli atıyor, koku var...",
            "is_required": false,
          },
        ],
      },
    ],
  };

  // --- TADİLAT MOCK FORM ---
  static final Map<String, dynamic> renovationFormJson = {
    "id": "renovation_discovery",
    "title": "Tadilat Formu",
    "version": 2,
    "steps": [
      // 1. TADİLAT TÜRÜ
      {
        "id": "step_renovation_type",
        "title": "Tadilat Türü",
        "questions": [
          {
            "id": "q_renovation_type",
            "label": "Ne tür tadilat yapılacak?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "partial", "label": "Kısmi tadilat"},
              {"id": "full", "label": "Tam tadilat"},
              {"id": "bathroom", "label": "Banyo tadilatı"},
              {"id": "kitchen", "label": "Mutfak tadilatı"},
              {"id": "office", "label": "Ofis / iş yeri tadilatı"},
              {"id": "unsure", "label": "Emin değilim (Uzman yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. MEKÂN & ALAN BİLGİSİ
      {
        "id": "step_area_info",
        "title": "Mekân & Alan Bilgisi",
        "questions": [
          {
            "id": "q_property_type",
            "label": "Mekan tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "Ofis"},
              {"id": "shop", "label": "Dükkan"},
            ],
          },
          {
            "id": "q_approx_area",
            "label": "Yaklaşık alan",
            "type": "singleChoice",
            "options": [
              {"id": "under_50", "label": "50 m² altı"},
              {"id": "50_80", "label": "50–80 m²"},
              {"id": "80_120", "label": "80–120 m²"},
              {"id": "over_120", "label": "120 m² üzeri"},
              {
                "id": "unknown",
                "label": "Bilmiyorum (keşif gerekli)",
                "flags": ["PAID_SURVEY"],
              },
            ],
          },
        ],
      },
      // 3. TADİLAT KAPSAMI - KIRIM & HAZIRLIK
      {
        "id": "step_scope_demolition",
        "title": "Kapsam - Kırım & Hazırlık",
        "questions": [
          {
            "id": "q_demolition_scope",
            "label": "Kırım & hazırlık işleri",
            "type": "multiChoice",
            "options": [
              {"id": "tile_demolition", "label": "Fayans kırımı"},
              {"id": "wall_demolition", "label": "Duvar kırımı"},
              {"id": "screed_removal", "label": "Şap sökümü"},
              {"id": "debris_removal", "label": "Moloz taşıma"},
            ],
          },
        ],
      },
      // 3. TADİLAT KAPSAMI - YAPI & YÜZEY
      {
        "id": "step_scope_surface",
        "title": "Kapsam - Yapı & Yüzey",
        "questions": [
          {
            "id": "q_surface_scope",
            "label": "Yapı & yüzey işleri",
            "type": "multiChoice",
            "options": [
              {"id": "plaster", "label": "Alçı / sıva"},
              {"id": "paint", "label": "Boya / badana"},
              {"id": "tiles", "label": "Fayans / seramik"},
              {"id": "flooring", "label": "Parke / laminat"},
            ],
          },
        ],
      },
      // 3. TADİLAT KAPSAMI - TESİSAT
      {
        "id": "step_scope_plumbing",
        "title": "Kapsam - Tesisat",
        "questions": [
          {
            "id": "q_plumbing_scope",
            "label": "Tesisat işleri",
            "type": "multiChoice",
            "options": [
              {"id": "water", "label": "Su tesisatı"},
              {"id": "drain", "label": "Gider / kanal"},
              {"id": "electrical", "label": "Elektrik tesisatı"},
              {"id": "heating", "label": "Kombi / ısıtma"},
            ],
          },
        ],
      },
      // 3. TADİLAT KAPSAMI - DONANIM & MONTAJ
      {
        "id": "step_scope_fixtures",
        "title": "Kapsam - Donanım & Montaj",
        "questions": [
          {
            "id": "q_fixtures_scope",
            "label": "Donanım & montaj işleri",
            "type": "multiChoice",
            "options": [
              {"id": "door_window", "label": "Kapı / pencere"},
              {"id": "kitchen_cabinet", "label": "Mutfak dolabı"},
              {"id": "bathroom_cabinet", "label": "Banyo dolabı"},
              {"id": "lighting", "label": "Aydınlatma"},
              {"id": "sockets", "label": "Priz / anahtar"},
            ],
          },
        ],
      },
      // 4. MALZEME DURUMU
      {
        "id": "step_materials",
        "title": "Malzeme Durumu",
        "questions": [
          {
            "id": "q_material_supply",
            "label": "Malzeme tedariği",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "all_pro", "label": "Tüm malzemeler usta tarafından"},
              {"id": "all_user", "label": "Malzemeleri ben alacağım"},
              {"id": "mixed", "label": "Karışık (bir kısmı bende)"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 5. KIRIM & YAPISAL RİSKLER
      {
        "id": "step_structural_risks",
        "title": "Kırım & Yapısal Riskler",
        "questions": [
          {
            "id": "q_structural_notes",
            "label": "Yapısal durumlar",
            "type": "multiChoice",
            "options": [
              {"id": "demolition_needed", "label": "Kırım gerekecek"},
              {
                "id": "no_structural_wall",
                "label": "Taşıyıcı duvara müdahale yok",
              },
              {"id": "waterproofing", "label": "Su yalıtımı gerekli"},
              {"id": "soundproofing", "label": "Ses yalıtımı istiyorum"},
              {"id": "permit_needed", "label": "Yönetim izni gerekebilir"},
            ],
          },
        ],
      },
      // 6. ZAMANLAMA & TESLİM
      {
        "id": "step_timing",
        "title": "Zamanlama & Teslimat",
        "questions": [
          {
            "id": "q_start_timing",
            "label": "Başlangıç zamanı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "asap", "label": "Hemen başlasın"},
              {"id": "1_2_weeks", "label": "1–2 hafta içinde"},
              {"id": "flexible", "label": "Tarih esnek"},
            ],
          },
          {
            "id": "q_work_restrictions",
            "label": "Çalışma kısıtlamaları",
            "type": "multiChoice",
            "options": [
              {"id": "hour_limit", "label": "Günlük çalışma saat kısıtı var"},
              {"id": "noise_limit", "label": "Gürültü saatleri sınırlı"},
            ],
          },
        ],
      },
      // 9. ERİŞİM & LOJİSTİK
      {
        "id": "step_access",
        "title": "Erişim & Lojistik",
        "questions": [
          {
            "id": "q_access_logistics",
            "label": "Erişim ve lojistik durumu",
            "type": "multiChoice",
            "options": [
              {"id": "elevator_yes", "label": "Asansör var"},
              {"id": "elevator_no", "label": "Asansör yok"},
              {"id": "transport_hard", "label": "Malzeme taşıma zor"},
              {"id": "site_rules", "label": "Site / Apartman kuralları var"},
              {"id": "parking_issue", "label": "Park sorunu olabilir"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- NAKLİYE MOCK FORM ---
  static final Map<String, dynamic> movingFormJson = {
    "id": "moving_discovery",
    "title": "Nakliye Formu",
    "version": 3,
    "steps": [
      // 1. NAKLİYE TÜRÜ
      {
        "id": "step_moving_type",
        "title": "Nakliye Türü",
        "questions": [
          {
            "id": "q_moving_type",
            "label": "Ne tür nakliye hizmeti istiyorsunuz?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "home_to_home", "label": "Evden eve nakliye"},
              {"id": "office", "label": "Ofis / iş yeri taşımacılığı"},
              {"id": "partial", "label": "Parça eşya taşıma"},
              {"id": "intra_city", "label": "Şehir içi"},
              {"id": "inter_city", "label": "Şehirler arası"},
              {"id": "unsure", "label": "Emin değilim (yönlendirme istiyorum)"},
            ],
          },
        ],
      },
      // 2. TAŞINACAK ALAN / HACİM
      {
        "id": "step_volume",
        "title": "Taşınacak Alan / Hacim",
        "questions": [
          {
            "id": "q_property_type",
            "label": "Konut / mekân tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "1_1", "label": "1+1"},
              {"id": "2_1", "label": "2+1"},
              {"id": "3_1", "label": "3+1"},
              {"id": "duplex", "label": "Dubleks"},
              {"id": "office", "label": "Ofis"},
              {"id": "warehouse", "label": "Depo / dükkan"},
            ],
          },
          {
            "id": "q_furniture_amount",
            "label": "Yaklaşık eşya durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "light", "label": "Az eşya"},
              {"id": "medium", "label": "Orta"},
              {"id": "heavy", "label": "Çok eşya"},
              {
                "id": "unknown",
                "label": "Bilmiyorum (keşif / video gerekli)",
                "system_warning":
                    "Hacim bilinmiyorsa keşif veya video gerekli olabilir.",
              },
            ],
          },
        ],
      },
      // 3. YÜKLEME & TESLİM ADRESLERİ
      {
        "id": "step_addresses",
        "title": "Yükleme & Teslimat Adresleri",
        "questions": [
          {
            "id": "q_pickup_type",
            "label": "Yükleme adresi tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "apartment", "label": "Daire"},
              {"id": "detached", "label": "Müstakil"},
              {"id": "office", "label": "Ofis"},
              {"id": "warehouse", "label": "Depo"},
            ],
          },
          {
            "id": "q_delivery_type",
            "label": "Teslimat adresi tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "apartment", "label": "Daire"},
              {"id": "detached", "label": "Müstakil"},
              {"id": "office", "label": "Ofis"},
              {"id": "warehouse", "label": "Depo"},
            ],
          },
          {
            "id": "q_distance",
            "label": "Mesafe",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "same_district", "label": "Aynı ilçe"},
              {"id": "same_city", "label": "Aynı şehir"},
              {"id": "inter_city", "label": "Şehirler arası (il seçimi)"},
            ],
          },
        ],
      },
      // 4. KAT & ERİŞİM
      {
        "id": "step_floor_access",
        "title": "Kat & Erişim",
        "description": "Fiyatı doğrudan etkiler",
        "questions": [
          {
            "id": "q_pickup_floor",
            "label": "Yükleme katı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ground", "label": "Zemin"},
              {"id": "1_3", "label": "1–3"},
              {"id": "4_7", "label": "4–7"},
              {"id": "8_plus", "label": "8+"},
            ],
          },
          {
            "id": "q_delivery_floor",
            "label": "Teslimat katı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ground", "label": "Zemin"},
              {"id": "1_3", "label": "1–3"},
              {"id": "4_7", "label": "4–7"},
              {"id": "8_plus", "label": "8+"},
            ],
          },
          {
            "id": "q_elevator_access",
            "label": "Asansör ve erişim durumu",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "elevator_yes", "label": "Asansör var"},
              {
                "id": "elevator_no",
                "label": "Asansör yok",
                "system_warning":
                    "Asansör yoksa yüksek katlarda ekip ve süre artabilir.",
              },
              {
                "id": "moving_elevator",
                "label": "Nakliye asansörü kurulabilir",
              },
              {"id": "parking_issue", "label": "Park sorunu var"},
            ],
          },
        ],
      },
      // 5. PAKETLEME & KORUMA
      {
        "id": "step_packing",
        "title": "Paketleme & Koruma",
        "questions": [
          {
            "id": "q_packing_service",
            "label": "Paketleme ve koruma hizmetleri",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "packing_included", "label": "Paketleme dahil"},
              {"id": "packing_excluded", "label": "Paketleme hariç"},
              {"id": "appliance_packing", "label": "Beyaz eşya paketleme"},
              {
                "id": "furniture_assembly",
                "label": "Mobilya söküm / montaj",
                "flags": ["EXTRA_TEAM"],
              },
              {"id": "fragile", "label": "Kırılacak eşya var"},
            ],
          },
        ],
      },
      // 6. ARAÇ & EKİP
      {
        "id": "step_vehicle_team",
        "title": "Araç & Ekip",
        "questions": [
          {
            "id": "q_vehicle_size",
            "label": "Araç tercihi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "small",
                "label": "Küçük araç (panelvan)",
                "system_warning": "Araç & ekip sistem tarafından önerilebilir.",
              },
              {
                "id": "medium",
                "label": "Orta kamyonet",
                "system_warning": "Araç & ekip sistem tarafından önerilebilir.",
              },
              {
                "id": "large",
                "label": "Büyük kamyon",
                "system_warning": "Araç & ekip sistem tarafından önerilebilir.",
              },
            ],
          },
          {
            "id": "q_team_size",
            "label": "Ekip sayısı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "2_person",
                "label": "2 personel",
                "system_warning": "Ekip sayısı sistem tarafından önerilebilir.",
              },
              {
                "id": "3_4_person",
                "label": "3–4 personel",
                "system_warning": "Ekip sayısı sistem tarafından önerilebilir.",
              },
              {
                "id": "5_plus",
                "label": "5+ personel",
                "system_warning": "Ekip sayısı sistem tarafından önerilebilir.",
              },
            ],
          },
        ],
      },
      // 7. ZAMANLAMA
      {
        "id": "step_timing",
        "title": "Zamanlama",
        "questions": [
          {
            "id": "q_timing",
            "label": "Taşıma zamanı",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içinde"},
              {"id": "evening", "label": "Akşam"},
              {
                "id": "weekend",
                "label": "Hafta sonu",
                "system_warning": "Hafta sonu taşımada fiyat çarpanı olabilir.",
              },
              {"id": "specific_time", "label": "Belirli saat aralığı"},
              {
                "id": "urgent",
                "label": "Acil (aynı gün)",
                "flags": ["URGENT"],
                "system_warning": "Acil taşımada fiyat çarpanı olabilir.",
              },
            ],
          },
        ],
      },
      // 8. EK KOŞULLAR
      {
        "id": "step_additional",
        "title": "Ek Koşullar",
        "questions": [
          {
            "id": "q_additional_conditions",
            "label": "Ek koşullar ve talepler",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "site_rules", "label": "Site / apartman kuralları var"},
              {"id": "time_limit", "label": "Taşıma saatleri sınırlı"},
              {"id": "insurance", "label": "Sigorta istiyorum"},
              {
                "id": "permit_needed",
                "label": "Kat irtifakı / yönetim izni gerekebilir",
              },
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- İLAÇLAMA MOCK FORM ---
  static final Map<String, dynamic> pestControlFormJson = {
    "id": "pest_discovery",
    "title": "İlaçlama Formu",
    "version": 1,
    "steps": [
      {
        "id": "step_pest_details",
        "title": "Sorun Detayları",
        "questions": [
          {
            "id": "q_pest_type",
            "label": "Hangi haşere için ilaçlama?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "insect", "label": "Böcek / Hamam Böceği"},
              {"id": "rodent", "label": "Fare / Kemirgen"},
              {"id": "bedbug", "label": "Tahta Kurusu"},
              {"id": "general", "label": "Genel Koruma"},
            ],
          },
          {
            "id": "q_urgency_pest",
            "label": "Durumun aciliyeti",
            "type": "singleChoice",
            "options": [
              {"id": "low", "label": "Tedbir amaçlı"},
              {"id": "high", "label": "Acil! Evde görüldü"},
            ],
          },
        ],
      },
      {
        "id": "step_pest_area",
        "title": "Alan Bilgisi",
        "questions": [
          {
            "id": "q_place_type",
            "label": "Mekan türü nedir?",
            "type": "singleChoice",
            "options": [
              {"id": "home", "label": "Ev / Daire"},
              {"id": "office", "label": "Ofis / İşyeri"},
              {"id": "garden", "label": "Bahçe / Açık Alan"},
              {"id": "apartment", "label": "Tüm Apartman"},
            ],
          },
          {
            "id": "q_area_sqm",
            "label": "Yaklaşık metrekare?",
            "type": "text",
            "placeholder": "Örn: 120",
            "is_required": true,
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- GİDER / KANAL AÇMA MOCK FORM ---
  static final Map<String, dynamic> drainOpeningFormJson = {
    "id": "drain_discovery",
    "title": "Gider / Kanal Açma Formu",
    "version": 1,
    "steps": [
      // 1. ADIM: SORUN TÜRÜ
      {
        "id": "step_drain_issue",
        "title": "Sorun Türü",
        "questions": [
          {
            "id": "q_issue_type",
            "label": "Yaşadığınız sorun nedir?",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "blockage", "label": "Tıkanıklık"},
              {"id": "smell", "label": "Koku / Geri Tepme"},
              {"id": "slow_drain", "label": "Su yavaş gidiyor"},
              {"id": "sewer_issue", "label": "Kanal hattı sorunu"},
              {"id": "manhole", "label": "Rögar / Bina gideri"},
              {"id": "unsure", "label": "Emin değilim (Usta yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. ADIM: TIKANIKLIK SEÇİLDİYSE
      {
        "id": "step_blockage_detail",
        "title": "Tıkanıklık Detayları",
        "depends_on": {
          "step_id": "step_drain_issue",
          "question_id": "q_issue_type",
          "value": "blockage",
        },
        "questions": [
          {
            "id": "q_blockage_loc",
            "label": "Tıkanıklık nerede?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "sink", "label": "Lavabo"},
              {"id": "shower", "label": "Duş / Banyo Gideri"},
              {"id": "toilet", "label": "Klozet"},
              {"id": "kitchen", "label": "Mutfak Gideri"},
              {"id": "balcony", "label": "Balkon Gideri"},
              {"id": "main", "label": "Ana Bina Gideri"},
            ],
          },
          {
            "id": "q_symptom",
            "label": "Belirti nedir?",
            "type": "singleChoice",
            "options": [
              {"id": "no_drain", "label": "Su hiç gitmiyor"},
              {"id": "slow", "label": "Su yavaş gidiyor"},
              {"id": "reflux", "label": "Geri tepme var"},
              {"id": "overflow", "label": "Taşma oluyor"},
            ],
          },
          {
            "id": "q_urgency_drain",
            "label": "Aciliyet durumu",
            "type": "singleChoice",
            "options": [
              {
                "id": "critical",
                "label": "Çok Acil (Taşma var)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "high", "label": "Acil"},
              {"id": "normal", "label": "Acil değil"},
            ],
          },
        ],
      },
      // 3. ADIM: KOKU / GERİ TEPME SEÇİLDİYSE
      {
        "id": "step_smell_detail",
        "title": "Koku ve Geri Tepme",
        "depends_on": {
          "step_id": "step_drain_issue",
          "question_id": "q_issue_type",
          "value": "smell",
        },
        "questions": [
          {
            "id": "q_smell_status",
            "label": "Koku durumu",
            "type": "singleChoice",
            "options": [
              {"id": "constant", "label": "Sürekli koku"},
              {"id": "intermittent", "label": "Aralıklı koku"},
              {"id": "rain", "label": "Yağmurdan sonra koku"},
            ],
          },
          {
            "id": "q_reflux_status",
            "label": "Geri tepme var mı?",
            "type": "singleChoice",
            "options": [
              {"id": "yes", "label": "Var"},
              {"id": "no", "label": "Yok"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 4. ADIM: KANAL / BİNA HATTI SEÇİLDİYSE
      {
        "id": "step_sewer_detail",
        "title": "Kanal / Hat Detayları",
        "depends_on": {
          "step_id": "step_drain_issue",
          "question_id": "q_issue_type",
          "value": "sewer_issue",
        },
        "questions": [
          {
            "id": "q_problem_area",
            "label": "Sorun alanı",
            "type": "singleChoice",
            "options": [
              {"id": "indoor", "label": "Daire içi"},
              {"id": "outdoor", "label": "Daire çıkışı"},
              {
                "id": "building_main",
                "label": "Bina ana hattı",
                "flags": ["COMMON_AREA"],
              },
              {"id": "manhole", "label": "Rögar / Fosseptik"},
            ],
          },
          {
            "id": "q_building_type",
            "label": "Yapı tipi",
            "type": "singleChoice",
            "options": [
              {"id": "apartment", "label": "Apartman"},
              {"id": "detached", "label": "Müstakil"},
              {"id": "site", "label": "Site"},
              {"id": "commercial", "label": "İş yeri"},
            ],
          },
        ],
      },
      // 5. ADIM: GEÇMİŞ İŞLEMLER (HERKES GÖRÜR)
      {
        "id": "step_history",
        "title": "Geçmiş İşlemler",
        "questions": [
          {
            "id": "q_prev_attempts",
            "label": "Daha önce işlem yapıldı mı?",
            "type": "singleChoice",
            "options": [
              {"id": "no", "label": "Hayır"},
              {"id": "once", "label": "Evet, 1 kez"},
              {"id": "more", "label": "Evet, 2+ kez"},
            ],
          },
        ],
      },
      // 7. YÖNTEM TERCİHİ
      {
        "id": "step_method_pref",
        "title": "Yöntem Tercihi",
        "description": "Bilgi amaçlıdır, son karar ustadadır.",
        "questions": [
          {
            "id": "q_method",
            "label": "Tercih ettiğiniz yöntem",
            "type": "singleChoice",
            "options": [
              {"id": "machine", "label": "Makine ile açma"},
              {"id": "spiral", "label": "Spiral ile açma"},
              {"id": "no_chemical", "label": "Kimyasal istemiyorum"},
              {"id": "camera", "label": "Kamera ile görüntüleme gerekebilir"},
            ],
          },
        ],
      },
      // 8. KIRMA / MÜDAHALE
      {
        "id": "step_intervention",
        "title": "Müdahale Durumu",
        "questions": [
          {
            "id": "q_break_pref",
            "label": "Kırma işlemi gerekirse?",
            "type": "singleChoice",
            "options": [
              {"id": "ok", "label": "Kırma gerekebilir"},
              {"id": "no", "label": "Kırma istemiyorum"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 9. ERİŞİM & ÇALIŞMA
      {
        "id": "step_access",
        "title": "Erişim & Koşullar",
        "questions": [
          {
            "id": "q_timing_pref",
            "label": "Ne zaman müdahale edilebilir?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "day", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
            ],
          },
          {
            "id": "q_access_issues",
            "label": "Özel durum var mı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "site_admin", "label": "Site / Apartman yönetimi var"},
              {"id": "parking_issue", "label": "Park / Araç girişi sorunu var"},
              {"id": "none", "label": "Yok"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- KOMBİ & KLİMA MOCK FORM ---
  static final Map<String, dynamic> combiHeatingFormJson = {
    "id": "combi_heating_discovery",
    "title": "Kombi & Klima Formu",
    "version": 2,
    "steps": [
      // 1. MODÜL SEÇİMİ
      {
        "id": "step_main_module",
        "title": "Hizmet Modülü",
        "description": "Lütfen hizmet türünü seçin",
        "questions": [
          {
            "id": "q_main_module",
            "label": "Hangi hizmete ihtiyacınız var?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "combi", "label": "Kombi"},
              {"id": "climate", "label": "Klima"},
              {"id": "both", "label": "Kombi + Klima"},
              {"id": "unsure", "label": "Emin değilim (yönlendirme istiyorum)"},
            ],
          },
        ],
      },

      // --- KOMBİ MODÜLÜ ---
      {
        "id": "step_combi_job_type",
        "title": "Kombi İş Türü",
        "depends_on": {
          "step_id": "step_main_module",
          "question_id": "q_main_module",
          "value": "combi",
        },
        "questions": [
          {
            "id": "q_combi_job_type",
            "label": "Kombi iş türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "fault", "label": "Arıza"},
              {"id": "maintenance", "label": "Bakım"},
              {"id": "repair", "label": "Onarım"},
              {"id": "installation", "label": "Montaj"},
              {"id": "replace", "label": "Kombi değişimi"},
              {"id": "radiator", "label": "Tesisat / petek işi"},
            ],
          },
        ],
      },
      {
        "id": "step_combi_fault_detail",
        "title": "Kombi Arıza Detayı",
        "depends_on": {
          "step_id": "step_combi_job_type",
          "question_id": "q_combi_job_type",
          "value": "fault",
        },
        "questions": [
          {
            "id": "q_combi_fault_type",
            "label": "Arıza detayı",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "no_work", "label": "Kombi hiç çalışmıyor"},
              {"id": "heat_yes_hot_no", "label": "Isıtma var / sıcak su yok"},
              {
                "id": "hot_yes_heat_no",
                "label": "Sıcak su var / petekler ısınmıyor",
              },
              {"id": "pressure_drop", "label": "Basınç sürekli düşüyor"},
              {"id": "leak", "label": "Su akıtıyor"},
              {"id": "error_code", "label": "Hata kodu var"},
              {"id": "noisy", "label": "Gürültülü çalışıyor"},
            ],
          },
          {
            "id": "q_combi_urgency",
            "label": "Aciliyet",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "very_urgent",
                "label": "Çok acil (kış, hiç çalışmıyor)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "urgent", "label": "Acil"},
              {"id": "low", "label": "Acil değil"},
            ],
          },
        ],
      },
      {
        "id": "step_combi_maintenance",
        "title": "Kombi Bakım",
        "depends_on": {
          "step_id": "step_combi_job_type",
          "question_id": "q_combi_job_type",
          "value": "maintenance",
        },
        "questions": [
          {
            "id": "q_combi_maintenance_type",
            "label": "Bakım türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "annual", "label": "Yıllık bakım"},
              {"id": "radiator_clean", "label": "Petek temizliği"},
              {"id": "combi_radiator", "label": "Kombi + petek bakımı"},
            ],
          },
        ],
      },
      {
        "id": "step_combi_repair",
        "title": "Kombi Onarım",
        "depends_on": {
          "step_id": "step_combi_job_type",
          "question_id": "q_combi_job_type",
          "value": "repair",
        },
        "questions": [
          {
            "id": "q_combi_repair_type",
            "label": "Onarım türü",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "part_change", "label": "Parça değişimi"},
              {"id": "pump", "label": "Pompa"},
              {"id": "exchanger", "label": "Eşanjör"},
              {"id": "fan_ignite", "label": "Fan / ateşleme"},
              {"id": "expansion_tank", "label": "Genleşme tankı"},
              {"id": "gas_valve", "label": "Gaz valfi"},
            ],
          },
          {
            "id": "q_combi_repair_count",
            "label": "Daha önce onarım yapıldı mı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "no", "label": "Hayır"},
              {"id": "yes_1", "label": "Evet, 1 kez"},
              {
                "id": "yes_2plus",
                "label": "Evet, 2+ kez",
                "flags": ["SUGGEST_REPLACEMENT"],
              },
            ],
          },
        ],
      },
      {
        "id": "step_combi_install_replace",
        "title": "Kombi Montaj / Değişim",
        "depends_on": {
          "step_id": "step_combi_job_type",
          "question_id": "q_combi_job_type",
          "value": "installation",
        },
        "questions": [
          {
            "id": "q_combi_type",
            "label": "Kombi tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "condensing", "label": "Yoğuşmalı"},
              {"id": "non_condensing", "label": "Yoğuşmasız"},
              {"id": "brand_suggest", "label": "Marka önerisi istiyorum"},
            ],
          },
        ],
      },

      // --- KLİMA MODÜLÜ ---
      {
        "id": "step_climate_job_type",
        "title": "Klima İş Türü",
        "depends_on": {
          "step_id": "step_main_module",
          "question_id": "q_main_module",
          "value": "climate",
        },
        "questions": [
          {
            "id": "q_climate_job_type",
            "label": "Klima iş türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "fault", "label": "Arıza"},
              {"id": "maintenance", "label": "Bakım"},
              {"id": "installation", "label": "Montaj"},
              {"id": "relocation", "label": "Söküm / taşıma"},
              {"id": "replace", "label": "Klima değişimi"},
            ],
          },
        ],
      },
      {
        "id": "step_climate_fault_detail",
        "title": "Klima Arıza Detayı",
        "depends_on": {
          "step_id": "step_climate_job_type",
          "question_id": "q_climate_job_type",
          "value": "fault",
        },
        "questions": [
          {
            "id": "q_climate_fault_type",
            "label": "Arıza detayı",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "no_cool", "label": "Soğutmuyor"},
              {"id": "no_heat", "label": "Isıtmıyor"},
              {"id": "leak", "label": "Su akıtıyor"},
              {"id": "noise", "label": "Gürültü yapıyor"},
              {"id": "smell", "label": "Koku var"},
              {"id": "error_code", "label": "Hata kodu var"},
            ],
          },
          {
            "id": "q_climate_urgency",
            "label": "Aciliyet",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "very_urgent",
                "label": "Çok acil (yaz/kış kullanılamıyor)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "urgent", "label": "Acil"},
              {"id": "low", "label": "Acil değil"},
            ],
          },
        ],
      },
      {
        "id": "step_climate_install",
        "title": "Klima Montaj / Bakım",
        "depends_on": {
          "step_id": "step_climate_job_type",
          "question_id": "q_climate_job_type",
          "value": "installation",
        },
        "questions": [
          {
            "id": "q_climate_type",
            "label": "Klima türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "split", "label": "Split"},
              {"id": "salon", "label": "Salon tipi"},
              {"id": "vrf", "label": "VRF / multi"},
              {"id": "portable", "label": "Taşınabilir"},
            ],
          },
          {
            "id": "q_climate_btu",
            "label": "BTU bilgisi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "9000", "label": "9.000"},
              {"id": "12000", "label": "12.000"},
              {"id": "18000", "label": "18.000"},
              {"id": "24000", "label": "24.000"},
              {"id": "unknown", "label": "Bilmiyorum"},
            ],
          },
          {
            "id": "q_climate_install_status",
            "label": "Montaj durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "first", "label": "İlk montaj"},
              {"id": "remove_install", "label": "Sök-tak"},
              {"id": "relocation", "label": "Yer değişimi"},
            ],
          },
        ],
      },

      // --- ORTAK BİLGİLER (KOMBİ + KLİMA) ---
      {
        "id": "step_common_area",
        "title": "Mekan Bilgisi",
        "questions": [
          {
            "id": "q_place_type",
            "label": "Mekan",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "home", "label": "Ev"},
              {"id": "office", "label": "Ofis"},
              {"id": "shop", "label": "Dükkan"},
            ],
          },
          {
            "id": "q_access",
            "label": "Erişim",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "balcony", "label": "Balkon"},
              {"id": "hard_facade", "label": "Cephe erişimi zor"},
              {"id": "crane", "label": "Vinç gerekebilir"},
              {"id": "site_permission", "label": "Site / yönetim izni var"},
            ],
          },
        ],
      },
      // --- ZAMANLAMA ---
      {
        "id": "step_timing",
        "title": "Zamanlama",
        "questions": [
          {
            "id": "q_service_date",
            "label": "Ne zaman yapılmalı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "asap", "label": "Mümkün olan en kısa sürede"},
              {"id": "this_week", "label": "Bu hafta içinde"},
              {"id": "next_week", "label": "Önümüzdeki hafta"},
              {"id": "planning", "label": "İleri bir tarih için planlıyorum"},
            ],
          },
        ],
      },
      // --- GÖRSEL & EK BİLGİ ---
      {
        "id": "step_photos",
        "title": "Görsel & Ek Bilgi",
        "description": "Daha doğru fiyat için görsel önemlidir.",
        "questions": [
          {
            "id": "q_photos",
            "label": "Fotoğraf ekleyin (opsiyonel)",
            "type": "photo",
            "is_required": true,
          },
          {
            "id": "q_note",
            "label": "Ek Açıklama (Opsiyonel)",
            "type": "text",
            "placeholder": "Örn: Klima 2. katta, merdiven dar...",
            "is_required": false,
          },
        ],
      },
    ],
  };

  // --- GENEL / VARSAYILAN MOCK FORM ---
  static final Map<String, dynamic> genericFormJson = {
    "id": "generic_discovery",
    "title": "Hizmet Detayları",
    "version": 1,
    "steps": [
      {
        "id": "step_details",
        "title": "İş Detayları",
        "questions": [
          {
            "id": "q_details_text",
            "label": "Yapılacak işi detaylandırın",
            "type": "text",
            "placeholder":
                "Örn: Salonun boyanması gerekiyor, zemin değişecek...",
            "is_required": true,
          },
          {
            "id": "q_service_date",
            "label": "Ne zaman yapılmalı?",
            "type": "singleChoice",
            "options": [
              {"id": "asap", "label": "Mümkün olan en kısa sürede"},
              {"id": "this_week", "label": "Bu hafta içinde"},
              {"id": "planning", "label": "İleri bir tarih için planlıyorum"},
            ],
          },
        ],
      },
      {
        "id": "step_photos",
        "title": "Görseller & Detay",
        "questions": [
          {
            "id": "q_generic_supply",
            "label": "Gerekli malzemeler",
            "type": "singleChoice",
            "options": [
              {"id": "pro", "label": "Usta temin etsin"},
              {"id": "user", "label": "Ben temin edeceğim"},
              {"id": "none", "label": "Malzeme gerekmiyor / Bilmiyorum"},
            ],
          },
          {
            "id": "q_generic_photos",
            "label": "İlgili fotoğrafları ekleyin",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  static DiscoveryForm getGenericForm() {
    return DiscoveryForm.fromJson(genericFormJson);
  }

  static DiscoveryForm getPlumbingForm() {
    return DiscoveryForm.fromJson(plumbingFormJson);
  }

  static DiscoveryForm getCleaningForm() {
    return DiscoveryForm.fromJson(cleaningFormJson);
  }

  static DiscoveryForm getPaintingForm() {
    return DiscoveryForm.fromJson(paintingFormJson);
  }

  static DiscoveryForm getElectricForm() {
    return DiscoveryForm.fromJson(electricFormJson);
  }

  static DiscoveryForm getRenovationForm() {
    return DiscoveryForm.fromJson(renovationFormJson);
  }

  static DiscoveryForm getMovingForm() {
    return DiscoveryForm.fromJson(movingFormJson);
  }

  static DiscoveryForm getPestControlForm() {
    return DiscoveryForm.fromJson(pestControlFormJson);
  }

  static DiscoveryForm getDrainOpeningForm() {
    return DiscoveryForm.fromJson(drainOpeningFormJson);
  }

  static DiscoveryForm getCombiHeatingForm() {
    return DiscoveryForm.fromJson(combiHeatingFormJson);
  }

  static DiscoveryForm getDoorWindowForm() {
    return DiscoveryForm.fromJson(doorWindowFormJson);
  }

  // --- KAPI / PENCERE MOCK FORM ---
  static final Map<String, dynamic> doorWindowFormJson = {
    "id": "door_window_discovery",
    "title": "Kapı / Pencere Formu",
    "version": 1,
    "steps": [
      // 1. İŞ TÜRÜ
      {
        "id": "step_job_type",
        "title": "İş Türü",
        "questions": [
          {
            "id": "q_job_type",
            "label": "Ne tür bir işlem yapılacak?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "repair", "label": "Onarım (tamir / ayar)"},
              {"id": "replacement", "label": "Değişim (yenisiyle)"},
              {"id": "installation", "label": "Montaj (yeni ürün)"},
              {"id": "accessory", "label": "Aksesuar / donanım"},
              {"id": "unsure", "label": "Emin değilim (Usta yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. ÜRÜN TÜRÜ (Multi-select)
      {
        "id": "step_product_type",
        "title": "Ürün Türü",
        "questions": [
          {
            "id": "q_door_types",
            "label": "Kapı",
            "type": "multiChoice",
            "options": [
              {"id": "interior", "label": "İç kapı"},
              {"id": "steel", "label": "Çelik kapı"},
              {"id": "american_panel", "label": "Amerikan panel kapı"},
              {"id": "room_door", "label": "Oda kapısı"},
              {"id": "sliding_door", "label": "Sürgülü kapı"},
            ],
          },
          {
            "id": "q_window_types",
            "label": "Pencere",
            "type": "multiChoice",
            "options": [
              {"id": "pvc", "label": "PVC pencere"},
              {"id": "aluminum", "label": "Alüminyum pencere"},
              {"id": "glass_balcony", "label": "Cam balkon"},
              {"id": "sliding_system", "label": "Sürgülü sistem"},
              {"id": "storefront", "label": "Vitrin camı (iş yeri)"},
            ],
          },
        ],
      },
      // 3. SORUN / TALEP DETAYI - ONARIM
      {
        "id": "step_repair_detail",
        "title": "Onarım Detayları",
        "depends_on": {
          "step_id": "step_job_type",
          "question_id": "q_job_type",
          "value": "repair",
        },
        "questions": [
          {
            "id": "q_repair_issues",
            "label": "Onarım gereken sorunlar",
            "type": "multiChoice",
            "options": [
              {"id": "door_stuck", "label": "Kapı sürtüyor / kapanmıyor"},
              {"id": "lock_broken", "label": "Kilit bozuk"},
              {"id": "hinge_problem", "label": "Menteşe sorunu"},
              {"id": "window_hard", "label": "Pencere zor açılıyor"},
              {"id": "air_water_leak", "label": "Hava / su alıyor"},
              {"id": "glass_broken", "label": "Cam kırık / çatlak"},
            ],
          },
        ],
      },
      // 3. SORUN / TALEP DETAYI - DEĞİŞİM
      {
        "id": "step_replacement_detail",
        "title": "Değişim Nedeni",
        "depends_on": {
          "step_id": "step_job_type",
          "question_id": "q_job_type",
          "value": "replacement",
        },
        "questions": [
          {
            "id": "q_replacement_reason",
            "label": "Değişim nedeni",
            "type": "multiChoice",
            "options": [
              {"id": "old_worn", "label": "Eski ve yıpranmış"},
              {"id": "insulation", "label": "Isı yalıtımı yetersiz"},
              {"id": "security", "label": "Güvenlik istiyorum"},
              {"id": "aesthetic", "label": "Estetik değişim"},
            ],
          },
        ],
      },
      // 4. MALZEME & MODEL
      {
        "id": "step_material",
        "title": "Malzeme & Model",
        "questions": [
          {
            "id": "q_material_type",
            "label": "Malzeme tercihi",
            "type": "singleChoice",
            "options": [
              {"id": "pvc", "label": "PVC"},
              {"id": "aluminum", "label": "Alüminyum"},
              {"id": "wood", "label": "Ahşap"},
              {"id": "steel", "label": "Çelik"},
              {"id": "composite", "label": "Kompozit"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 5. ÖLÇÜ BİLGİSİ
      {
        "id": "step_measurements",
        "title": "Ölçü Bilgisi",
        "description": "Fiyatlandırma için kritik",
        "questions": [
          {
            "id": "q_measurement_status",
            "label": "Ölçü durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ready", "label": "Ölçüler hazır"},
              {"id": "needs_measure", "label": "Ölçü alınacak"},
              {"id": "standard", "label": "Standart ölçü"},
              {
                "id": "custom",
                "label": "Özel ölçü",
                "flags": ["PRODUCTION_DELAY"],
              },
            ],
          },
        ],
      },
      // 6. CAM & DONANIM (Pencereler için)
      {
        "id": "step_glass_hardware",
        "title": "Cam & Donanım",
        "questions": [
          {
            "id": "q_glass_type",
            "label": "Cam ve donanım tercihi",
            "type": "multiChoice",
            "options": [
              {"id": "single", "label": "Tek cam"},
              {"id": "double", "label": "Çift cam"},
              {
                "id": "insulated",
                "label": "Isıcam",
                "flags": ["COST_TIME_INCREASE"],
              },
              {"id": "laminated", "label": "Lamine / temperli"},
              {"id": "fly_screen", "label": "Sineklik"},
              {
                "id": "shutter",
                "label": "Panjur / kepenk",
                "flags": ["COST_TIME_INCREASE"],
                "system_warning":
                    "Isıcam + panjur birlikte seçilirse maliyet ve süre artar.",
              },
            ],
          },
        ],
      },
      // 7. KIRIM / SÖKÜM / MONTAJ
      {
        "id": "step_demolition",
        "title": "Kırım / Söküm",
        "questions": [
          {
            "id": "q_demolition_scope",
            "label": "Kırım ve söküm durumu",
            "type": "multiChoice",
            "options": [
              {"id": "remove_old", "label": "Eski sökülecek"},
              {
                "id": "break_needed",
                "label": "Kırım gerekebilir",
                "flags": ["EXTRA_COST"],
              },
              {
                "id": "debris_included",
                "label": "Moloz taşıma dahil",
                "flags": ["EXTRA_COST"],
              },
              {"id": "no_break", "label": "Kırım istemiyorum (bilgi amaçlı)"},
            ],
          },
        ],
      },
      // 9. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_timing",
            "label": "Çalışma zamanı tercihi",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
            ],
          },
          {
            "id": "q_access_notes",
            "label": "Özel durumlar",
            "type": "multiChoice",
            "options": [
              {"id": "site_rules", "label": "Site / Apartman kuralları var"},
              {"id": "elevator_yes", "label": "Asansör var"},
              {"id": "elevator_no", "label": "Asansör yok"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  static DiscoveryForm getInstallationForm() {
    return DiscoveryForm.fromJson(installationFormJson);
  }

  static DiscoveryForm getLandscapeForm() {
    return DiscoveryForm.fromJson(landscapeFormJson);
  }

  static DiscoveryForm getWhiteGoodsForm() {
    return DiscoveryForm.fromJson(whiteGoodsFormJson);
  }

  // --- MONTAJ HİZMETLERİ MOCK FORM ---
  static final Map<String, dynamic> installationFormJson = {
    "id": "installation_discovery",
    "title": "Montaj Hizmetleri Formu",
    "version": 1,
    "steps": [
      // 1. MONTAJ TÜRÜ
      {
        "id": "step_installation_type",
        "title": "Montaj Türü",
        "questions": [
          {
            "id": "q_installation_type",
            "label": "Ne tür montaj hizmeti istiyorsunuz?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "furniture", "label": "Mobilya montajı"},
              {"id": "appliance", "label": "Beyaz eşya montajı"},
              {"id": "electronic", "label": "Elektrikli ürün montajı"},
              {"id": "bathroom_kitchen", "label": "Banyo / mutfak montajı"},
              {"id": "wall_mount", "label": "Duvar montajı"},
              {"id": "unsure", "label": "Emin değilim (Usta yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. MONTE EDİLECEK ÜRÜN - MOBİLYA
      {
        "id": "step_furniture_products",
        "title": "Mobilya Ürünleri",
        "depends_on": {
          "step_id": "step_installation_type",
          "question_id": "q_installation_type",
          "value": "furniture",
        },
        "questions": [
          {
            "id": "q_furniture_items",
            "label": "Monte edilecek mobilyalar",
            "type": "multiChoice",
            "options": [
              {"id": "wardrobe", "label": "Gardırop"},
              {"id": "bed", "label": "Yatak"},
              {"id": "dresser", "label": "Şifonyer"},
              {"id": "table_chair", "label": "Masa / sandalye"},
              {"id": "tv_unit", "label": "TV ünitesi"},
              {"id": "bookshelf", "label": "Kitaplık"},
            ],
          },
        ],
      },
      // 2. MONTE EDİLECEK ÜRÜN - BEYAZ EŞYA
      {
        "id": "step_appliance_products",
        "title": "Beyaz Eşya Ürünleri",
        "depends_on": {
          "step_id": "step_installation_type",
          "question_id": "q_installation_type",
          "value": "appliance",
        },
        "questions": [
          {
            "id": "q_appliance_items",
            "label": "Monte edilecek beyaz eşyalar",
            "type": "multiChoice",
            "options": [
              {"id": "washing_machine", "label": "Çamaşır makinesi"},
              {"id": "dishwasher", "label": "Bulaşık makinesi"},
              {"id": "fridge", "label": "Buzdolabı"},
              {"id": "oven", "label": "Fırın / ocak"},
            ],
          },
        ],
      },
      // 2. MONTE EDİLECEK ÜRÜN - ELEKTRİKLİ
      {
        "id": "step_electronic_products",
        "title": "Elektrikli / Elektronik Ürünler",
        "depends_on": {
          "step_id": "step_installation_type",
          "question_id": "q_installation_type",
          "value": "electronic",
        },
        "questions": [
          {
            "id": "q_electronic_items",
            "label": "Monte edilecek ürünler",
            "type": "multiChoice",
            "options": [
              {"id": "tv", "label": "TV"},
              {"id": "chandelier", "label": "Avize"},
              {"id": "lighting", "label": "Aydınlatma"},
              {"id": "aspirator", "label": "Aspiratör"},
              {"id": "range_hood", "label": "Davlumbaz"},
            ],
          },
        ],
      },
      // 2. MONTE EDİLECEK ÜRÜN - BANYO / MUTFAK
      {
        "id": "step_bathroom_kitchen_products",
        "title": "Banyo / Mutfak Ürünleri",
        "depends_on": {
          "step_id": "step_installation_type",
          "question_id": "q_installation_type",
          "value": "bathroom_kitchen",
        },
        "questions": [
          {
            "id": "q_bathroom_kitchen_items",
            "label": "Monte edilecek ürünler",
            "type": "multiChoice",
            "options": [
              {"id": "sink", "label": "Lavabo"},
              {"id": "faucet", "label": "Batarya"},
              {"id": "shower_set", "label": "Duş seti"},
              {"id": "shower_cabin", "label": "Duşakabin"},
              {"id": "mirror_cabinet", "label": "Ayna dolabı"},
            ],
          },
        ],
      },
      // 3. ÜRÜN DURUMU
      {
        "id": "step_product_condition",
        "title": "Ürün Durumu",
        "questions": [
          {
            "id": "q_product_condition",
            "label": "Ürün durumu nedir?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "new_boxed", "label": "Yeni, kutulu"},
              {"id": "used", "label": "Kullanılmış"},
              {
                "id": "parts_missing",
                "label": "Parçaları eksik olabilir",
                "flags": ["EXTRA_TIME"],
              },
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 4. DUVAR / ZEMİN DURUMU
      {
        "id": "step_surface_type",
        "title": "Duvar / Zemin Durumu",
        "description": "Montaj yöntemi için kritik",
        "questions": [
          {
            "id": "q_surface_type",
            "label": "Montaj yapılacak yüzey",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "concrete", "label": "Beton"},
              {"id": "brick", "label": "Tuğla"},
              {"id": "drywall", "label": "Alçıpan"},
              {"id": "tile", "label": "Fayans"},
              {"id": "wood", "label": "Ahşap"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 5. EK İŞ / HAZIRLIK
      {
        "id": "step_additional_work",
        "title": "Ek İş / Hazırlık",
        "questions": [
          {
            "id": "q_additional_work",
            "label": "Ek işler gerekiyor mu?",
            "type": "multiChoice",
            "options": [
              {"id": "drilling", "label": "Delme işlemi"},
              {
                "id": "electrical",
                "label": "Elektrik hattı gerekebilir",
                "flags": ["EXTRA_COST"],
              },
              {
                "id": "water_connection",
                "label": "Su bağlantısı gerekebilir",
                "flags": ["EXTRA_COST"],
              },
              {"id": "remove_old", "label": "Eski ürün sökülecek"},
              {"id": "transport", "label": "Taşıma gerekir"},
            ],
          },
        ],
      },
      // 6. MALZEME & EKİPMAN
      {
        "id": "step_materials",
        "title": "Malzeme & Ekipman",
        "questions": [
          {
            "id": "q_material_status",
            "label": "Montaj malzemeleri",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "ready", "label": "Tüm montaj malzemeleri hazır"},
              {"id": "pro_supply", "label": "Usta temin etsin"},
              {"id": "special", "label": "Özel ekipman gerekebilir"},
            ],
          },
        ],
      },
      // 8. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_timing",
            "label": "Çalışma zamanı tercihi",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
            ],
          },
          {
            "id": "q_access_notes",
            "label": "Özel durumlar",
            "type": "multiChoice",
            "options": [
              {"id": "elevator_yes", "label": "Asansör var"},
              {"id": "elevator_no", "label": "Asansör yok"},
              {"id": "parking_issue", "label": "Park sorunu var"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Ürün ve montaj alanının fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- PEYZAJ MOCK FORM ---
  static final Map<String, dynamic> landscapeFormJson = {
    "id": "landscape_discovery",
    "title": "Peyzaj Formu",
    "version": 1,
    "steps": [
      // 1. HİZMET TÜRÜ
      {
        "id": "step_service_type",
        "title": "Hizmet Türü",
        "questions": [
          {
            "id": "q_service_type",
            "label": "Hangi hizmete ihtiyacınız var?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "new_landscape", "label": "Yeni peyzaj uygulaması"},
              {"id": "garden_renewal", "label": "Mevcut bahçe yenileme"},
              {"id": "grass_install", "label": "Çim ekimi / çim serimi"},
              {"id": "planting", "label": "Ağaç / bitki dikimi"},
              {"id": "auto_irrigation", "label": "Otomatik sulama"},
              {
                "id": "periodic_maintenance",
                "label": "Bahçe bakımı (periyodik)",
              },
              {"id": "unsure", "label": "Emin değilim (uzman yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. ALAN BİLGİSİ
      {
        "id": "step_area_info",
        "title": "Alan Bilgisi",
        "questions": [
          {
            "id": "q_area_type",
            "label": "Alan tipi",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "balcony", "label": "Balkon / teras"},
              {"id": "detached", "label": "Müstakil ev bahçesi"},
              {"id": "site_common", "label": "Site ortak alanı"},
              {"id": "villa", "label": "Villa bahçesi"},
              {"id": "business", "label": "İş yeri / otel"},
            ],
          },
          {
            "id": "q_area_size",
            "label": "Yaklaşık alan",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "under_50", "label": "50 m² altı"},
              {"id": "50_150", "label": "50–150 m²"},
              {"id": "150_500", "label": "150–500 m²"},
              {"id": "over_500", "label": "500 m² üzeri"},
              {
                "id": "unknown",
                "label": "Bilmiyorum (keşif gerekli)",
                "flags": ["PAID_SURVEY"],
              },
            ],
          },
        ],
      },
      // 3. ZEMİN & MEVCUT DURUM
      {
        "id": "step_ground_status",
        "title": "Zemin & Mevcut Durum",
        "questions": [
          {
            "id": "q_ground_status",
            "label": "Mevcut zemin durumu",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "soil", "label": "Toprak"},
              {"id": "grass", "label": "Çim var"},
              {"id": "stone", "label": "Taş / beton zemin"},
              {"id": "empty", "label": "Boş arsa"},
              {"id": "sloped", "label": "Eğimli alan"},
              {"id": "drain_issue", "label": "Drenaj sorunu var"},
            ],
          },
        ],
      },
      // 4. PEYZAJ KAPSAMI
      {
        "id": "step_scope",
        "title": "Peyzaj Kapsamı",
        "questions": [
          {
            "id": "q_green_area",
            "label": "Yeşil alan",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "roll_grass", "label": "Hazır rulo çim"},
              {"id": "seed_grass", "label": "Tohum çim"},
              {"id": "flower_bed", "label": "Çiçek tarhı"},
              {"id": "shrub_tree", "label": "Çalı / ağaç"},
              {"id": "seasonal", "label": "Mevsimlik bitkiler"},
            ],
          },
          {
            "id": "q_hard_ground",
            "label": "Sert zemin",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "walkway", "label": "Yürüyüş yolu"},
              {"id": "garden_stone", "label": "Bahçe taşı"},
              {"id": "decorative_gravel", "label": "Dekoratif çakıl"},
              {"id": "wood_deck", "label": "Ahşap deck"},
            ],
          },
          {
            "id": "q_equipment",
            "label": "Donanım",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "auto_irrigation", "label": "Otomatik sulama"},
              {"id": "drip", "label": "Damlama sistemi"},
              {"id": "lighting", "label": "Bahçe aydınlatması"},
              {"id": "fence", "label": "Çit / panel / çim çit"},
            ],
          },
        ],
      },
      // 5. SULAMA & ALTYAPI
      {
        "id": "step_irrigation",
        "title": "Sulama & Altyapı",
        "questions": [
          {
            "id": "q_irrigation",
            "label": "Sulama durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "existing_line", "label": "Mevcut su hattı var"},
              {"id": "new_line", "label": "Yeni hat çekilecek"},
              {"id": "auto", "label": "Otomatik sulama istiyorum"},
              {"id": "manual", "label": "Manuel sulama yeterli"},
            ],
          },
        ],
      },
      // 6. MALZEME & BİTKİ DURUMU
      {
        "id": "step_material_plants",
        "title": "Malzeme & Bitki Durumu",
        "questions": [
          {
            "id": "q_material_plants",
            "label": "Malzeme ve bitki durumu",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "all_pro", "label": "Tüm malzeme ustadan"},
              {"id": "plants_user", "label": "Bitkiler bende"},
              {"id": "mixed", "label": "Karışık"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 7. BAKIM SEÇENEĞİ (PERİYODİK SEÇİLDİYSE)
      {
        "id": "step_maintenance",
        "title": "Bakım Seçeneği",
        "depends_on": {
          "step_id": "step_service_type",
          "question_id": "q_service_type",
          "value": "periodic_maintenance",
        },
        "questions": [
          {
            "id": "q_maintenance_plan",
            "label": "Bakım planı",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "one_time", "label": "Tek seferlik"},
              {"id": "monthly", "label": "Aylık bakım"},
              {"id": "seasonal", "label": "Mevsimlik bakım"},
              {"id": "yearly", "label": "Yıllık bakım anlaşması"},
            ],
          },
        ],
      },
      // 8. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access_timing",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_access_timing",
            "label": "Erişim & Zamanlama",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "weekend", "label": "Hafta sonu"},
              {"id": "season_any", "label": "Mevsim fark etmez"},
              {"id": "site_permission", "label": "Site / yönetim izni var"},
              {"id": "material_hard", "label": "Malzeme girişi zor"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };

  // --- BEYAZ EŞYA MOCK FORM ---
  static final Map<String, dynamic> whiteGoodsFormJson = {
    "id": "white_goods_discovery",
    "title": "Beyaz Eşya Formu",
    "version": 1,
    "steps": [
      // 1. ÜRÜN TÜRÜ
      {
        "id": "step_product_type",
        "title": "Ürün Türü",
        "questions": [
          {
            "id": "q_product_type",
            "label": "Hangi ürün için hizmet istiyorsunuz?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "washing", "label": "Çamaşır makinesi"},
              {"id": "dishwasher", "label": "Bulaşık makinesi"},
              {"id": "fridge", "label": "Buzdolabı"},
              {"id": "oven", "label": "Fırın"},
              {"id": "stove", "label": "Ocak"},
              {"id": "dryer", "label": "Kurutma makinesi"},
              {"id": "freezer", "label": "Derin dondurucu"},
              {"id": "unsure", "label": "Emin değilim (usta yönlendirsin)"},
            ],
          },
        ],
      },
      // 2. HİZMET TÜRÜ
      {
        "id": "step_service_type",
        "title": "Hizmet Türü",
        "questions": [
          {
            "id": "q_service_type",
            "label": "Hangi hizmete ihtiyacınız var?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "fault", "label": "Arıza / tamir"},
              {"id": "maintenance", "label": "Bakım"},
              {"id": "installation", "label": "Montaj"},
              {"id": "removal", "label": "Söküm / taşıma"},
              {"id": "replace", "label": "Değişim (yenisiyle)"},
              {"id": "unsure", "label": "Emin değilim"},
            ],
          },
        ],
      },
      // 3. ARIZA DETAYI (ARIZA SEÇİLDİYSE)
      {
        "id": "step_fault_detail",
        "title": "Arıza Detayı",
        "depends_on": {
          "step_id": "step_service_type",
          "question_id": "q_service_type",
          "value": "fault",
        },
        "questions": [
          {
            "id": "q_fault_detail",
            "label": "Arıza detayı",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "washer_no_work", "label": "Çamaşır/Bulaşık: Çalışmıyor"},
              {"id": "washer_no_water", "label": "Çamaşır/Bulaşık: Su almıyor"},
              {
                "id": "washer_no_drain",
                "label": "Çamaşır/Bulaşık: Su boşaltmıyor",
              },
              {
                "id": "washer_noise",
                "label": "Çamaşır/Bulaşık: Gürültülü çalışıyor",
              },
              {"id": "washer_leak", "label": "Çamaşır/Bulaşık: Su akıtıyor"},
              {
                "id": "washer_program_stop",
                "label": "Çamaşır/Bulaşık: Program yarıda kalıyor",
              },
              {
                "id": "fridge_no_cool",
                "label": "Buzdolabı/Dondurucu: Soğutmuyor",
              },
              {
                "id": "fridge_over_cool",
                "label": "Buzdolabı/Dondurucu: Aşırı soğutuyor",
              },
              {
                "id": "fridge_noise",
                "label": "Buzdolabı/Dondurucu: Gürültü var",
              },
              {
                "id": "fridge_ice",
                "label": "Buzdolabı/Dondurucu: Buzlanma yapıyor",
              },
              {
                "id": "fridge_leak",
                "label": "Buzdolabı/Dondurucu: Altından su geliyor",
              },
              {"id": "oven_no_heat", "label": "Fırın/Ocak: Isıtmıyor"},
              {
                "id": "oven_buttons",
                "label": "Fırın/Ocak: Düğmeler çalışmıyor",
              },
              {"id": "oven_gas", "label": "Fırın/Ocak: Gaz gelmiyor"},
              {
                "id": "oven_electric",
                "label": "Fırın/Ocak: Elektrik bağlantı sorunu",
              },
            ],
          },
          {
            "id": "q_fault_urgency",
            "label": "Aciliyet",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {
                "id": "very_urgent",
                "label": "Çok acil (kullanılamıyor)",
                "flags": ["URGENT_TEAM"],
              },
              {"id": "urgent", "label": "Acil"},
              {"id": "low", "label": "Acil değil"},
            ],
          },
        ],
      },
      // 4. BAKIM (BAKIM SEÇİLDİYSE)
      {
        "id": "step_maintenance",
        "title": "Bakım",
        "depends_on": {
          "step_id": "step_service_type",
          "question_id": "q_service_type",
          "value": "maintenance",
        },
        "questions": [
          {
            "id": "q_maintenance_type",
            "label": "Bakım türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "general", "label": "Genel bakım"},
              {"id": "filter", "label": "Filtre temizliği"},
              {"id": "lime", "label": "Kireç temizliği"},
              {"id": "performance", "label": "Performans kontrolü"},
            ],
          },
        ],
      },
      // 5. MONTAJ (MONTAJ SEÇİLDİYSE)
      {
        "id": "step_installation",
        "title": "Montaj / Söküm",
        "depends_on": {
          "step_id": "step_service_type",
          "question_id": "q_service_type",
          "value": "installation",
        },
        "questions": [
          {
            "id": "q_installation_type",
            "label": "Montaj türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "new_install", "label": "Yeni ürün montajı"},
              {"id": "relocation", "label": "Yer değişimi"},
              {
                "id": "built_in",
                "label": "Ankastre montaj",
                "flags": ["BUILT_IN_FIT"],
              },
              {"id": "remove_install", "label": "Sök–tak"},
            ],
          },
        ],
      },
      // 6. SÖKÜM / TAŞIMA (SÖKÜM SEÇİLDİYSE)
      {
        "id": "step_removal",
        "title": "Montaj / Söküm",
        "depends_on": {
          "step_id": "step_service_type",
          "question_id": "q_service_type",
          "value": "removal",
        },
        "questions": [
          {
            "id": "q_removal_type",
            "label": "Söküm türü",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "new_install", "label": "Yeni ürün montajı"},
              {"id": "relocation", "label": "Yer değişimi"},
              {
                "id": "built_in",
                "label": "Ankastre montaj",
                "flags": ["BUILT_IN_FIT"],
              },
              {"id": "remove_install", "label": "Sök–tak"},
            ],
          },
        ],
      },
      // 7. ÜRÜN BİLGİLERİ
      {
        "id": "step_product_info",
        "title": "Ürün Bilgileri",
        "questions": [
          {
            "id": "q_brand",
            "label": "Marka",
            "type": "text",
            "placeholder": "Örn: Bosch, Arçelik, Samsung...",
            "is_required": true,
          },
          {
            "id": "q_model",
            "label": "Model",
            "type": "text",
            "placeholder": "Örn: WGA252Z0TR",
            "is_required": true,
          },
          {
            "id": "q_age",
            "label": "Yaklaşık yaş",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "0_3", "label": "0–3"},
              {"id": "3_7", "label": "3–7"},
              {
                "id": "7_plus",
                "label": "7+",
                "system_warning": "7+ yaş için değişim önerilebilir.",
              },
            ],
          },
          {
            "id": "q_warranty",
            "label": "Garanti var mı?",
            "type": "singleChoice",
            "is_required": true,
            "options": [
              {"id": "yes", "label": "Evet"},
              {"id": "no", "label": "Hayır"},
            ],
          },
        ],
      },
      // 8. PARÇA & ONAY
      {
        "id": "step_parts_approval",
        "title": "Parça & Onay",
        "questions": [
          {
            "id": "q_parts_approval",
            "label": "Parça & onay",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "part_may_change", "label": "Parça değişimi gerekebilir"},
              {"id": "original", "label": "Orijinal parça istiyorum"},
              {"id": "alternative_ok", "label": "Muadil parça kabul ederim"},
              {
                "id": "price_approve",
                "label": "Parça fiyatı onayım olmadan değişmesin",
              },
            ],
          },
        ],
      },
      // 9. ERİŞİM & ZAMANLAMA
      {
        "id": "step_access_timing",
        "title": "Erişim & Zamanlama",
        "questions": [
          {
            "id": "q_access_timing",
            "label": "Erişim & Zamanlama",
            "type": "multiChoice",
            "is_required": true,
            "options": [
              {"id": "daytime", "label": "Gün içi"},
              {"id": "evening", "label": "Akşam"},
              {"id": "weekend", "label": "Hafta sonu"},
              {"id": "built_in", "label": "Ankastre dolap içinde"},
              {"id": "parking", "label": "Park sorunu olabilir"},
            ],
          },
        ],
      },
      // GÖRSELLER
      {
        "id": "step_photos",
        "title": "Görseller",
        "questions": [
          {
            "id": "q_photos",
            "label": "Mevcut durumun fotoğrafları",
            "type": "photo",
            "is_required": true,
          },
        ],
      },
    ],
  };
}
