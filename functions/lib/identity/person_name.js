"use strict";
/**
 * The one place on the server that decides how a person's name is written
 * ("Tolga Dindar") and whether it can be a real first and last name. Pure.
 * Client mirror: lib/core/users/real_name_validation.dart; both are tested with
 * test/fixtures/person_names.json.
 *
 * Spelling cannot prove who somebody is: only names that clearly are not one
 * ("P P", "asdf", a single word, digits) are refused.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.NAME_FIELDS = exports.REAL_NAME_MESSAGE = void 0;
exports.plainLetters = plainLetters;
exports.formatPersonName = formatPersonName;
exports.looksLikeBusinessName = looksLikeBusinessName;
exports.personNameProblem = personNameProblem;
exports.isFormattableName = isFormattableName;
exports.tidyName = tidyName;
exports.isGuessedSpelling = isGuessedSpelling;
exports.nameFormatPatch = nameFormatPatch;
exports.effectiveName = effectiveName;
exports.REAL_NAME_MESSAGE = 'Lütfen gerçek adınızı ve soyadınızı yazın.';
/**
 * Common names whose I the vowel rule in lowerPlainCapitals gets wrong, by
 * their plain-letter spelling.
 */
const KNOWN_SPELLING = {
    ibrahim: 'ibrahim', ismail: 'ismail', ilhan: 'ilhan', ihsan: 'ihsan', irfan: 'irfan', inan: 'inan',
    ilyas: 'ilyas', isa: 'isa', ishak: 'ishak', inci: 'inci', ilker: 'ilker', ilkay: 'ilkay', ilknur: 'ilknur',
    ipek: 'ipek', irem: 'irem', idris: 'idris', iskender: 'iskender', izzet: 'izzet', ince: 'ince',
    ali: 'ali', fatih: 'fatih', salih: 'salih', salim: 'salim', halil: 'halil', halim: 'halim', vahit: 'vahit',
    cahit: 'cahit', sait: 'sait', nadir: 'nadir', kadir: 'kadir', bahri: 'bahri', fahri: 'fahri', naci: 'naci',
    nuri: 'nuri', suphi: 'suphi', lutfi: 'lutfi', galip: 'galip', talip: 'talip', yasin: 'yasin', tahir: 'tahir',
    akif: 'akif', arif: 'arif', hamit: 'hamit', hamdi: 'hamdi', mahir: 'mahir', sabri: 'sabri', sakir: 'sakir',
    sami: 'sami', latif: 'latif', nazif: 'nazif', kamil: 'kamil', adil: 'adil', vasfi: 'vasfi', tulin: 'tulin',
    hanife: 'hanife', hatice: 'hatice', habibe: 'habibe', fadime: 'fadime', raziye: 'raziye', safiye: 'safiye',
    saniye: 'saniye', naciye: 'naciye', gani: 'gani', baki: 'baki', cavit: 'cavit', rasit: 'rasit', rasim: 'rasim',
    sinan: 'sinan', cihan: 'cihan', cihat: 'cihat', bilal: 'bilal', nihat: 'nihat', nihal: 'nihal', ziya: 'ziya',
    mithat: 'mithat', hilal: 'hilal', didar: 'didar', dindar: 'dindar', dilan: 'dilan', dilara: 'dilara',
    mirac: 'mirac', simay: 'simay', binali: 'binali', haci: 'hacı', yunis: 'yunis', nusin: 'nusin', kiraz: 'kiraz', kiraci: 'kiracı', yigit: 'yigit',
};
/** Letter-like signs outside the regular blocks: "ℰ", "ℯ", "ℕ". */
const LETTERLIKE = 'ℂℊℋℌℍℎℐℑℒℓℕℙℚℛℜℝℤℨℬℭℯℰℱℳℴ';
const LETTERLIKE_PLAIN = 'CgHHHhIILlNPQRRRZZBCeEFMo';
/** Small capitals, read as capitals so that "ɪ" gets the same I rule as "I". */
const SMALL_CAPITALS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘ\0ʀꜱᴛᴜᴠᴡ\0ʏᴢ';
/** First code point, last code point, and what the run starts with. */
const STYLED_RUNS = [
    [0xff21, 0xff3a, 'A'], [0xff41, 0xff5a, 'a'], // full width
    [0x24b6, 0x24cf, 'A'], [0x24d0, 0x24e9, 'a'], // circled
    [0x1f130, 0x1f149, 'A'], [0x1f150, 0x1f169, 'A'], [0x1f170, 0x1f189, 'A'], // squared, filled
];
function plainLetter(char) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x0250)
        return char;
    // Mathematical alphabets: A-Z and a-z, 13 styles one after the other.
    if (code >= 0x1d400 && code <= 0x1d6a3) {
        const at = (code - 0x1d400) % 52;
        return String.fromCharCode(at < 26 ? 65 + at : 71 + at);
    }
    if (code === 0x1d6a4)
        return 'ı';
    for (const [first, last, start] of STYLED_RUNS) {
        if (code >= first && code <= last)
            return String.fromCharCode(start.charCodeAt(0) + code - first);
    }
    const small = SMALL_CAPITALS.indexOf(char);
    if (small >= 0)
        return String.fromCharCode(65 + small);
    const sign = LETTERLIKE.indexOf(char);
    return sign >= 0 ? LETTERLIKE_PLAIN[sign] : char;
}
/**
 * Names typed with decorated letters ("𝓔𝓝𝓔𝓢", "Ⓔⓝⓔⓢ", "ᴇɴᴇꜱ", struck through)
 * in ordinary ones, so they can be searched, read aloud and sent by SMS.
 * Ordinary text, other alphabets and emoji come back as they are. Not NFKC:
 * that would also rewrite "´" and "™", and the app has no such function.
 */
