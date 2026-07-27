/**
 * Phase 15 — Cleanza Academy courses, assessments, certifications.
 */
import { createHash, randomUUID } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';
import { assertEnvironmentIsolation } from '../admin/admin_control_center';
import { assertStaffPermission, loadStaffContext } from '../admin/staff_permissions';
import { adminFirestore } from '../test_accounts/admin_sdk';
import { recordProviderTrustEventInternal, recalculateProviderTrustInternal } from './provider_trust_system';
import { observeAppCheckToken } from '../security/app_check_policy';

type Json = Record<string, unknown>;
type Environment = 'sandbox' | 'live';

const db = () => adminFirestore();
const MAX_QUERY = 50;
const DEFAULT_PASS_SCORE = 70;
const DEFAULT_ATTEMPT_LIMIT = 3;
const COOLDOWN_HOURS = 24;

type AcademyQuestion = {
  questionId: string;
  prompt: string;
  type: 'multiple_choice' | 'true_false' | 'scenario';
  options?: string[];
  correctIndex?: number;
  correctBool?: boolean;
  topicGroup: string;
};

type AcademyCourseDef = {
  courseId: string;
  title: string;
  description: string;
  mandatory: boolean;
  passingScore: number;
  attemptLimit: number;
  validityDays: number;
  prerequisiteCourseIds: string[];
  applicableCategories: string[];
  applicableLevels: string[];
  modules: { moduleId: string; title: string; lessonCount: number }[];
  questions: AcademyQuestion[];
};

