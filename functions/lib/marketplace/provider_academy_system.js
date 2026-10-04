"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAcademyCoursesForAdmin = exports.updateAcademyCourse = exports.createAcademyCourse = exports.getProviderCompetencyEligibility = exports.revokeProviderCertification = exports.issueProviderCertification = exports.getProviderAcademyStatus = exports.submitAcademyAssessment = exports.enrollProviderInCourse = exports.getAcademyCourse = exports.listAcademyCourses = exports.ACADEMY_COURSE_CATALOG = void 0;
exports.ensureAcademyCatalog = ensureAcademyCatalog;
exports.listAcademyCoursesHandler = listAcademyCoursesHandler;
exports.getAcademyCourseHandler = getAcademyCourseHandler;
exports.enrollProviderInCourseHandler = enrollProviderInCourseHandler;
exports.submitAcademyAssessmentHandler = submitAcademyAssessmentHandler;
exports.issueCertificationInternal = issueCertificationInternal;
exports.getProviderAcademyStatusHandler = getProviderAcademyStatusHandler;
exports.issueProviderCertificationHandler = issueProviderCertificationHandler;
exports.revokeProviderCertificationHandler = revokeProviderCertificationHandler;
exports.getProviderCompetencyEligibilityHandler = getProviderCompetencyEligibilityHandler;
exports.parseModulesPayload = parseModulesPayload;
exports.parseQuestionsPayload = parseQuestionsPayload;
exports.createAcademyCourseHandler = createAcademyCourseHandler;
exports.updateAcademyCourseHandler = updateAcademyCourseHandler;
exports.listAcademyCoursesForAdminHandler = listAcademyCoursesForAdminHandler;
/**
 * Phase 15 — Cleanza Academy courses, assessments, certifications.
 */
