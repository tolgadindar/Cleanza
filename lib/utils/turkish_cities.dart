import 'package:flutter/foundation.dart';

/// Türkiye'nin 81 ili ve ilçeleri
/// Verimli adres seçimi için kullanılır
class TurkishCities {
  static const String defaultCity = 'İzmir';

  /// Provinces an usta can sign up in; same first cities as the ad form
  /// (web/go/usta-basvuru.html). Opening a province to customers is separate:
  /// the market location settings on the server decide that.
  static const List<String> providerCities = ['İzmir', 'İstanbul', 'Ankara'];

  /// [providerCities] plus the usta's own saved province, so a value that is
  /// already on the account is never replaced by another one.
  static List<String> providerCityChoices(String? saved) {
    final own = normalizeCity(saved);
    return [
      ...providerCities,
      if (own != null && !providerCities.contains(own)) own,
    ];
  }

  static const Map<String, String> cityAliases = {
    'izmir': 'İzmir',
    'istanbul': 'İstanbul',
    'sanliurfa': 'Şanlıurfa',
    'sirnak': 'Şırnak',
    'igdir': 'Iğdır',
    'afyon': 'Afyonkarahisar',
    'afyonkarahisar': 'Afyonkarahisar',
  };

  static const Map<String, List<String>> citiesWithDistricts = {
    "Adana": ["Seyhan", "Çukurova", "Yüreğir", "Sarıçam", "Kozan", "Ceyhan", "İmamoğlu", "Karataş", "Karaisalı", "Pozantı", "Feke", "Tufanbeyli", "Saimbeyli", "Aladağ"],
    "Adıyaman": ["Merkez", "Kahta", "Besni", "Gölbaşı", "Gerger", "Sincik", "Çelikhan", "Tut", "Samsat"],
    "Afyonkarahisar": ["Merkez", "Sandıklı", "Dinar", "Bolvadin", "Sinanpaşa", "Emirdağ", "Çay", "Şuhut", "Başmakçı", "Bayat", "Dazkırı", "Evciler", "Hocalar", "İhsaniye", "İscehisar", "Kızılören", "Sultandağı"],
    "Ağrı": ["Merkez", "Patnos", "Doğubayazıt", "Diyadin", "Eleşkirt", "Hamur", "Tutak", "Taşlıçay"],
    "Amasya": ["Merkez", "Merzifon", "Suluova", "Taşova", "Gümüşhacıköy", "Hamamözü", "Göynücek"],
    "Ankara": ["Çankaya", "Keçiören", "Yenimahalle", "Mamak", "Etimesgut", "Sincan", "Altındağ", "Pursaklar", "Gölbaşı", "Polatlı", "Akyurt", "Beypazarı", "Çamlıdere", "Çubuk", "Elmadağ", "Güdül", "Haymana", "Kalecik", "Kızılcahamam", "Nallıhan", "Şereflikoçhisar", "Ayaş", "Bala", "Evren", "Kahramankazan"],
    "Antalya": ["Muratpaşa", "Kepez", "Konyaaltı", "Alanya", "Manavgat", "Serik", "Kumluca", "Kaş", "Elmalı", "Finike", "Gazipaşa", "Gündoğmuş", "İbradı", "Kemer", "Akseki", "Aksu", "Döşemealtı", "Demre"],
    "Artvin": ["Merkez", "Hopa", "Arhavi", "Yusufeli", "Şavşat", "Borçka", "Ardanuç", "Murgul"],
    "Aydın": ["Efeler", "Nazilli", "Söke", "Kuşadası", "Didim", "İncirliova", "Çine", "Germencik", "Bozdoğan", "Karpuzlu", "Koçarlı", "Köşk", "Kuyucak", "Sultanhisar", "Yenipazar"],
    "Balıkesir": ["Karesi", "Altıeylül", "Bandırma", "Edremit", "Gönen", "Burhaniye", "Ayvalık", "Erdek", "Susurluk", "Bigadiç", "Balya", "Dursunbey", "Havran", "İvrindi", "Kepsut", "Manyas", "Marmara", "Savaştepe", "Sındırgı"],
    "Bilecik": ["Merkez", "Bozüyük", "Osmaneli", "Gölpazarı", "Pazaryeri", "Söğüt", "Yenipazar", "İnhisar"],
    "Bingöl": ["Merkez", "Genç", "Solhan", "Karlıova", "Adaklı", "Kiğı", "Yayladere", "Yedisu"],
    "Bitlis": ["Merkez", "Tatvan", "Ahlat", "Hizan", "Mutki", "Güroymak", "Adilcevaz"],
    "Bolu": ["Merkez", "Gerede", "Mengen", "Mudurnu", "Seben", "Dörtdivan", "Göynük", "Kıbrıscık", "Yeniçağa"],
    "Burdur": ["Merkez", "Bucak", "Gölhisar", "Tefenni", "Ağlasun", "Altınyayla", "Çavdır", "Çeltikçi", "Karamanlı", "Kemer", "Yeşilova"],
    "Bursa": ["Osmangazi", "Nilüfer", "Yıldırım", "Mudanya", "Gemlik", "İnegöl", "Mustafakemalpaşa", "Orhangazi", "Karacabey", "Gürsu", "Kestel", "Mudanya", "Orhaneli", "Büyükorhan", "Harmancık", "İznik", "Keles", "Marmara", "Yenişehir"],
    "Çanakkale": ["Merkez", "Biga", "Çan", "Gelibolu", "Ayvacık", "Bayramiç", "Bozcaada", "Ezine", "Eceabat", "Gökçeada", "Lapseki", "Yenice"],
    "Çankırı": ["Merkez", "Çerkeş", "Eldivan", "Ilgaz", "Kurşunlu", "Orta", "Şabanözü", "Atkaracalar", "Bayramören", "Eskipazar", "Kızılırmak", "Korgun", "Yapraklı"],
    "Çorum": ["Merkez", "Sungurlu", "Osmancık", "İskilip", "Alaca", "Bayat", "Boğazkale", "Dodurga", "Kargı", "Laçin", "Mecitözü", "Oğuzlar", "Ortaköy", "Uğurludağ"],
    "Denizli": ["Pamukkale", "Merkezefendi", "Çivril", "Tavas", "Buldan", "Çal", "Acıpayam", "Babadağ", "Bekilli", "Beyağaç", "Bozkurt", "Güney", "Honaz", "Kale", "Sarayköy", "Serinhisar"],
    "Diyarbakır": ["Bağlar", "Kayapınar", "Sur", "Bismil", "Ergani", "Silvan", "Çermik", "Çınar", "Çüngüş", "Dicle", "Eğil", "Hani", "Hazro", "Kocaköy", "Kulp", "Lice"],
    "Düzce": ["Merkez", "Akçakoca", "Yığılca", "Cumayeri", "Çilimli", "Gölyaka", "Gümüşova", "Kaynaşlı"],
    "Edirne": ["Merkez", "Keşan", "Uzunköprü", "İpsala", "Enez", "Havsa", "Lalapaşa", "Meriç", "Süloğlu"],
    "Elazığ": ["Merkez", "Kovancılar", "Karakocan", "Baskil", "Maden", "Palu", "Arıcak", "Ağın", "Alacakaya", "Keban", "Sivrice"],
    "Erzincan": ["Merkez", "Tercan", "Erzincan", "Refahiye", "Çayırlı", "İliç", "Kemah", "Kemaliye", "Otlukbeli", "Üzümlü"],
    "Erzurum": ["Yakutiye", "Palandöken", "Aziziye", "Horasan", "Oltu", "Pasinler", "Aşkale", "Çat", "Hınıs", "İspir", "Karaçoban", "Karayazı", "Köprüköy", "Narman", "Olur", "Şenkaya", "Tekman", "Tortum", "Uzundere"],
    "Eskişehir": ["Tepebaşı", "Odunpazarı", "Sivrihisar", "Çifteler", "Mihalıççık", "Sarıcakaya", "Alpu", "Beylikova", "Günyüzü", "Han", "İnönü", "Mahmudiye", "Mihalgazi", "Sarıcakaya", "Seyitgazi"],
    "Gaziantep": ["Şahinbey", "Şehitkamil", "Nizip", "İslahiye", "Nurdağı", "Araban", "İslahiye", "Karkamış", "Oğuzeli", "Yavuzeli"],
    "Giresun": ["Merkez", "Bulancak", "Espiye", "Tirebolu", "Görele", "Şebinkarahisar", "Alucra", "Çamoluk", "Çanakçı", "Dereli", "Doğankent", "Güce", "Keşap", "Piraziz", "Yağlıdere"],
    "Gümüşhane": ["Merkez", "Kelkit", "Şiran", "Köse", "Kürtün", "Torul"],
    "Hakkari": ["Merkez", "Yüksekova", "Çukurca", "Şemdinli"],
    "Hatay": ["Antakya", "İskenderun", "Dörtyol", "Reyhanlı", "Samandağ", "Altınözü", "Arsuz", "Belen", "Defne", "Erzin", "Hassa", "Kırıkhan", "Kumlu", "Payas", "Yayladağı"],
    "Iğdır": ["Merkez", "Aralık", "Karakoyunlu", "Tuzluca"],
    "Isparta": ["Merkez", "Yalvaç", "Eğirdir", "Şarkikaraağaç", "Aksu", "Atabey", "Eğirdir", "Gelendost", "Gönen", "Keçiborlu", "Senirkent", "Sütçüler", "Uluborlu", "Yenişarbademli"],
    "İstanbul": ["Kadıköy", "Beşiktaş", "Şişli", "Fatih", "Üsküdar", "Maltepe", "Bakırköy", "Kartal", "Pendik", "Ümraniye", "Beyoğlu", "Sarıyer", "Zeytinburnu", "Kağıthane", "Ataşehir", "Avcılar", "Bağcılar", "Bahçelievler", "Bayrampaşa", "Beykoz", "Beylikdüzü", "Büyükçekmece", "Çatalca", "Çekmeköy", "Esenler", "Esenyurt", "Eyüpsultan", "Gaziosmanpaşa", "Güngören", "Küçükçekmece", "Sancaktepe", "Sultangazi", "Şile", "Tuzla", "Adalar", "Arnavutköy", "Başakşehir", "Silivri", "Sultanbeyli"],
    "İzmir": ["Bornova", "Karşıyaka", "Konak", "Buca", "Çiğli", "Gaziemir", "Bayraklı", "Aliağa", "Balçova", "Bayındır", "Bergama", "Beydağ", "Çeşme", "Dikili", "Foça", "Güzelbahçe", "Karabağlar", "Karaburun", "Kemalpaşa", "Kınık", "Kiraz", "Menderes", "Menemen", "Narlıdere", "Ödemiş", "Seferihisar", "Selçuk", "Tire", "Torbalı", "Urla"],
    "Kahramanmaraş": ["Onikişubat", "Dulkadiroğlu", "Elbistan", "Afşin", "Andırın", "Çağlayancerit", "Ekinözü", "Göksun", "Nurhak", "Pazarcık", "Türkoğlu"],
    "Karabük": ["Merkez", "Safranbolu", "Eflani", "Eskipazar", "Ovacık", "Yenice"],
    "Karaman": ["Merkez", "Ayrancı", "Başyayla", "Ermenek", "Kazımkarabekir", "Sarıveliler"],
    "Kars": ["Merkez", "Akyaka", "Arpaçay", "Digor", "Kağızman", "Sarıkamış", "Selim", "Susuz"],
    "Kastamonu": ["Merkez", "Tosya", "Taşköprü", "Cide", "İnebolu", "Ağlı", "Araç", "Azdavay", "Bozkurt", "Çatalzeytin", "Daday", "Devrekani", "Doğanyurt", "Hanönü", "İhsangazi", "Küre", "Pınarbaşı", "Seydiler", "Şenpazar", "Abana"],
    "Kayseri": ["Melikgazi", "Kocasinan", "Talas", "Develi", "Yahyalı", "Bünyan", "Pınarbaşı", "Tomarza", "Yeşilhisar", "Akkışla", "Felahiye", "Hacılar", "İncesu", "Özvatan", "Sarıoğlan", "Sarız"],
    "Kırıkkale": ["Merkez", "Bahşılı", "Balışeyh", "Çelebi", "Delice", "Karakeçili", "Keskin", "Sulakyurt", "Yahşihan"],
    "Kırklareli": ["Merkez", "Babaeski", "Demirköy", "Kofçaz", "Lüleburgaz", "Pehlivanköy", "Pınarhisar", "Vize"],
    "Kırşehir": ["Merkez", "Çiçekdağı", "Kaman", "Mucur", "Akpınar", "Boztepe", "Akçakent"],
    "Kilis": ["Merkez", "Elbeyli", "Musabeyli", "Polateli"],
    "Kocaeli": ["İzmit", "Gebze", "Darıca", "Körfez", "Gölcük", "Derince", "Çayırova", "Başiskele", "Kartepe", "Karamürsel", "Kandıra", "Dilovası"],
    "Konya": ["Karatay", "Meram", "Selçuklu", "Ereğli", "Akşehir", "Beyşehir", "Çumra", "Karapınar", "Akören", "Akşehir", "Altınekin", "Beyşehir", "Bozkır", "Cihanbeyli", "Çeltik", "Derbent", "Derebucak", "Doğanhisar", "Emirgazi", "Güneysinir", "Hadim", "Halkapınar", "Hüyük", "Ilgın", "Kadınhanı", "Karapınar", "Kulu", "Sarayönü", "Seydişehir", "Taşkent", "Tuzlukçu", "Yalıhüyük", "Yunak"],
    "Kütahya": ["Merkez", "Tavşanlı", "Simav", "Gediz", "Emet", "Altıntaş", "Aslanapa", "Çavdarhisar", "Domaniç", "Dumlupınar", "Hisarcık", "Pazarlar", "Şaphane"],
    "Malatya": ["Battalgazi", "Yeşilyurt", "Darende", "Arapgir", "Arguvan", "Akçadağ", "Doğanşehir", "Doğanyol", "Hekimhan", "Kale", "Kuluncak", "Pütürge", "Yazıhan"],
    "Manisa": ["Yunusemre", "Şehzadeler", "Akhisar", "Turgutlu", "Salihli", "Alaşehir", "Soma", "Demirci", "Kula", "Saruhanlı", "Ahmetli", "Gölmarmara", "Gördes", "Kırkağaç", "Köprübaşı", "Sarigöl", "Selendi", "Sındırgı"],
    "Mardin": ["Artuklu", "Kızıltepe", "Midyat", "Nusaybin", "Derik", "Mazıdağı", "Dargeçit", "Savur", "Ömerli", "Yeşilli"],
    "Mersin": ["Akdeniz", "Mezitli", "Toroslar", "Yenişehir", "Tarsus", "Erdemli", "Silifke", "Anamur", "Aydıncık", "Bozyazı", "Çamlıyayla", "Gülnar", "Mut"],
    "Muğla": ["Menteşe", "Bodrum", "Fethiye", "Marmaris", "Milas", "Datça", "Dalaman", "Kavaklıdere", "Köyceğiz", "Ortaca", "Ula", "Yatağan"],
    "Muş": ["Merkez", "Bulanık", "Malazgirt", "Varto", "Hasköy", "Korkut"],
    "Nevşehir": ["Merkez", "Ürgüp", "Avanos", "Göreme", "Derinkuyu", "Gülşehir", "Hacıbektaş", "Kozaklı"],
    "Niğde": ["Merkez", "Bor", "Çiftlik", "Ulukışla", "Altunhisar", "Çamardı"],
    "Ordu": ["Altınordu", "Ünye", "Fatsa", "Perşembe", "Gölköy", "Korgan", "Kumru", "Mesudiye", "Çamaş", "Çatalpınar", "Çaybaşı", "İkizce", "Kabataş", "Kabadüz", "Ulubey"],
    "Osmaniye": ["Merkez", "Kadirli", "Düziçi", "Bahçe", "Hasanbeyli", "Sumbas", "Toprakkale"],
    "Rize": ["Merkez", "Ardeşen", "Çayeli", "Pazar", "Fındıklı", "Güneysu", "Hemşin", "İkizdere", "İyidere", "Kalkandere"],
    "Sakarya": ["Adapazarı", "Hendek", "Akyazı", "Geyve", "Pamukova", "Sapanca", "Karasu", "Ferizli", "Kaynarca", "Kocaali", "Pamukova", "Söğütlü", "Taraklı"],
    "Samsun": ["İlkadım", "Atakum", "Canik", "Tekkeköy", "Bafra", "Çarşamba", "Terme", "Vezirköprü", "Havza", "Alaçam", "Asarcık", "Ayvacık", "Kavak", "Ladik", "Ondokuzmayıs", "Salıpazarı", "Yakakent"],
    "Siirt": ["Merkez", "Baykan", "Eruh", "Kurtalan", "Pervari", "Şirvan", "Tillo"],
    "Sinop": ["Merkez", "Boyabat", "Gerze", "Ayancık", "Dikmen", "Durağan", "Erfelek", "Saraydüzü", "Türkeli"],
    "Sivas": ["Merkez", "Şarkışla", "Yıldızeli", "Suşehri", "Hafik", "Akıncılar", "Altınyayla", "Divriği", "Doğanşar", "Gemerek", "Gölova", "Gürün", "Kangal", "Koyulhisar", "Ulaş", "Zara"],
    "Şanlıurfa": ["Haliliye", "Eyyübiye", "Karaköprü", "Siverek", "Viranşehir", "Suruç", "Birecik", "Akcakale", "Bozova", "Ceylanpınar", "Halfeti", "Harran", "Hilvan"],
    "Şırnak": ["Merkez", "Cizre", "Silopi", "İdil", "Beytüşşebap", "Güçlükonak", "Uludere"],
    "Tekirdağ": ["Süleymanpaşa", "Çorlu", "Ergene", "Kapaklı", "Malkara", "Saray", "Şarköy", "Hayrabolu", "Marmaraereğlisi", "Muratlı"],
    "Tokat": ["Merkez", "Turhal", "Reşadiye", "Zile", "Niksar", "Erbaa", "Artova", "Başçiftlik", "Erbaa", "Pazar", "Sulusaray", "Yeşilyurt"],
    "Trabzon": ["Ortahisar", "Akçaabat", "Araklı", "Arsin", "Beşikdüzü", "Çarşıbaşı", "Çaykara", "Dernekpazarı", "Düzköy", "Hayrat", "Köprübaşı", "Maçka", "Of", "Şalpazarı", "Sürmene", "Tonya", "Vakfıkebir", "Yomra"],
    "Tunceli": ["Merkez", "Çemişgezek", "Hozat", "Mazgirt", "Nazımiye", "Ovacık", "Pertek", "Pülümür"],
    "Uşak": ["Merkez", "Banaz", "Eşme", "Karahallı", "Sivaslı", "Ulubey"],
    "Van": ["İpekyolu", "Tuşba", "Erciş", "Başkale", "Çaldıran", "Çatak", "Edremit", "Gevaş", "Gürpınar", "Muradiye", "Özalp", "Saray"],
    "Yalova": ["Merkez", "Altınova", "Armutlu", "Çınarcık", "Çiftlikköy", "Termal"],
    "Yozgat": ["Merkez", "Sorgun", "Akdağmadeni", "Boğazlıyan", "Yerköy", "Çayıralan", "Çekerek", "Kadışehri", "Saraykent", "Şefaatli", "Yerköy", "Yenifakılı"],
    "Zonguldak": ["Merkez", "Çaycuma", "Devrek", "Kozlu", "Ereğli", "Alaplı", "Gökçebey"],
  };