export const ACADEMY_COURSE_CATALOG: AcademyCourseDef[] = [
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

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function correlationId(): string {
  return `ac_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

function requestEnvironment(request: CallableRequest): Environment {
  const fromRequest = text(request.data?.environment);
  if (fromRequest === 'live' || fromRequest === 'sandbox') return fromRequest;
  if (text(request.data?.testRunId)) return 'sandbox';
  return 'sandbox';
}

function shuffleQuestions(questions: AcademyQuestion[], seed: string): AcademyQuestion[] {
  const arr = [...questions];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const j = h % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function gradeAnswers(
  course: AcademyCourseDef,
  answers: Json[],
): { score: number; passed: boolean; weakTopics: string[] } {
  const answerMap = new Map(answers.map((a) => [text(a.questionId), a]));
  let correct = 0;
  const weak = new Set<string>();
  for (const q of course.questions) {
    const ans = answerMap.get(q.questionId);
    let ok = false;
    if (q.type === 'multiple_choice') {
      ok = Number(ans?.selectedIndex) === q.correctIndex;
    } else if (q.type === 'true_false' || q.type === 'scenario') {
      ok = ans?.value === q.correctBool;
    }
    if (ok) correct += 1;
    else weak.add(q.topicGroup);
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

export async function ensureAcademyCatalog(environment: Environment, testRunId?: string): Promise<void> {
  for (const course of ACADEMY_COURSE_CATALOG) {
    const ref = db().collection('academy_courses').doc(course.courseId);
    const snap = await ref.get();
    if (snap.exists) continue;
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
      createdAt: FieldValue.serverTimestamp(),
    });
    const keyRef = db().collection('academy_assessment_keys').doc(course.courseId);
    await keyRef.set({
      courseId: course.courseId,
      questions: course.questions,
      environment,
      isTestData: environment === 'sandbox',
      testRunId: text(testRunId) || null,
      updatedAt: FieldValue.serverTimestamp(),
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

function getCourseDef(courseId: string): AcademyCourseDef {
  const course = ACADEMY_COURSE_CATALOG.find((c) => c.courseId === courseId);
  if (!course) throw new HttpsError('not-found', 'Kurs bulunamadı.');
  return course;
}

async function loadProvider(providerId: string): Promise<Json> {
  const snap = await db().collection('users').doc(providerId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Usta bulunamadı.');
  return { id: providerId, ...(snap.data() as Json) };
}

export async function listAcademyCoursesHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  await ensureAcademyCatalog(environment, testRunId);
  let query = db().collection('academy_courses').limit(MAX_QUERY);
  if (environment === 'sandbox' && testRunId) query = query.where('testRunId', '==', testRunId);
  const snap = await query.get();
  return {
    courses: snap.docs.map((d) => {
      const data = d.data() as Json;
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

export async function getAcademyCourseHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const courseId = text(request.data?.courseId);
  if (!courseId) throw new HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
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

export async function enrollProviderInCourseHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId) || uid;
  const courseId = text(request.data?.courseId);
  if (!courseId) throw new HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const provider = await loadProvider(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);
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
    enrolledAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return { ok: true, enrollmentId: enrollId };
}

export async function submitAcademyAssessmentHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId) || uid;
  const courseId = text(request.data?.courseId);
  const answers = Array.isArray(request.data?.answers) ? (request.data.answers as Json[]) : [];
  if (!courseId) throw new HttpsError('invalid-argument', 'Kurs kimliği gerekli.');
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const provider = await loadProvider(providerId);
  assertEnvironmentIsolation(provider, environment, testRunId);

  const course = getCourseDef(courseId);
  const enrollId = `${providerId}_${courseId}`;
  const enrollRef = db().collection('academy_enrollments').doc(enrollId);
  const enrollSnap = await enrollRef.get();
  const attemptCount = Number(enrollSnap.data()?.attemptCount ?? 0);
  const nextEligible = toMs(enrollSnap.data()?.nextEligibleAttemptAt);
  if (nextEligible && nextEligible > Date.now()) {
    throw new HttpsError('failed-precondition', 'Sonraki deneme için bekleme süresi devam ediyor.');
  }
  if (attemptCount >= course.attemptLimit) {
    throw new HttpsError('failed-precondition', 'Deneme hakkı tükendi.');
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
    submittedAt: FieldValue.serverTimestamp(),
  });

  const enrollUpdate: Json = {
    attemptCount: attemptCount + 1,
    lastScore: result.score,
    lastPassed: result.passed,
    status: result.passed ? 'completed' : 'in_progress',
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (!result.passed && attemptCount + 1 >= course.attemptLimit) {
    enrollUpdate.status = 'failed';
  } else if (!result.passed) {
    enrollUpdate.nextEligibleAttemptAt = Timestamp.fromDate(
      new Date(Date.now() + COOLDOWN_HOURS * 3600_000),
    );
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
    await recordProviderTrustEventInternal({
      providerId,
      eventType: 'academy_course_completed',
      eventKey: `academy:${courseId}:${providerId}`,
      sourceId: courseId,
      environment,
      testRunId,
    });
    await recalculateProviderTrustInternal(providerId, environment, testRunId, uid);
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

function toMs(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().getTime();
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export async function issueCertificationInternal(params: {
  providerId: string;
  courseId: string;
  score: number;
  environment: Environment;
  testRunId?: string;
  source: string;
  competency?: string;
}): Promise<string> {
  const course = getCourseDef(params.courseId);
  const expiresAt = Timestamp.fromDate(
    new Date(Date.now() + course.validityDays * 86_400_000),
  );
  const certRef = db().collection('provider_certifications').doc();
  await certRef.set({
    certificationId: certRef.id,
    providerId: params.providerId,
    courseId: params.courseId,
    competency: params.competency ?? course.applicableCategories[0] ?? 'Genel',
    issuedAt: FieldValue.serverTimestamp(),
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
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return certRef.id;
}

function deriveCourseUiAction(status: string, enrollment?: Json): string {
  if (status === 'completed') return 'Tamamlandı';
  if (status === 'in_progress') return 'Sınava Gir';
  if (status === 'enrolled') {
    const attempts = Number(enrollment?.attemptCount ?? 0);
    return attempts > 0 ? 'Sınava Gir' : 'Devam Et';
  }
  return 'Başla';
}

function mergeCatalogCourseState(
  course: AcademyCourseDef,
  enrollments: Json[],
  certifications: Json[],
): Json {
  const enrollment = enrollments.find((e) => text(e.courseId) === course.courseId);
  const certification = certifications.find(
    (c) => text(c.courseId) === course.courseId && text(c.status) === 'active',
  );
  let status = 'not_started';
  if (certification || text(enrollment?.status) === 'completed') {
    status = 'completed';
  } else if (text(enrollment?.status) === 'in_progress') {
    status = 'in_progress';
  } else if (text(enrollment?.status) === 'enrolled') {
    status = 'enrolled';
  } else if (text(enrollment?.status) === 'failed') {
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

export async function getProviderAcademyStatusHandler(request: CallableRequest) {
  observeAppCheckToken(request, 'getProviderAcademyStatus');
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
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

  const mandatoryDefs = ACADEMY_COURSE_CATALOG.filter((c) => c.mandatory);
  const enrollments: Json[] = enrollSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Json) }));
  const certifications: Json[] = certsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Json) }));

  const catalogCourses = mandatoryDefs.map((course) =>
    mergeCatalogCourseState(course, enrollments, certifications),
  );
  const optionalCourses = ACADEMY_COURSE_CATALOG
    .filter((c) => !c.mandatory)
    .map((course) => mergeCatalogCourseState(course, enrollments, certifications));

  const notStartedMandatory = catalogCourses.filter((c) => text(c.status) === 'not_started');
  const completedMandatory = catalogCourses.filter((c) => text(c.status) === 'completed');
  const catalogConfigured = mandatoryDefs.length > 0;
  const allMandatoryCompleted =
    catalogConfigured && completedMandatory.length === mandatoryDefs.length;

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
      inProgress: catalogCourses.filter(
        (c) => text(c.status) === 'in_progress' || text(c.status) === 'enrolled',
      ),
      completed: catalogCourses.filter((c) => text(c.status) === 'completed'),
      expiring: certifications.filter((c) => {
        const ms = toMs(c.expiresAt);
        return ms != null && ms < Date.now() + 30 * 86_400_000;
      }),
    },
  };
}

export async function issueProviderCertificationHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'academy.certifications.manage');
  const providerId = text(request.data?.providerId);
  const courseId = text(request.data?.courseId);
  if (!providerId || !courseId) throw new HttpsError('invalid-argument', 'Usta ve kurs gerekli.');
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

export async function revokeProviderCertificationHandler(request: CallableRequest) {
  const ctx = await loadStaffContext(request);
  assertStaffPermission(ctx, 'academy.certifications.manage');
  const certificationId = text(request.data?.certificationId);
  const reason = text(request.data?.reason);
  if (!certificationId || !reason) throw new HttpsError('invalid-argument', 'Sertifika ve neden gerekli.');
  const ref = db().collection('provider_certifications').doc(certificationId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Sertifika bulunamadı.');
  const data = snap.data() as Json;
  await ref.set({
    status: 'revoked',
    revokedAt: FieldValue.serverTimestamp(),
    revokedBy: ctx.staffId,
    revokeReason: reason,
  }, { merge: true });
  await recordProviderTrustEventInternal({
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

export async function getProviderCompetencyEligibilityHandler(request: CallableRequest) {
  const uid = text(request.auth?.uid);
  if (!uid) throw new HttpsError('unauthenticated', 'Giriş gerekli.');
  const providerId = text(request.data?.providerId) || uid;
  const category = text(request.data?.category) || 'Genel';
  const environment = requestEnvironment(request);
  const testRunId = text(request.data?.testRunId);
  const { validateProviderOperationalEligibility } = await import('./provider_eligibility');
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

export const listAcademyCourses = onCall(listAcademyCoursesHandler);
export const getAcademyCourse = onCall(getAcademyCourseHandler);
export const enrollProviderInCourse = onCall(enrollProviderInCourseHandler);
export const submitAcademyAssessment = onCall(submitAcademyAssessmentHandler);
export const getProviderAcademyStatus = onCall(getProviderAcademyStatusHandler);
export const issueProviderCertification = onCall(issueProviderCertificationHandler);
export const revokeProviderCertification = onCall(revokeProviderCertificationHandler);
export const getProviderCompetencyEligibility = onCall(getProviderCompetencyEligibilityHandler);