const crypto_1 = require("crypto");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const admin_control_center_1 = require("../admin/admin_control_center");
const staff_permissions_1 = require("../admin/staff_permissions");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const provider_trust_system_1 = require("./provider_trust_system");
const app_check_policy_1 = require("../security/app_check_policy");
const db = () => (0, admin_sdk_1.adminFirestore)();
const MAX_QUERY = 50;
const DEFAULT_PASS_SCORE = 70;
const DEFAULT_ATTEMPT_LIMIT = 3;
const COOLDOWN_HOURS = 24;
exports.ACADEMY_COURSE_CATALOG = [
    {
        courseId: 'academy_cleanza_system',
        title: 'Cleanza çalışma sistemi',
        description: 'Platform kuralları ve iş akışı.',
        mandatory: true,
        passingScore: 70,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: [],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Temel akış',
                lessonCount: 3,
                content: 'Cleanza, müşteriler ile kendi nam ve hesabına hizmet sunan bağımsız hizmet sağlayıcıları buluşturan bir dijital platformdur. Usta, Cleanza\'nın çalışanı, temsilcisi veya ortağı değildir; kendi vergi, sigorta ve iş güvenliği yükümlülüklerinden kendisi sorumludur.\n\n'
                    + 'İş akışı sırasıyla şöyle işler: müşteri talep oluşturur, gerekiyorsa keşif yapılır, usta teklif verir, müşteri teklifi onaylar ve ödeme yapar, iş emri oluşur, usta işi tamamlar ve son olarak müşteri OTP ile teslimi onaylar. Her aşama sistemde kayıt altına alınır.\n\n'
                    + 'Platform üzerinden tanışılan bir müşteriyle işi veya ödemeyi sistem dışına taşımak (kayıt dışı iş, komisyonu dolanma) kesinlikle yasaktır ve hesap askıya alınmasına yol açabilir. Onaylanan kapsam dışında ücret veya süre doğuran işler, ancak Değişiklik Emri ile müşteri onayı alındıktan sonra yapılabilir.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'İş kapanışı kim tarafından doğrulanır?', type: 'multiple_choice', options: ['Müşteri OTP', 'Usta', 'Destek'], correctIndex: 0, topicGroup: 'kapanış' },
            { questionId: 'q2', prompt: 'Teklif kabulü yasal onaydan sonra otomatik iş başlatır.', type: 'true_false', correctBool: false, topicGroup: 'yasal' },
        ],
    },
    {
        courseId: 'academy_customer_comm',
        title: 'Müşteri iletişimi',
        description: 'Profesyonel iletişim standartları.',
        mandatory: true,
        passingScore: 70,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: ['academy_cleanza_system'],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'İletişim',
                lessonCount: 2,
                content: 'Müşteriyle iletişim yalnızca uygulama içi mesajlaşma ve gerektiğinde platformun sağladığı arama kanalları üzerinden yürütülür. Kişisel telefon numarası, sosyal medya hesabı veya kayıt dışı iletişim bilgisi paylaşılamaz.\n\n'
                    + 'Mesajlar; net, saygılı ve profesyonel bir dille yazılır. Gecikme, ek iş ihtiyacı veya kapsam değişikliği gibi durumlar mümkün olan en kısa sürede müşteriye bildirilir — sürpriz bir gecikme veya ek ücret müşteri güvenini zedeler ve şikâyete yol açar.\n\n'
                    + 'Anlaşmazlık, tehdit, taciz veya uygunsuz bir talep durumunda usta kendi başına karşılık vermek yerine "Sorun Bildir" kanalını kullanmalı; platform bu tür durumları insan incelemesiyle değerlendirir.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'Müşteri telefonu paylaşılmalı mı?', type: 'true_false', correctBool: false, topicGroup: 'gizlilik' },
        ],
    },
    {
        courseId: 'academy_evidence',
        title: 'İş öncesi ve sonrası kanıt',
        description: 'Fotoğraf ve kanıt kuralları.',
        mandatory: true,
        passingScore: 75,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: ['academy_cleanza_system'],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Kanıt',
                lessonCount: 2,
                content: 'İş öncesi ve iş sonrası fotoğraf/video kanıtı, sistemde zorunlu bir adımdır. İş öncesi kanıt, mevcut durumu (varsa hasar, eksik, ilgili alan) belgeler; iş sonrası kanıt yapılan işin tamamlandığını gösterir.\n\n'
                    + 'Kanıtlar net, tarihli ve ilgili alanı/işi gerçeğe uygun yansıtacak şekilde yüklenmelidir. Yanlış, eksik veya başka bir işe ait kanıt yüklemek sahte kanıt oluşturma sayılır ve yaptırım gerektirir.\n\n'
                    + 'Bir uyuşmazlık (düzeltme talebi, hasar iddiası, olay bildirimi) çıktığında bu kanıtlar incelemenin temel dayanağıdır — eksik kanıt, ustanın kendi lehine olan durumları bile ispatlamasını zorlaştırır.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'İş öncesi fotoğraf zorunlu mudur?', type: 'true_false', correctBool: true, topicGroup: 'kanıt' },
        ],
    },
    {
        courseId: 'academy_otp_closure',
        title: 'İş kapanışı ve OTP',
        description: 'OTP ile güvenli kapanış.',
        mandatory: true,
        passingScore: 80,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: ['academy_evidence'],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'OTP',
                lessonCount: 2,
                content: 'Usta "Bitirdim" bildirimi yaptığında iş otomatik olarak kabul edilmiş sayılmaz. Müşteri, kanıtları ve yapılan işi inceleme hakkına sahiptir; eksiklik varsa düzeltme talep edebilir.\n\n'
                    + 'İş, ancak müşterinin kendisine gönderilen tek kullanımlık OTP kodunu ustaya iletmesi ve ustanın bu kodu sistemde onaylamasıyla resmen kapanır. OTP kodu asla usta tarafından müşteri adına girilemez veya müşteriden zorla talep edilemez.\n\n'
                    + 'OTP onayı, müşterinin teslimi kabul ettiğini kayıt altına alır ve hakediş sürecini başlatır; ancak bu onay, kanundan doğan ayıplı hizmet ve tüketici haklarını ortadan kaldırmaz.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'OTP müşteri tarafından girilir.', type: 'true_false', correctBool: true, topicGroup: 'otp' },
        ],
    },
    {
        courseId: 'academy_reschedule',
        title: 'İptal, gecikme ve yeniden planlama',
        description: 'Zaman yönetimi kuralları.',
        mandatory: true,
        passingScore: 70,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: [],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Planlama',
                lessonCount: 2,
                content: 'Planlanan saatte gecikme yaşanacaksa müşteri, gecikme fark edilir edilmez uygulama içi mesajla bilgilendirilmelidir. Habersiz gecikme veya gelmeme, müşteri güvenini zedeler ve yaptırıma yol açabilir.\n\n'
                    + 'İptal ve yeniden planlama talepleri sistem üzerinden yapılır; sözlü veya mesajla anlaşılan bir tarih değişikliği, ilgili kayıt güncellenmeden resmi sayılmaz.\n\n'
                    + 'Usta kaynaklı tekrarlayan iptal/gecikmeler, güven puanını ve gelecekteki iş görünürlüğünü olumsuz etkiler; bu nedenle planlama değişiklikleri erken ve açık şekilde iletilmelidir.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'Gecikme durumunda müşteri bilgilendirilmeli mi?', type: 'true_false', correctBool: true, topicGroup: 'planlama' },
        ],
    },
    {
        courseId: 'academy_privacy',
        title: 'Güvenlik ve müşteri mahremiyeti',
        description: 'Mahremiyet ve güvenlik.',
        mandatory: true,
        passingScore: 80,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: [],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Mahremiyet',
                lessonCount: 2,
                content: 'Tam adres ve müşteri iletişim bilgileri yalnızca atanmış işin yürütülmesi amacıyla kullanılabilir. Bu bilgiler kopyalanamaz, not alınıp başka işlerde kullanılamaz, üçüncü kişiye aktarılamaz ve iş sona erdikten sonra erişilmeye çalışılamaz.\n\n'
                    + 'Saha çalışması sırasında görülen kişisel eşyalar, aile bireyleri veya güvenlik sistemleri hakkında bilgi paylaşılamaz, fotoğraflanamaz ya da kaydedilemez — kanıt yükleme yalnızca işin kendisiyle ilgili alanları kapsar.\n\n'
                    + 'Kişisel veriler yalnızca hizmetin yürütülmesi, güvenlik ve uyuşmazlık incelemesi amacıyla işlenir; bu ilke Cleanza\'nın güvenlik ve yaptırım politikasının temelini oluşturur.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'Müşteri adresi dışarıda paylaşılabilir.', type: 'true_false', correctBool: false, topicGroup: 'gizlilik' },
        ],
    },
    {
        courseId: 'academy_incident',
        title: 'Hasar ve olay bildirimi',
        description: 'Olay raporlama.',
        mandatory: true,
        passingScore: 75,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: [],
        applicableCategories: ['Genel'],
        applicableLevels: ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Olay',
                lessonCount: 2,
                content: 'İş sırasında bir hasar, yaralanma, kayıp/hırsızlık şüphesi, tehdit veya beklenmedik bir durum yaşanırsa usta bunu fark eder etmez uygulama içinden "Olay Bildirimi" ile kaydetmelidir. Olayı saklamak veya kendi başına çözmeye çalışmak, sonradan ortaya çıktığında ustanın aleyhine değerlendirilir.\n\n'
                    + 'Bildirimde olay türü, açıklama ve varsa kanıtlar (fotoğraf/video) eklenir. İnceleme sırasında hakediş bekletme veya görev erişimini sınırlandırma gibi geçici tedbirler uygulanabilir — bu bir suçlama değil, standart bir güvenlik önlemidir.\n\n'
                    + 'Nihai karar her zaman somut kayıtların incelenmesi ve ilgili kullanıcıya açıklama hakkı verilmesinden sonra, insan incelemesiyle verilir.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'Hasar durumunda olay kaydı açılmalı mı?', type: 'true_false', correctBool: true, topicGroup: 'olay' },
        ],
    },
    {
        courseId: 'academy_category_standards',
        title: 'Kategoriye özel mesleki standartlar',
        description: 'Kategori yetkinlik standartları.',
        mandatory: false,
        passingScore: 75,
        attemptLimit: 3,
        validityDays: 365,
        prerequisiteCourseIds: ['academy_cleanza_system'],
        applicableCategories: ['Elektrik', 'Temizlik'],
        applicableLevels: ['kademe_2', 'kademe_3'],
        modules: [{
                moduleId: 'm1',
                title: 'Standartlar',
                lessonCount: 3,
                content: 'Bazı kategoriler (ör. elektrik, tesisat, ilaçlama) mesleki yeterlilik belgesi, ruhsat veya sertifika gerektirir. Bu belgelerin güncel ve doğru olduğunu beyan etmek ustanın sorumluluğundadır; süresi dolan veya yanlış olduğu belirlenen belge, ilgili kategori yetkisinin askıya alınmasına yol açar.\n\n'
                    + 'Kategoriye özel iş güvenliği kuralları (ör. elektrikte kaçak akım kontrolü, kimyasal ürünlerde kişisel koruyucu ekipman) her işte eksiksiz uygulanmalıdır.\n\n'
                    + 'Kategori standartlarına aykırı bir uygulama tespit edildiğinde, bu durum bir olay bildirimi ve gerekiyorsa yaptırım süreci başlatabilir.',
            }],
        questions: [
            { questionId: 'q1', prompt: 'Kategori standartlarına uyum zorunludur.', type: 'true_false', correctBool: true, topicGroup: 'standart' },
        ],
    },
];
function text(value) {
    return String(value ?? '').trim();
}
function correlationId() {
    return `ac_${(0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 16)}`;
}
function requestEnvironment(request) {
    const fromRequest = text(request.data?.environment);
    if (fromRequest === 'live' || fromRequest === 'sandbox')
        return fromRequest;
    if (text(request.data?.testRunId))
        return 'sandbox';
    return 'sandbox';
}
function shuffleQuestions(questions, seed) {
    const arr = [...questions];
    let h = 0;
    for (let i = 0; i < seed.length; i++)
        h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    for (let i = arr.length - 1; i > 0; i--) {
        h = (h * 1664525 + 1013904223) >>> 0;
        const j = h % (i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
function gradeAnswers(course, answers) {
    const answerMap = new Map(answers.map((a) => [text(a.questionId), a]));
    let correct = 0;
    const weak = new Set();
    for (const q of course.questions) {
        const ans = answerMap.get(q.questionId);
        let ok = false;
        if (q.type === 'multiple_choice') {
            ok = Number(ans?.selectedIndex) === q.correctIndex;
        }
        else if (q.type === 'true_false' || q.type === 'scenario') {
            ok = ans?.value === q.correctBool;
        }
        if (ok)
            correct += 1;
        else
            weak.add(q.topicGroup);
    }
    const score = course.questions.length > 0
        ? Math.round((correct / course.questions.length) * 100)
        : 0;
    return {
        score,
        passed: score >= course.passingScore,
        weakTopics: [...weak],
    };
}
async function ensureAcademyCatalog(environment, testRunId) {
    for (const course of exports.ACADEMY_COURSE_CATALOG) {
        const ref = db().collection('academy_courses').doc(course.courseId);
        const snap = await ref.get();
        // Admin-edited courses (source: 'admin') are never touched here — the
        // seed only ever creates or refreshes its own seed-sourced docs. A
        // pre-existing doc with no 'source' field is legacy seed data from
        // before this field existed, so it's still refreshed (this is what
        // picks up new/edited static catalog content like module text on an
        // already-seeded environment).
        if (snap.exists && snap.data()?.source === 'admin')
            continue;
        await ref.set({
            courseId: course.courseId,
            title: course.title,
            description: course.description,
            mandatory: course.mandatory,
            passingScore: course.passingScore,
            attemptLimit: course.attemptLimit,
            validityDays: course.validityDays,
            prerequisiteCourseIds: course.prerequisiteCourseIds,
            applicableCategories: course.applicableCategories,
            applicableLevels: course.applicableLevels,
            modules: course.modules,
            questionCount: course.questions.length,
            isActive: true,
            source: 'seed',
            environment,
            isTestData: environment === 'sandbox',
            testRunId: text(testRunId) || null,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            ...(snap.exists ? {} : { createdAt: firestore_1.FieldValue.serverTimestamp() }),
        }, { merge: true });
        const keyRef = db().collection('academy_assessment_keys').doc(course.courseId);
        await keyRef.set({
            courseId: course.courseId,
            questions: course.questions,
            environment,
            isTestData: environment === 'sandbox',
            testRunId: text(testRunId) || null,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        for (const mod of course.modules) {
            await db().collection('academy_modules').doc(`${course.courseId}_${mod.moduleId}`).set({
                moduleId: mod.moduleId,
                courseId: course.courseId,
                title: mod.title,
                lessonCount: mod.lessonCount,
                environment,
                isTestData: environment === 'sandbox',
                testRunId: text(testRunId) || null,
            }, { merge: true });
        }
    }
}
function courseDefFromDocs(courseDoc, questions) {
    return {
        courseId: text(courseDoc.courseId),
        title: text(courseDoc.title),
        description: text(courseDoc.description),
        mandatory: courseDoc.mandatory === true,
        passingScore: Number(courseDoc.passingScore ?? DEFAULT_PASS_SCORE),
        attemptLimit: Number(courseDoc.attemptLimit ?? DEFAULT_ATTEMPT_LIMIT),
        validityDays: Number(courseDoc.validityDays ?? 365),
        prerequisiteCourseIds: Array.isArray(courseDoc.prerequisiteCourseIds)
            ? courseDoc.prerequisiteCourseIds
            : [],
        applicableCategories: Array.isArray(courseDoc.applicableCategories)
            ? courseDoc.applicableCategories
            : ['Genel'],
        applicableLevels: Array.isArray(courseDoc.applicableLevels)
            ? courseDoc.applicableLevels
            : ['kademe_1', 'kademe_2', 'kademe_3'],
        modules: Array.isArray(courseDoc.modules) ? courseDoc.modules : [],
        questions,
        questionCount: Number(courseDoc.questionCount ?? questions.length),
    };
}
/**
 * Kurs tanımını Firestore'dan (academy_courses + academy_assessment_keys)
 * okur — admin panelinden eklenen/düzenlenen kurslar da buradan gelir.
 * Statik ACADEMY_COURSE_CATALOG artık yalnızca ilk seed kaynağıdır (bkz.
 * ensureAcademyCatalog); canlı okuma her zaman Firestore'a bakar.
 */
async function loadCourseDef(courseId) {
    const [courseSnap, keySnap] = await Promise.all([
        db().collection('academy_courses').doc(courseId).get(),
        db().collection('academy_assessment_keys').doc(courseId).get(),
    ]);
    if (!courseSnap.exists)
        throw new https_1.HttpsError('not-found', 'Kurs bulunamadı.');
    const courseDoc = courseSnap.data();
    if (courseDoc.isActive === false)
        throw new https_1.HttpsError('not-found', 'Kurs bulunamadı.');
    const questions = Array.isArray(keySnap.data()?.questions)
        ? keySnap.data().questions
        : [];
    return courseDefFromDocs(courseDoc, questions);
}
/** Tüm aktif kursları (soru gövdesi olmadan — listeleme için) Firestore'dan okur. */
async function loadAllCourseDefs() {
    const snap = await db().collection('academy_courses').limit(MAX_QUERY).get();
    return snap.docs
        .map((d) => d.data())
        .filter((data) => data.isActive !== false)
        .map((data) => courseDefFromDocs(data, []));
}
async function loadProvider(providerId) {
    const snap = await db().collection('users').doc(providerId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Usta bulunamadı.');
    return { id: providerId, ...snap.data() };
}
async function listAcademyCoursesHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    await ensureAcademyCatalog(environment, testRunId);
    let query = db().collection('academy_courses').limit(MAX_QUERY);
    if (environment === 'sandbox' && testRunId)
        query = query.where('testRunId', '==', testRunId);
    const snap = await query.get();
    return {
        courses: snap.docs.map((d) => {
            const data = d.data();
            return {
                courseId: d.id,
                title: data.title,
                description: data.description,
                mandatory: data.mandatory === true,
                passingScore: data.passingScore,
                attemptLimit: data.attemptLimit,
                validityDays: data.validityDays,
                prerequisiteCourseIds: data.prerequisiteCourseIds ?? [],
                modules: data.modules ?? [],
                questionCount: data.questionCount ?? 0,
            };
        }),
    };
}
async function getAcademyCourseHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const courseId = text(request.data?.courseId);
    if (!courseId)
        throw new https_1.HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    await ensureAcademyCatalog(environment, testRunId);
    const course = await loadCourseDef(courseId);
    const shuffled = shuffleQuestions(course.questions, `${uid}:${courseId}:${Date.now()}`);
    return {
        course: {
            courseId: course.courseId,
            title: course.title,
            description: course.description,
            mandatory: course.mandatory,
            passingScore: course.passingScore,
            attemptLimit: course.attemptLimit,
            validityDays: course.validityDays,
            modules: course.modules,
        },
        assessment: {
            questions: shuffled.map((q) => ({
                questionId: q.questionId,
                prompt: q.prompt,
                type: q.type,
                options: q.options ?? null,
            })),
        },
    };
}
async function enrollProviderInCourseHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId) || uid;
    const courseId = text(request.data?.courseId);
    if (!courseId)
        throw new https_1.HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    const provider = await loadProvider(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    await ensureAcademyCatalog(environment, testRunId);
    await loadCourseDef(courseId);
    const enrollId = `${providerId}_${courseId}`;
    const ref = db().collection('academy_enrollments').doc(enrollId);
    await ref.set({
        enrollmentId: enrollId,
        providerId,
        courseId,
        status: 'enrolled',
        attemptCount: 0,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: text(testRunId) || null,
        enrolledAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, enrollmentId: enrollId };
}
async function submitAcademyAssessmentHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId) || uid;
    const courseId = text(request.data?.courseId);
    const answers = Array.isArray(request.data?.answers) ? request.data.answers : [];
    if (!courseId)
        throw new https_1.HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    const provider = await loadProvider(providerId);
    (0, admin_control_center_1.assertEnvironmentIsolation)(provider, environment, testRunId);
    const course = await loadCourseDef(courseId);
    const enrollId = `${providerId}_${courseId}`;
    const enrollRef = db().collection('academy_enrollments').doc(enrollId);
    const enrollSnap = await enrollRef.get();
    const attemptCount = Number(enrollSnap.data()?.attemptCount ?? 0);
    const nextEligible = toMs(enrollSnap.data()?.nextEligibleAttemptAt);
    // Sandbox/test accounts skip the retry cooldown so QA can iterate on a failed
    // attempt immediately instead of waiting COOLDOWN_HOURS in real time; `environment`
    // is already server-verified above via assertEnvironmentIsolation, so this cannot
    // be spoofed from the client. Live behavior is unchanged.
    if (environment !== 'sandbox' && nextEligible && nextEligible > Date.now()) {
        throw new https_1.HttpsError('failed-precondition', 'Sonraki deneme için bekleme süresi devam ediyor.');
    }
    if (attemptCount >= course.attemptLimit) {
        throw new https_1.HttpsError('failed-precondition', 'Deneme hakkı tükendi.');
    }
    const result = gradeAnswers(course, answers);
    const attemptRef = db().collection('academy_attempts').doc();
    await attemptRef.set({
        attemptId: attemptRef.id,
        providerId,
        courseId,
        enrollmentId: enrollId,
        score: result.score,
        passed: result.passed,
        weakTopics: result.weakTopics,
        attemptNumber: attemptCount + 1,
        answerCount: answers.length,
        environment,
        isTestData: environment === 'sandbox',
        testRunId: text(testRunId) || null,
        submittedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    const enrollUpdate = {
        attemptCount: attemptCount + 1,
        lastScore: result.score,
        lastPassed: result.passed,
        status: result.passed ? 'completed' : 'in_progress',
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    if (!result.passed && attemptCount + 1 >= course.attemptLimit) {
        enrollUpdate.status = 'failed';
    }
    else if (!result.passed) {
        enrollUpdate.nextEligibleAttemptAt = firestore_1.Timestamp.fromDate(new Date(Date.now() + COOLDOWN_HOURS * 3600000));
    }
    await enrollRef.set(enrollUpdate, { merge: true });
    if (result.passed) {
        await issueCertificationInternal({
            providerId,
            courseId,
            score: result.score,
            environment,
            testRunId,
            source: 'assessment',
        });
        await (0, provider_trust_system_1.recordProviderTrustEventInternal)({
            providerId,
            eventType: 'academy_course_completed',
            eventKey: `academy:${courseId}:${providerId}`,
            sourceId: courseId,
            environment,
            testRunId,
        });
        await (0, provider_trust_system_1.recalculateProviderTrustInternal)(providerId, environment, testRunId, uid);
        await db().collection('provider_trust_profiles').doc(providerId).set({
            mandatoryTrainingStatus: 'complete',
            academyCompletionRate: 1,
        }, { merge: true });
    }
    return {
        passed: result.passed,
        score: result.score,
        weakTopics: result.weakTopics,
        remainingAttempts: Math.max(0, course.attemptLimit - (attemptCount + 1)),
        nextEligibleAttemptAt: enrollUpdate.nextEligibleAttemptAt ?? null,
    };
}
function toMs(value) {
    if (!value)
        return null;
    if (value instanceof firestore_1.Timestamp)
        return value.toDate().getTime();
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d.getTime();
}
async function issueCertificationInternal(params) {
    const course = await loadCourseDef(params.courseId);
    const expiresAt = firestore_1.Timestamp.fromDate(new Date(Date.now() + course.validityDays * 86400000));
    const certRef = db().collection('provider_certifications').doc();
    await certRef.set({
        certificationId: certRef.id,
        providerId: params.providerId,
        courseId: params.courseId,
        competency: params.competency ?? course.applicableCategories[0] ?? 'Genel',
        issuedAt: firestore_1.FieldValue.serverTimestamp(),
        expiresAt,
        status: 'active',
        score: params.score,
        verificationSource: params.source,
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: text(params.testRunId) || null,
    });
    await db().collection('provider_competencies').doc(`${params.providerId}_${params.courseId}`).set({
        providerId: params.providerId,
        courseId: params.courseId,
        competency: params.competency ?? course.applicableCategories[0] ?? 'Genel',
        status: 'active',
        certificationId: certRef.id,
        environment: params.environment,
        isTestData: params.environment === 'sandbox',
        testRunId: text(params.testRunId) || null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return certRef.id;
}
function deriveCourseUiAction(status, enrollment) {
    if (status === 'completed')
        return 'Tamamlandı';
    if (status === 'in_progress')
        return 'Sınava Gir';
    if (status === 'enrolled') {
        const attempts = Number(enrollment?.attemptCount ?? 0);
        return attempts > 0 ? 'Sınava Gir' : 'Devam Et';
    }
    return 'Başla';
}
function mergeCatalogCourseState(course, enrollments, certifications) {
    const enrollment = enrollments.find((e) => text(e.courseId) === course.courseId);
    const certification = certifications.find((c) => text(c.courseId) === course.courseId && text(c.status) === 'active');
    let status = 'not_started';
    if (certification || text(enrollment?.status) === 'completed') {
        status = 'completed';
    }
    else if (text(enrollment?.status) === 'in_progress') {
        status = 'in_progress';
    }
    else if (text(enrollment?.status) === 'enrolled') {
        status = 'enrolled';
    }
    else if (text(enrollment?.status) === 'failed') {
        status = 'failed';
    }
    return {
        courseId: course.courseId,
        title: course.title,
        description: course.description,
        mandatory: course.mandatory,
        passingScore: course.passingScore,
        attemptLimit: course.attemptLimit,
        validityDays: course.validityDays,
        prerequisiteCourseIds: course.prerequisiteCourseIds,
        status,
        uiAction: deriveCourseUiAction(status, enrollment),
        enrollmentId: enrollment?.id ?? null,
        certificationId: certification?.id ?? null,
        attemptCount: Number(enrollment?.attemptCount ?? 0),
        lastScore: enrollment?.lastScore ?? null,
        modules: course.modules,
        questionCount: course.questionCount ?? course.questions.length,
    };
}
async function getProviderAcademyStatusHandler(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'getProviderAcademyStatus');
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId) || uid;
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    await ensureAcademyCatalog(environment, testRunId);
    const enrollSnap = await db().collection('academy_enrollments')
        .where('providerId', '==', providerId)
        .limit(MAX_QUERY)
        .get();
    const certsSnap = await db().collection('provider_certifications')
        .where('providerId', '==', providerId)
        .limit(MAX_QUERY)
        .get();
    const allDefs = await loadAllCourseDefs();
    const mandatoryDefs = allDefs.filter((c) => c.mandatory);
    const enrollments = enrollSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const certifications = certsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const catalogCourses = mandatoryDefs.map((course) => mergeCatalogCourseState(course, enrollments, certifications));
    const optionalCourses = allDefs
        .filter((c) => !c.mandatory)
        .map((course) => mergeCatalogCourseState(course, enrollments, certifications));
    const notStartedMandatory = catalogCourses.filter((c) => text(c.status) === 'not_started');
    const completedMandatory = catalogCourses.filter((c) => text(c.status) === 'completed');
    const catalogConfigured = mandatoryDefs.length > 0;
    const allMandatoryCompleted = catalogConfigured && completedMandatory.length === mandatoryDefs.length;
    return {
        mandatory: mandatoryDefs.map((c) => ({
            courseId: c.courseId,
            title: c.title,
            description: c.description,
            mandatory: c.mandatory,
            passingScore: c.passingScore,
            attemptLimit: c.attemptLimit,
            validityDays: c.validityDays,
            prerequisiteCourseIds: c.prerequisiteCourseIds,
            modules: c.modules,
            questionCount: c.questionCount ?? c.questions.length,
        })),
        catalogCourses,
        optionalCourses,
        enrollments,
        certifications,
        summary: {
            catalogConfigured,
            allMandatoryCompleted,
            hasAvailableNotStarted: notStartedMandatory.length > 0,
            mandatoryTotal: mandatoryDefs.length,
            mandatoryCompleted: completedMandatory.length,
            mandatoryNotStarted: notStartedMandatory.length,
        },
        sections: {
            required: catalogCourses.filter((c) => text(c.status) !== 'completed'),
            inProgress: catalogCourses.filter((c) => text(c.status) === 'in_progress' || text(c.status) === 'enrolled'),
            completed: catalogCourses.filter((c) => text(c.status) === 'completed'),
            expiring: certifications.filter((c) => {
                const ms = toMs(c.expiresAt);
                return ms != null && ms < Date.now() + 30 * 86400000;
            }),
        },
    };
}
async function issueProviderCertificationHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'academy.certifications.manage');
    const providerId = text(request.data?.providerId);
    const courseId = text(request.data?.courseId);
    if (!providerId || !courseId)
        throw new https_1.HttpsError('invalid-argument', 'Usta ve kurs gerekli.');
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId) || ctx.testRunId;
    const certId = await issueCertificationInternal({
        providerId,
        courseId,
        score: Number(request.data?.score ?? 100),
        environment,
        testRunId,
        source: 'manual_staff',
        competency: text(request.data?.competency) || undefined,
    });
    await (0, provider_trust_system_1.recalculateProviderTrustInternal)(providerId, environment, testRunId, ctx.staffId);
    return { ok: true, certificationId: certId };
}
async function revokeProviderCertificationHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'academy.certifications.manage');
    const certificationId = text(request.data?.certificationId);
    const reason = text(request.data?.reason);
    if (!certificationId || !reason)
        throw new https_1.HttpsError('invalid-argument', 'Sertifika ve neden gerekli.');
    const ref = db().collection('provider_certifications').doc(certificationId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Sertifika bulunamadı.');
    const data = snap.data();
    await ref.set({
        status: 'revoked',
        revokedAt: firestore_1.FieldValue.serverTimestamp(),
        revokedBy: ctx.staffId,
        revokeReason: reason,
    }, { merge: true });
    await (0, provider_trust_system_1.recordProviderTrustEventInternal)({
        providerId: text(data.providerId),
        eventType: 'certification_revoked',
        eventKey: `cert_revoked:${certificationId}`,
        sourceId: certificationId,
        environment: text(data.environment) === 'live' ? 'live' : 'sandbox',
        testRunId: text(data.testRunId) || undefined,
        actorId: ctx.staffId,
    });
    return { ok: true };
}
async function getProviderCompetencyEligibilityHandler(request) {
    const uid = text(request.auth?.uid);
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Giriş gerekli.');
    const providerId = text(request.data?.providerId) || uid;
    const category = text(request.data?.category) || 'Genel';
    const environment = requestEnvironment(request);
    const testRunId = text(request.data?.testRunId);
    const { validateProviderOperationalEligibility } = await Promise.resolve().then(() => __importStar(require('./provider_eligibility')));
    const provider = await loadProvider(providerId);
    const result = await validateProviderOperationalEligibility(provider, {
        providerId,
        category,
        environment,
        testRunId,
        isEmergency: request.data?.isEmergency === true,
        isHighValue: request.data?.isHighValue === true,
    });
    return result;
}
function slugifyCourseId(title) {
    const base = title
        .toLowerCase()
        .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
        .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
    return `academy_${base || (0, crypto_1.randomUUID)().replace(/-/g, '').slice(0, 12)}`;
}
function parseModulesPayload(raw) {
    if (!Array.isArray(raw))
        throw new https_1.HttpsError('invalid-argument', 'En az bir modül gerekli.');
    const modules = raw.map((m, i) => {
        const mod = m;
        const title = text(mod.title);
        const content = text(mod.content);
        if (!title || !content) {
            throw new https_1.HttpsError('invalid-argument', `Modül ${i + 1}: başlık ve içerik zorunludur.`);
        }
        return {
            moduleId: text(mod.moduleId) || `m${i + 1}`,
            title,
            content,
            lessonCount: Number(mod.lessonCount ?? 1) || 1,
        };
    });
    if (modules.length === 0)
        throw new https_1.HttpsError('invalid-argument', 'En az bir modül gerekli.');
    return modules;
}
function parseQuestionsPayload(raw) {
    if (!Array.isArray(raw))
        throw new https_1.HttpsError('invalid-argument', 'En az bir sınav sorusu gerekli.');
    const questions = raw.map((q, i) => {
        const qd = q;
        const prompt = text(qd.prompt);
        const type = text(qd.type);
        if (!prompt)
            throw new https_1.HttpsError('invalid-argument', `Soru ${i + 1}: metin zorunludur.`);
        if (type !== 'multiple_choice' && type !== 'true_false' && type !== 'scenario') {
            throw new https_1.HttpsError('invalid-argument', `Soru ${i + 1}: geçersiz tür.`);
        }
        const question = {
            questionId: text(qd.questionId) || `q${i + 1}`,
            prompt,
            type: type,
            topicGroup: text(qd.topicGroup) || 'genel',
        };
        if (type === 'multiple_choice') {
            const options = Array.isArray(qd.options) ? qd.options.map(text) : [];
            const correctIndex = Number(qd.correctIndex);
            if (options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
                throw new https_1.HttpsError('invalid-argument', `Soru ${i + 1}: en az 2 seçenek ve geçerli doğru cevap indeksi gerekli.`);
            }
            question.options = options;
            question.correctIndex = correctIndex;
        }
        else {
            if (typeof qd.correctBool !== 'boolean') {
                throw new https_1.HttpsError('invalid-argument', `Soru ${i + 1}: doğru/yanlış cevabı gerekli.`);
            }
            question.correctBool = qd.correctBool;
        }
        return question;
    });
    if (questions.length === 0)
        throw new https_1.HttpsError('invalid-argument', 'En az bir sınav sorusu gerekli.');
    return questions;
}
/**
 * Admin: yeni eğitim oluşturur (başlık, açıklama, modül içeriği, sınav
 * soruları). `academy.content.manage` yetkisi — daha önce tanımlı ama hiç
 * kullanılmayan bir yetki anahtarıydı (bkz. staff_permissions.ts).
 */
async function createAcademyCourseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'academy.content.manage');
    const data = (request.data ?? {});
    const title = text(data.title);
    if (!title)
        throw new https_1.HttpsError('invalid-argument', 'Eğitim başlığı zorunludur.');
    const modules = parseModulesPayload(data.modules);
    const questions = parseQuestionsPayload(data.questions);
    const courseId = text(data.courseId) || slugifyCourseId(title);
    const ref = db().collection('academy_courses').doc(courseId);
    if ((await ref.get()).exists) {
        throw new https_1.HttpsError('already-exists', 'Bu kimlikte bir eğitim zaten var.');
    }
    const now = firestore_1.FieldValue.serverTimestamp();
    await ref.set({
        courseId,
        title,
        description: text(data.description),
        mandatory: data.mandatory === true,
        passingScore: Number(data.passingScore ?? DEFAULT_PASS_SCORE),
        attemptLimit: Number(data.attemptLimit ?? DEFAULT_ATTEMPT_LIMIT) || DEFAULT_ATTEMPT_LIMIT,
        validityDays: Number(data.validityDays ?? 365) || 365,
        prerequisiteCourseIds: Array.isArray(data.prerequisiteCourseIds)
            ? data.prerequisiteCourseIds.map(text)
            : [],
        applicableCategories: Array.isArray(data.applicableCategories)
            ? data.applicableCategories.map(text)
            : ['Genel'],
        applicableLevels: Array.isArray(data.applicableLevels)
            ? data.applicableLevels.map(text)
            : ['kademe_1', 'kademe_2', 'kademe_3'],
        modules,
        questionCount: questions.length,
        isActive: true,
        source: 'admin',
        createdBy: ctx.staffId,
        createdAt: now,
        updatedAt: now,
    });
    await db().collection('academy_assessment_keys').doc(courseId).set({
        courseId,
        questions,
        updatedAt: now,
    });
    return { ok: true, courseId };
}
/**
 * Admin: mevcut eğitimi düzenler veya `isActive: false` ile arşivler.
 * Kurs/soru gövdesi tamamen değiştirilir (kısmi alan güncellemesi değil) —
 * form her zaman tüm alanları gönderir.
 */