  /// Tüm illeri alfabetik sırayla getir (deduplicated keys)
  static List<String> get allCities {
    final cities = deduplicateValues(citiesWithDistricts.keys.toList())..sort();
    return cities;
  }

  static List<String> deduplicateValues(List<String> values) {
    final seen = <String>{};
    final result = <String>[];
    for (final value in values) {
      final trimmed = value.trim();
      if (trimmed.isEmpty || seen.contains(trimmed)) continue;
      seen.add(trimmed);
      result.add(trimmed);
    }
    return result;
  }

  static String foldForCompare(String input) {
    return input
        .trim()
        .replaceAll('İ', 'i')
        .replaceAll('I', 'i')
        .replaceAll('ı', 'i')
        .replaceAll('Ş', 's')
        .replaceAll('ş', 's')
        .replaceAll('Ğ', 'g')
        .replaceAll('ğ', 'g')
        .replaceAll('Ü', 'u')
        .replaceAll('ü', 'u')
        .replaceAll('Ö', 'o')
        .replaceAll('ö', 'o')
        .replaceAll('Ç', 'c')
        .replaceAll('ç', 'c')
        .toLowerCase();
  }

  /// Maps saved aliases like "Izmir" to canonical "İzmir".
  static String? normalizeCity(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    final trimmed = raw.trim();
    if (citiesWithDistricts.containsKey(trimmed)) return trimmed;

    final folded = foldForCompare(trimmed);
    final alias = cityAliases[folded];
    if (alias != null && citiesWithDistricts.containsKey(alias)) {
      _logNormalization('city', raw, alias);
      return alias;
    }

    for (final city in citiesWithDistricts.keys) {
      if (foldForCompare(city) == folded) {
        if (city != trimmed) {
          _logNormalization('city', raw, city);
        }
        return city;
      }
    }
    return null;
  }

