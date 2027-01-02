/// How a person's name is written ("Tolga Dindar") and whether it can be a real
/// first and last name. Mirror of functions/src/identity/person_name.ts; both
/// are tested with test/fixtures/person_names.json.
///
/// Spelling cannot prove who somebody is: only names that clearly are not one
/// ("P P", "asdf", a single word, digits) are refused.
class RealNameValidation {
  RealNameValidation._();

  static const realNameMessage = 'Lütfen gerçek adınızı girin.';

  /// Names whose I the vowel rule in [_lowerPlainCapitals] gets wrong.
  static const _knownSpelling = {
    'ibrahim': 'ibrahim',
    'ismail': 'ismail',
    'ilhan': 'ilhan',
    'ihsan': 'ihsan',
    'irfan': 'irfan',
    'inan': 'inan',
    'ilyas': 'ilyas',
    'isa': 'isa',
    'ishak': 'ishak',
    'inci': 'inci',
    'ilker': 'ilker',
    'ilkay': 'ilkay',
    'ilknur': 'ilknur',
    'ipek': 'ipek',
    'irem': 'irem',
    'idris': 'idris',
    'iskender': 'iskender',
    'izzet': 'izzet',
    'ince': 'ince',
    'ali': 'ali',
    'fatih': 'fatih',
    'salih': 'salih',
    'salim': 'salim',
    'halil': 'halil',
    'halim': 'halim',
    'vahit': 'vahit',
    'cahit': 'cahit',
    'sait': 'sait',
    'nadir': 'nadir',
    'kadir': 'kadir',
    'bahri': 'bahri',
    'fahri': 'fahri',
    'naci': 'naci',
    'nuri': 'nuri',
    'suphi': 'suphi',
    'lutfi': 'lutfi',
    'galip': 'galip',
    'talip': 'talip',
    'yasin': 'yasin',
    'tahir': 'tahir',
    'akif': 'akif',
    'arif': 'arif',
    'hamit': 'hamit',
    'hamdi': 'hamdi',
    'mahir': 'mahir',
    'sabri': 'sabri',
    'sakir': 'sakir',
    'sami': 'sami',
    'latif': 'latif',
    'nazif': 'nazif',
    'kamil': 'kamil',
    'adil': 'adil',
    'vasfi': 'vasfi',
    'tulin': 'tulin',
    'hanife': 'hanife',
    'hatice': 'hatice',
    'habibe': 'habibe',
    'fadime': 'fadime',
    'raziye': 'raziye',
    'safiye': 'safiye',
    'saniye': 'saniye',
    'naciye': 'naciye',
    'gani': 'gani',
    'baki': 'baki',
    'cavit': 'cavit',
    'rasit': 'rasit',
    'rasim': 'rasim',
    'sinan': 'sinan',
    'cihan': 'cihan',
    'cihat': 'cihat',
    'bilal': 'bilal',
    'nihat': 'nihat',
    'nihal': 'nihal',
    'ziya': 'ziya',
    'mithat': 'mithat',
    'hilal': 'hilal',
    'didar': 'didar',
    'dindar': 'dindar',
    'dilan': 'dilan',
    'dilara': 'dilara',
    'mirac': 'mirac',
    'simay': 'simay',
    'binali': 'binali',
    'haci': 'hacı',
    'yunis': 'yunis',
    'nusin': 'nusin',
    'kiraz': 'kiraz',
    'kiraci': 'kiracı',
    'yigit': 'yigit',
  };

  static const _notAName = {
    'test',
    'deneme',
    'demo',
    'ornek',
    'asd',
    'asdf',
    'asdasd',
    'qwe',
    'qwer',
    'qwerty',
    'zxc',
    'zxcv',
    'abc',
    'abcd',
    'isim',
    'isimsiz',
    'soyisim',
    'soyad',
    'soyadi',
    'adsoyad',
    'anonim',
    'musteri',
    'kullanici',
    'kullanicisi',
    'admin',
    'user',
    'null',
    'none',
    'undefined',
    'yok',
    'bilinmiyor',
    'google',
    'cleanza',
  };

  /// Fine as a surname ("Ahmet Usta"), never a first name.
  static const _notAFirstName = {'ad', 'adi', 'usta', 'bay', 'bayan'};

  static final _businessWord = RegExp(
    r'(^|[ .])(ltd|sti|a\.?s|tic|san|insaat|yapi|elektrik|klima|tesisat|mobilya|hizmetleri|hizmet|temizlik|dekorasyon|muhendislik|ticaret|sanayi|limited|sirketi|anonim sirketi|teknik|servis|aydinlatma|market|magazasi|nakliyat|grup|group)(?=$|[ .])',
  );

  /// Letter-like signs outside the regular blocks: "ℰ", "ℯ", "ℕ".
  static const _letterlike = 'ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ';
  static const _letterlikePlain = 'CgHHHhIILlNPQRRRZZBCeEFMo';