async function updateAcademyCourseHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'academy.content.manage');
    const data = (request.data ?? {});
    const courseId = text(data.courseId);
    if (!courseId)
        throw new https_1.HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
    const ref = db().collection('academy_courses').doc(courseId);
    const snap = await ref.get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'Eğitim bulunamadı.');
    if (data.isActive === false) {
        await ref.set({
            isActive: false,
            updatedBy: ctx.staffId,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        return { ok: true, courseId, archived: true };
    }
    const title = text(data.title);
    if (!title)
        throw new https_1.HttpsError('invalid-argument', 'Eğitim başlığı zorunludur.');
    const modules = parseModulesPayload(data.modules);
    const questions = parseQuestionsPayload(data.questions);
    const now = firestore_1.FieldValue.serverTimestamp();
    await ref.set({
        title,
        description: text(data.description),
        mandatory: data.mandatory === true,
        passingScore: Number(data.passingScore ?? DEFAULT_PASS_SCORE),
        attemptLimit: Number(data.attemptLimit ?? DEFAULT_ATTEMPT_LIMIT) || DEFAULT_ATTEMPT_LIMIT,
        validityDays: Number(data.validityDays ?? 365) || 365,
        prerequisiteCourseIds: Array.isArray(data.prerequisiteCourseIds)
            ? data.prerequisiteCourseIds.map(text)
            : [],
        applicableCategories: Array.isArray(data.applicableCategories)
            ? data.applicableCategories.map(text)
            : ['Genel'],
        applicableLevels: Array.isArray(data.applicableLevels)
            ? data.applicableLevels.map(text)
            : ['kademe_1', 'kademe_2', 'kademe_3'],
        modules,
        questionCount: questions.length,
        isActive: true,
        updatedBy: ctx.staffId,
        updatedAt: now,
    }, { merge: true });
    await db().collection('academy_assessment_keys').doc(courseId).set({
        courseId,
        questions,
        updatedAt: now,
    });
    return { ok: true, courseId, archived: false };
}
/** Admin: içerik+sorular dahil tam kurs listesi (yönetim ekranı için). */
async function listAcademyCoursesForAdminHandler(request) {
    const ctx = await (0, staff_permissions_1.loadStaffContext)(request);
    (0, staff_permissions_1.assertStaffPermission)(ctx, 'academy.content.manage');
    const snap = await db().collection('academy_courses').limit(MAX_QUERY).get();
    const courses = await Promise.all(snap.docs.map(async (d) => {
        const courseDoc = d.data();
        const keySnap = await db().collection('academy_assessment_keys').doc(d.id).get();
        return {
            ...courseDoc,
            questions: keySnap.data()?.questions ?? [],
        };
    }));
    return { courses };
}
exports.listAcademyCourses = (0, https_1.onCall)(listAcademyCoursesHandler);
exports.getAcademyCourse = (0, https_1.onCall)(getAcademyCourseHandler);
exports.enrollProviderInCourse = (0, https_1.onCall)(enrollProviderInCourseHandler);
exports.submitAcademyAssessment = (0, https_1.onCall)(submitAcademyAssessmentHandler);
exports.getProviderAcademyStatus = (0, https_1.onCall)(getProviderAcademyStatusHandler);
exports.issueProviderCertification = (0, https_1.onCall)(issueProviderCertificationHandler);
exports.revokeProviderCertification = (0, https_1.onCall)(revokeProviderCertificationHandler);
exports.getProviderCompetencyEligibility = (0, https_1.onCall)(getProviderCompetencyEligibilityHandler);
exports.createAcademyCourse = (0, https_1.onCall)(createAcademyCourseHandler);
exports.updateAcademyCourse = (0, https_1.onCall)(updateAcademyCourseHandler);
exports.listAcademyCoursesForAdmin = (0, https_1.onCall)(listAcademyCoursesForAdminHandler);