  /// Districts whose official name changed: accounts and older app versions
  /// still carry the old one. Same list: RENAMED_DISTRICTS in
  /// functions/src/admin/tr_provinces.ts.
  static const Map<String, Map<String, String>> renamedDistricts = {
    'Ankara': {'Kazan': 'Kahramankazan'},
  };

  static String currentDistrictName(String city, String district) {
    final folded = foldForCompare(district);
    for (final MapEntry(:key, :value)
        in (renamedDistricts[city] ?? const <String, String>{}).entries) {
      if (foldForCompare(key) == folded) return value;
    }
    return district;
  }

  static String? normalizeDistrict(String? city, String? raw) {
    final canonicalCity = normalizeCity(city);
    if (canonicalCity == null || raw == null || raw.trim().isEmpty) return null;

    final districts = districtsForCity(canonicalCity);
    final trimmed = raw.trim();
    if (districts.contains(trimmed)) return trimmed;

    final folded = foldForCompare(currentDistrictName(canonicalCity, trimmed));
    for (final district in districts) {
      if (foldForCompare(district) == folded) {
        if (district != trimmed) {
          _logNormalization('district', raw, district, city: canonicalCity);
        }
        return district;
      }
    }
    return null;
  }

  static ({String? city, String? district}) normalizeLocationPair({
    String? city,
    String? district,
  }) {
    final normalizedCity = normalizeCity(city);
    final normalizedDistrict = normalizeDistrict(normalizedCity, district);
    return (city: normalizedCity, district: normalizedDistrict);
  }

