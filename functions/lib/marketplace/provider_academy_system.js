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
exports.getProviderCompetencyEligibility = exports.revokeProviderCertification = exports.issueProviderCertification = exports.getProviderAcademyStatus = exports.submitAcademyAssessment = exports.enrollProviderInCourse = exports.getAcademyCourse = exports.listAcademyCourses = exports.ACADEMY_COURSE_CATALOG = void 0;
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
        modules: [{ moduleId: 'm1', title: 'Temel akış', lessonCount: 3 }],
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
        modules: [{ moduleId: 'm1', title: 'İletişim', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'Kanıt', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'OTP', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'Planlama', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'Mahremiyet', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'Olay', lessonCount: 2 }],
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
        modules: [{ moduleId: 'm1', title: 'Standartlar', lessonCount: 3 }],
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
        if (snap.exists)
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
            environment,
            isTestData: environment === 'sandbox',
            testRunId: text(testRunId) || null,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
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
function getCourseDef(courseId) {
    const course = exports.ACADEMY_COURSE_CATALOG.find((c) => c.courseId === courseId);
    if (!course)
        throw new https_1.HttpsError('not-found', 'Kurs bulunamadı.');
    return course;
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
    const course = getCourseDef(courseId);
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
    getCourseDef(courseId);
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
    const course = getCourseDef(courseId);
    const enrollId = `${providerId}_${courseId}`;
    const enrollRef = db().collection('academy_enrollments').doc(enrollId);
    const enrollSnap = await enrollRef.get();
    const attemptCount = Number(enrollSnap.data()?.attemptCount ?? 0);
    const nextEligible = toMs(enrollSnap.data()?.nextEligibleAttemptAt);
    if (nextEligible && nextEligible > Date.now()) {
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
    const course = getCourseDef(params.courseId);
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
        questionCount: course.questions.length,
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
    const mandatoryDefs = exports.ACADEMY_COURSE_CATALOG.filter((c) => c.mandatory);
    const enrollments = enrollSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const certifications = certsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const catalogCourses = mandatoryDefs.map((course) => mergeCatalogCourseState(course, enrollments, certifications));
    const optionalCourses = exports.ACADEMY_COURSE_CATALOG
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
            questionCount: c.questions.length,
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
exports.listAcademyCourses = (0, https_1.onCall)(listAcademyCoursesHandler);
exports.getAcademyCourse = (0, https_1.onCall)(getAcademyCourseHandler);
exports.enrollProviderInCourse = (0, https_1.onCall)(enrollProviderInCourseHandler);
exports.submitAcademyAssessment = (0, https_1.onCall)(submitAcademyAssessmentHandler);
exports.getProviderAcademyStatus = (0, https_1.onCall)(getProviderAcademyStatusHandler);
exports.issueProviderCertification = (0, https_1.onCall)(issueProviderCertificationHandler);
exports.revokeProviderCertification = (0, https_1.onCall)(revokeProviderCertificationHandler);
exports.getProviderCompetencyEligibility = (0, https_1.onCall)(getProviderCompetencyEligibilityHandler);