function plainLetters(raw) {
    const cleaned = raw
        .replace(/[\u0332-\u0338\u200b\u2060\ufeff]/g, '')
        .replace(/([\u{1f130}-\u{1f189}])\ufe0f/gu, '$1');
    return Array.from(cleaned)
        .map(plainLetter)
        .join('')
        .normalize('NFC');
}
function capitalise(word) {
    const [first = '', ...rest] = Array.from(word);
    return first.toLocaleUpperCase('tr') + rest.join('');
}
/**
 * A word in capitals with a plain I: is it "ı" (YILMAZ) or an "i" typed on a
 * keyboard without İ (DINDAR)? Known names first, then vowel harmony with the
 * vowel before it, then the usual first syllables. A guess where Turkish itself
 * is ambiguous, so staff see such corrections before they are applied.
 */
function lowerPlainCapitals(word, turkishKeyboard) {
    const known = KNOWN_SPELLING[word.replace(/I/g, 'i').toLowerCase()];
    if (known)
        return known;
    const chars = Array.from(word);
    let previous = '';
    return chars
        .map((char, index) => {
        if (char !== 'I') {
            const lower = char.toLocaleLowerCase('tr');
            if (/[aeiouöü]/.test(lower))
                previous = lower;
            return lower;
        }
        if (previous) {
            previous = /[eiöü]/.test(previous) ? 'i' : 'ı';
        }
        else {
            const next = chars.slice(index + 1).find((c) => /[AEIİOÖUÜ]/.test(c)) ?? '';
            if (/[EİÖÜ]/.test(next))
                previous = 'i';
            else if (turkishKeyboard || next === 'I' || /^[YKÇ]/.test(word))
                previous = 'ı';
            else
                previous = 'i';
        }
        return previous;
    })
        .join('');
}
function formatWord(word, turkishKeyboard) {
    // "McDonald", "DeLuca": written on purpose.
    if (/^\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+$/u.test(word))
        return word;
    const upper = word.length > 1 && word === word.toLocaleUpperCase('tr') && word !== word.toLocaleLowerCase('tr');
    if (upper && word.includes('I'))
        return capitalise(lowerPlainCapitals(word, turkishKeyboard));
    // "Ismail" from a keyboard without İ.
    if (/^I\p{Ll}+$/u.test(word)) {
        const known = KNOWN_SPELLING[`i${word.slice(1)}`];
        if (known)
            return capitalise(known);
    }
    return capitalise(word.toLocaleLowerCase('tr'));
}
/** "tolga DİNDAR" -> "Tolga Dindar". Applying it twice changes nothing more. */
function formatPersonName(raw) {
    const text = plainLetters(String(raw ?? '')).replace(/[’‘`´]/g, "'").trim().replace(/\s+/g, ' ');
    // Someone who typed İ, Ş or Ğ has a Turkish keyboard, so their I is an ı.
    const turkishKeyboard = /[İŞĞ]/.test(text);
    return text
        .split(' ')
        .map((word) => word
        .split(/([-'.])/)
        .map((part) => formatWord(part, turkishKeyboard))
        .join(''))
        .join(' ');
}
const NOT_A_NAME = new Set([
    'test', 'deneme', 'demo', 'ornek', 'asd', 'asdf', 'asdasd', 'qwe', 'qwer', 'qwerty', 'zxc', 'zxcv', 'abc', 'abcd',
    'isim', 'isimsiz', 'soyisim', 'soyad', 'soyadi', 'adsoyad', 'anonim', 'musteri', 'kullanici', 'kullanicisi', 'admin',
    'user', 'null', 'none', 'undefined', 'yok', 'bilinmiyor', 'google', 'cleanza',
]);
/** Fine as a surname ("Ahmet Usta"), never a first name. */
const NOT_A_FIRST_NAME = new Set(['ad', 'adi', 'usta', 'bay', 'bayan']);
const BUSINESS_WORD = /(^|[ .])(ltd|sti|a\.?s|tic|san|insaat|yapi|elektrik|klima|tesisat|mobilya|hizmetleri|hizmet|temizlik|dekorasyon|muhendislik|ticaret|sanayi|limited|sirketi|anonim sirketi|teknik|servis|aydinlatma|market|magazasi|nakliyat|grup|group)(?=$|[ .])/;
function plain(text) {
    return text
        .toLocaleLowerCase('tr')
        .replace(/ı/g, 'i')
        .normalize('NFD')
        .replace(/\p{M}/gu, '');
}
/** Firm names are left as they are: "ABC Ltd" must not become "Abc Ltd". */
function looksLikeBusinessName(raw) {
    return BUSINESS_WORD.test(plain(plainLetters(String(raw ?? '')).trim()));
}
/** Why this cannot be a real first and last name, or null when it may be one. */
function personNameProblem(raw) {
    const text = formatPersonName(raw);
    if (!text)
        return 'missing';
    if (text.length > 80 || !/^[\p{L}\p{M} .'-]+$/u.test(text))
        return 'not_letters';
    const words = text.split(' ').map((w) => plain(w).replace(/[.'-]/g, ''));
    if (words.some((w) => NOT_A_NAME.has(w)) || NOT_A_FIRST_NAME.has(words[0]))
        return 'not_a_name';
    if (words.some((w) => /(.)\1{2,}/u.test(w)))
        return 'not_a_name';
    // Latin letters only: other alphabets are not judged by their vowels.
    const latin = words.filter((w) => /^[a-z]+$/.test(w));
    if (latin.some((w) => (w.length >= 3 && !/[aeiouy]/.test(w)) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(w))) {
        return 'not_a_name';
    }
    const full = words.filter((w) => w.length >= 2);
    if (words.length < 2)
        return words[0].length < 2 ? 'not_a_name' : 'single_word';
    if (full.length === 0)
        return 'not_a_name';
    if (full.length < 2 || words[words.length - 1].length < 2)
        return 'single_word';
    if (words.some((w) => /^(.)\1$/u.test(w)) && full.every((w) => /^(.)\1$/u.test(w)))
        return 'not_a_name';
    if (words[0] === words[words.length - 1])
        return 'not_a_name';
    return null;
}
/** Text that is safe to rewrite: letters only and not a firm. */
function isFormattableName(raw) {
    const text = plainLetters(String(raw ?? '')).trim();
    return text !== '' && text.length <= 80 && /^[\p{L}\p{M}\s.'’‘`´-]+$/u.test(text) && !looksLikeBusinessName(text);
}
/** Formats a person's name; anything else (firm, e-mail, digits) only loses decorated letters. */
function tidyName(raw) {
    return isFormattableName(raw) ? formatPersonName(raw) : plainLetters(raw);
}
/** A capital I made the spelling a guess (see lowerPlainCapitals). */
function isGuessedSpelling(raw) {
    return /\p{Lu}*I\p{Lu}+|\p{Lu}+I\p{Lu}*/u.test(plainLetters(String(raw ?? '')));
}
exports.NAME_FIELDS = ['firstName', 'lastName', 'fullName', 'displayName', 'publicDisplayName'];
/** The name fields of a record that need a new spelling; empty when all are fine. */
function nameFormatPatch(data) {
    if (!data || data.isTestData === true || data.isTestAccount === true || data.nameFormatKeep === true)
        return {};
    const patch = {};
    for (const field of exports.NAME_FIELDS) {
        const value = data[field];
        if (typeof value !== 'string')
            continue;
        const tidy = tidyName(value);
        if (tidy !== value)
            patch[field] = tidy;
    }
    return patch;
}
/** The name staff and customers read for this record. */
function effectiveName(data) {
    const s = (key) => (typeof data[key] === 'string' ? data[key].trim() : '');
    if (s('firstName') && s('lastName'))
        return `${s('firstName')} ${s('lastName')}`;
    return s('displayName') || s('fullName') || s('firstName');
}