  static List<String> districtsForCity(String? city) {
    final canonicalCity = normalizeCity(city);
    if (canonicalCity == null) return const [];
    return deduplicateValues(citiesWithDistricts[canonicalCity] ?? const []);
  }

  /// Belirli bir ilin ilçelerini getir (deduplicated)
  static List<String>? getDistricts(String city) {
    final districts = districtsForCity(city);
    return districts.isEmpty ? null : districts;
  }

  static void _logNormalization(
    String kind,
    String raw,
    String canonical, {
    String? city,
  }) {
    if (!kDebugMode) return;
    debugPrint(
      '[TurkishCities] normalize-$kind raw="$raw" canonical="$canonical"'
      '${city != null ? ' city="$city"' : ''}',
    );
  }

  /// Şehir arama (filtreleme için)
  static List<String> searchCities(String query) {
    if (query.isEmpty) return allCities;
    final lowerQuery = query.toLowerCase();
    return allCities
        .where((city) => city.toLowerCase().contains(lowerQuery))
        .toList();
  }

  /// İlçe arama (filtreleme için)
  static List<String> searchDistricts(String city, String query) {
    final districts = getDistricts(city);
    if (districts == null || query.isEmpty) return districts ?? [];
    final lowerQuery = query.toLowerCase();
    return districts
        .where((district) => district.toLowerCase().contains(lowerQuery))
        .toList();
  }
}

