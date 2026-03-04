import 'package:flutter/material.dart';

/// Uygulama genelinde kullanılan sabitler
class AppConstants {
  // Prevent instantiation
  AppConstants._();

  // --- Zamanlama Seçenekleri ---
  static const List<String> dateOptions = ['Bugün', 'Yarın', 'Tarih Seç'];
  
  static const List<String> timeSlots = [
    '08:00 - 10:00',
    '10:00 - 12:00',
    '12:00 - 14:00',
    '14:00 - 16:00',
    '16:00 - 18:00',
    '18:00 - 20:00',
    '20:00 - 22:00',
  ];

  static const int defaultJobDateRangeDays = 30;

  // --- Hizmet Alt Türleri ---
  static const List<String> defaultSubServices = [
    'Arıza Tespit / Onarım',
    'Montaj / Kurulum',
    'Yenileme / Tadilat',
    'Periyodik Bakım',
    'Diğer',
  ];

  // --- Kategori Slug Eşleşmeleri (Fallback Durumları İçin) ---
  static const Map<String, String> categoryKeywords = {
    'gider': 'drain_opening',
    'tikaniklik': 'drain_opening',
    'kanal': 'drain_opening',
    'beyaz': 'beyaz_esya',
    'buzdolabi': 'beyaz_esya',
    'peyzaj': 'peyzaj',
    'bahce': 'peyzaj',
    'su tesis': 'plumbing',
    'temiz': 'cleaning',
    'boya': 'painting',
    'tadilat': 'renovation',
    'elektrik': 'electric',
    'nakliye': 'moving',
    'ilaclama': 'pest_control',
    'kapi': 'door_window',
    'montaj': 'installation',
    'kombi': 'combi_heating',
  };

  // --- Oda ve Mekan Seçenekleri ---
  static const List<String> roomOptions = ["1+0 (Stüdyo)", "1+1", "2+1", "3+1", "4+1", "Villa"];

  // --- Varsayılan Hizmet Hiyerarşisi (Fallback) ---
  static const Map<String, Map<String, List<String>>> fallbackHierarchy = {
    "Su Tesisatı": {
      "Arıza": ["Su kaçağı", "Tıkanıklık", "Basınç düşüklüğü"],
      "Onarım": ["Batarya değişimi", "Kombi su kaçağı onarımı"],
      "Montaj": ["Kombi montajı", "Lavabo montajı"],
    },
    "Elektrik": {
      "Arıza": ["Kısa devre", "Sigorta atması", "Aydınlatma sorunu"],
      "Onarım": ["Priz değişimi", "Şalter tamiri"],
      "Montaj": ["Aydınlatma montajı", "Avize montajı"],
    },
    "Temizlik": {
      "Arıza": ["Leke çıkarma", "Koku problemi"],
      "Onarım": ["Derin temizlik", "Ev sonrası temizlik"],
      "Montaj": ["Temizlik ekipmanı kurulumu"],
    },
    "Nakliyat": {
      "Arıza": ["Paketleme eksikliği"],
      "Onarım": ["Mobilya sökme/takma"],
      "Montaj": ["Dolap montajı", "Beyaz eşya yerleştirme"],
    },
  };

  static const List<String> defaultJobDetails = [
    "Genel keşif",
    "Fotoğraf/video ile keşif",
    "Fiyat teklifi için arama",
  ];

  static const List<String> riskOptions = [
    'altKataSu',
    'yanikKokusu',
    'kirmaGerekir',
    'elektrikCarpmaRiski',
  ];

  // --- Dosya Yolları ---
  static const String logoPath = 'assets/images/Welcoming Emblem Logo for Cleanza.png';
  static const String placeholderUserImage = 'https://via.placeholder.com/150';

  // --- Firebase Koleksiyon İsimleri ---
  static const String collectionUsers = 'users';
  static const String collectionJobs = 'jobs';
  static const String collectionMessages = 'messages';
  static const String collectionCategories = 'categories';
  static const String collectionDiscoveryForms = 'discovery_forms';

  // --- Diğer Ayarlar ---
  static const int maxJobImageUpload = 5;
  static const double defaultLatitude = 38.4192; // İzmir
  static const double defaultLongitude = 27.1287;
}