  /// Small capitals, read as capitals so that "ɪ" gets the same I rule as "I".
  static const _smallCapitals = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘ\x00ʀꜱᴛᴜᴠᴡ\x00ʏᴢ';

  /// First code point, last code point, and the code the run starts with.
  static const _styledRuns = [
    (0xff21, 0xff3a, 65), (0xff41, 0xff5a, 97), // full width
    (0x24b6, 0x24cf, 65), (0x24d0, 0x24e9, 97), // circled
    (0x1f130, 0x1f149, 65), // squared
    (0x1f150, 0x1f169, 65), (0x1f170, 0x1f189, 65), // filled
  ];

  /// Base letter and combining mark -> the Turkish letter.
  static const _composed = {
    'C\u0327': 'Ç',
    'c\u0327': 'ç',
    'G\u0306': 'Ğ',
    'g\u0306': 'ğ',
    'I\u0307': 'İ',
    'O\u0308': 'Ö',
    'o\u0308': 'ö',
    'S\u0327': 'Ş',
    's\u0327': 'ş',
    'U\u0308': 'Ü',
    'u\u0308': 'ü',
  };

  static int _plainLetter(int code) {
    if (code < 0x0250) return code;
    // Mathematical alphabets: A-Z and a-z, 13 styles one after the other.
    if (code >= 0x1d400 && code <= 0x1d6a3) {
      final at = (code - 0x1d400) % 52;
      return at < 26 ? 65 + at : 71 + at;
    }
    if (code == 0x1d6a4) return 0x131; // ı
    for (final (first, last, start) in _styledRuns) {
      if (code >= first && code <= last) return start + code - first;
    }
    final char = String.fromCharCode(code);
    final small = _smallCapitals.indexOf(char);
    if (small >= 0) return 65 + small;
    final sign = _letterlike.indexOf(char);
    return sign >= 0 ? _letterlikePlain.codeUnitAt(sign) : code;
  }

  /// Names typed with decorated letters ("𝓔𝓝𝓔𝓢", "Ⓔⓝⓔⓢ", "ᴇɴᴇꜱ", struck
  /// through) in ordinary ones. Ordinary text, other alphabets and emoji come
  /// back as they are.
  static String plainLetters(String raw) {
    final cleaned = raw
        .replaceAll(RegExp('[\u0332-\u0338\u200b\u2060\ufeff]'), '')
        .replaceAllMapped(
          RegExp('([\u{1f130}-\u{1f189}])\ufe0f', unicode: true),
          (m) => m[1]!,
        );
    return String.fromCharCodes(
      cleaned.runes.map(_plainLetter),
    ).replaceAllMapped(
      RegExp('[CcGgIOoSsUu][\u0306-\u0308\u0327]'),
      (m) => _composed[m[0]] ?? m[0]!,
    );
  }

  /// "tolga DİNDAR" -> "Tolga Dindar". Firm names, e-mails and anything with
  /// digits only lose decorated letters.
  static String tidy(String raw) {
    final plain = plainLetters(raw);
    final text = plain.trim();
    final formattable =
        text.isNotEmpty &&
        text.length <= 80 &&
        RegExp(r"^[\p{L}\p{M}\s.'’‘`´-]+$", unicode: true).hasMatch(text) &&
        !_businessWord.hasMatch(_plain(text));
    return formattable ? format(text) : plain;
  }

  static String format(String raw) {
    final text = plainLetters(
      raw,
    ).replaceAll(RegExp('[’‘`´]'), "'").trim().replaceAll(RegExp(r'\s+'), ' ');
    // Someone who typed İ, Ş or Ğ has a Turkish keyboard, so their I is an ı.
    final turkishKeyboard = RegExp('[İŞĞ]').hasMatch(text);
    return text.splitMapJoin(
      RegExp(r"[-'. ]"),
      onNonMatch: (word) => _formatWord(word, turkishKeyboard),
    );
  }

  static String? validateFirstName(String? value) => _validateNamePart(
    plainLetters(value ?? '').trim(),
    emptyMessage: 'Ad zorunludur.',
  );

  static String? validateLastName(String? value) => _validateNamePart(
    plainLetters(value ?? '').trim(),
    emptyMessage: 'Soyad zorunludur.',
  );

  static String? validateProfileName(String? firstName, String? lastName) {
    return validateProfileNames(firstName: firstName, lastName: lastName);
  }

  static String? validateProfileNames({
    required String? firstName,
    required String? lastName,
  }) {
    final partError =
        validateFirstName(firstName) ?? validateLastName(lastName);
    if (partError != null) return partError;
    if (_plain(plainLetters(firstName!).trim()) ==
        _plain(plainLetters(lastName!).trim())) {
      return 'Ad ve soyad aynı olamaz.';
    }
    return looksReal('$firstName $lastName') ? null : realNameMessage;
  }

