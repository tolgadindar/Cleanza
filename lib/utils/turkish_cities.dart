/// Türkiye'nin 81 ili ve ilçeleri
/// Verimli adres seçimi için kullanılır
class TurkishCities {
  static const Map<String, List<String>> citiesWithDistricts = {
    "Adana": ["Seyhan", "Çukurova", "Yüreğir", "Sarıçam", "Kozan", "Ceyhan", "İmamoğlu", "Karataş", "Karaisalı", "Pozantı", "Feke", "Tufanbeyli", "Saimbeyli", "Aladağ"],
    "Adıyaman": ["Merkez", "Kahta", "Besni", "Gölbaşı", "Gerger", "Sincik", "Çelikhan", "Tut", "Samsat"],
    "Afyonkarahisar": ["Merkez", "Sandıklı", "Dinar", "Bolvadin", "Sinanpaşa", "Emirdağ", "Çay", "Şuhut", "Başmakçı", "Bayat", "Dazkırı", "Evciler", "Hocalar", "İhsaniye", "İscehisar", "Kızılören", "Sultandağı"],
    "Ağrı": ["Merkez", "Patnos", "Doğubayazıt", "Diyadin", "Eleşkirt", "Hamur", "Tutak", "Taşlıçay"],
    "Amasya": ["Merkez", "Merzifon", "Suluova", "Taşova", "Gümüşhacıköy", "Hamamözü", "Göynücek"],
    "Ankara": ["Çankaya", "Keçiören", "Yenimahalle", "Mamak", "Etimesgut", "Sincan", "Altındağ", "Pursaklar", "Gölbaşı", "Polatlı", "Akyurt", "Beypazarı", "Çamlıdere", "Çubuk", "Elmadağ", "Güdül", "Haymana", "Kalecik", "Kızılcahamam", "Nallıhan", "Şereflikoçhisar"],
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
    "İstanbul": ["Kadıköy", "Beşiktaş", "Şişli", "Fatih", "Üsküdar", "Maltepe", "Bakırköy", "Kartal", "Pendik", "Ümraniye", "Beyoğlu", "Sarıyer", "Zeytinburnu", "Kağıthane", "Ataşehir", "Avcılar", "Bağcılar", "Bahçelievler", "Bayrampaşa", "Beykoz", "Beylikdüzü", "Büyükçekmece", "Çatalca", "Çekmeköy", "Esenler", "Esenyurt", "Eyüpsultan", "Gaziosmanpaşa", "Güngören", "Küçükçekmece", "Sancaktepe", "Sultangazi", "Şile", "Sultangazi", "Tuzla"],
    "İzmir": ["Bornova", "Karşıyaka", "Konak", "Buca", "Çiğli", "Gaziemir", "Bayraklı", "Bergama", "Çeşme", "Dikili", "Foça", "Karaburun", "Kemalpaşa", "Kınık", "Kiraz", "Menderes", "Menemen", "Narlıdere", "Ödemiş", "Seferihisar", "Selçuk", "Tire", "Torbalı", "Urla"],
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

  /// Tüm illeri alfabetik sırayla getir
  static List<String> get allCities => citiesWithDistricts.keys.toList()..sort();

  /// Belirli bir ilin ilçelerini getir
  static List<String>? getDistricts(String city) {
    return citiesWithDistricts[city];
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