  /// For forms with one "Ad Soyad" field.
  static String? validateFullName(String? value) {
    final words = _words(value);
    if (words.isEmpty) return 'Lütfen adınızı ve soyadınızı yazın.';
    if (words.length < 2 || words.last.replaceAll('.', '').length < 2) {
      return 'Lütfen adınızı ve soyadınızı birlikte yazın.';
    }
    return looksReal(value)
        ? null
        : 'Lütfen gerçek adınızı ve soyadınızı yazın.';
  }

  /// Whether [value] can be a real first and last name.
  static bool looksReal(String? value) {
    final raw = _words(value);
    final text = raw.join(' ');
    if (raw.length < 2 ||
        text.length > 80 ||
        !RegExp(r"^[\p{L}\p{M} .'’‘`´-]+$", unicode: true).hasMatch(text)) {
      return false;
    }
    final words = [
      for (final word in raw) _plain(word).replaceAll(RegExp("[.'’‘`´-]"), ''),
    ];
    if (words.any(_notAName.contains) || _notAFirstName.contains(words.first)) {
      return false;
    }
    if (words.any(RegExp(r'(.)\1{2,}').hasMatch)) return false;
    final latin = words.where(RegExp(r'^[a-z]+$').hasMatch);
    if (latin.any(
      (w) =>
          (w.length >= 3 && !RegExp('[aeiouy]').hasMatch(w)) ||
          RegExp('[bcdfghjklmnpqrstvwxz]{6,}').hasMatch(w),
    )) {
      return false;
    }
    final full = words.where((w) => w.length >= 2);
    if (full.length < 2 || words.last.length < 2) return false;
    if (full.every(RegExp(r'^(.)\1$').hasMatch)) return false;
    return words.first != words.last;
  }

  static bool isProfileComplete({
    String? firstName,
    String? lastName,
    bool? profileCompleted,
  }) {
    if (profileCompleted == true) return true;
    return validateProfileNames(firstName: firstName, lastName: lastName) ==
        null;
  }

  static String? _validateNamePart(
    String value, {
    required String emptyMessage,
  }) {
    if (value.length < 2) return emptyMessage;
    if (value.length > 40) return realNameMessage;
    if (!RegExp(r"^[\p{L}\p{M} .'’‘`´-]+$", unicode: true).hasMatch(value)) {
      return 'Ad ve soyad yalnızca harflerden oluşmalıdır.';
    }
    return null;
  }

  static List<String> _words(String? value) => plainLetters(
    value ?? '',
  ).trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();

  static String _lower(String value) =>
      value.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase();

  static String _upper(String value) =>
      value.replaceAll('i', 'İ').replaceAll('ı', 'I').toUpperCase();

  static String _capitalise(String word) =>
      word.isEmpty ? word : _upper(word.substring(0, 1)) + word.substring(1);

  static String _formatWord(String word, bool turkishKeyboard) {
    if (word.isEmpty) return word;
    // "McDonald", "DeLuca": written on purpose.
    if (RegExp(r'^\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+$', unicode: true).hasMatch(word)) {
      return word;
    }
    final upper =
        word.length > 1 && word == _upper(word) && word != _lower(word);
    if (upper && word.contains('I')) {
      return _capitalise(_lowerPlainCapitals(word, turkishKeyboard));
    }
    // "Ismail" from a keyboard without İ.
    if (RegExp(r'^I\p{Ll}+$', unicode: true).hasMatch(word)) {
      final known = _knownSpelling['i${word.substring(1)}'];
      if (known != null) return _capitalise(known);
    }
    return _capitalise(_lower(word));
  }

  /// A word in capitals with a plain I: is it "ı" (YILMAZ) or an "i" typed on a
  /// keyboard without İ (DINDAR)? Known names, then vowel harmony, then the
  /// usual first syllables.
  static String _lowerPlainCapitals(String word, bool turkishKeyboard) {
    final known = _knownSpelling[word.replaceAll('I', 'i').toLowerCase()];
    if (known != null) return known;
    var previous = '';
    final out = StringBuffer();
    for (var i = 0; i < word.length; i++) {
      if (word[i] != 'I') {
        final lower = _lower(word[i]);
        if ('aeiouöü'.contains(lower)) previous = lower;
        out.write(lower);
        continue;
      }
      if (previous.isNotEmpty) {
        previous = 'eiöü'.contains(previous) ? 'i' : 'ı';
      } else {
        final next =
            RegExp('[AEIİOÖUÜ]').stringMatch(word.substring(i + 1)) ?? '';
        if (next.isNotEmpty && 'EİÖÜ'.contains(next)) {
          previous = 'i';
        } else {
          previous =
              turkishKeyboard || next == 'I' || RegExp('^[YKÇ]').hasMatch(word)
              ? 'ı'
              : 'i';
        }
      }
      out.write(previous);
    }
    return out.toString();
  }

  static String _plain(String value) {
    const from = 'ıçğöşüâîûáàäãéèêëíìïóòôõúùñ';
    const to = 'icgosuaiuaaaaeeeeiiioooouun';
    return _lower(value).split('').map((c) {
      final i = from.indexOf(c);
      return i < 0 ? c : to[i];
    }).join();
  }
}
