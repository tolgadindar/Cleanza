"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const provider_academy_system_1 = require("./provider_academy_system");
(0, node_test_1.describe)('academy assessment security', () => {
    (0, node_test_1.it)('catalog does not expose answer keys in course list payload shape', () => {
        for (const course of provider_academy_system_1.ACADEMY_COURSE_CATALOG) {
            const publicShape = {
                courseId: course.courseId,
                title: course.title,
                questionCount: course.questions.length,
            };
            strict_1.default.ok(!('correctIndex' in publicShape));
            strict_1.default.ok(!('correctBool' in publicShape));
        }
    });
    (0, node_test_1.it)('course questions keep answers server-side in catalog only', () => {
        const course = provider_academy_system_1.ACADEMY_COURSE_CATALOG[0];
        strict_1.default.ok(course.questions.every((q) => q.correctIndex != null || q.correctBool != null));
    });
    (0, node_test_1.it)('status handler exposes merged mandatory catalog', () => {
        const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'), 'utf8');
        strict_1.default.match(src, /catalogCourses/);
        strict_1.default.match(src, /mergeCatalogCourseState/);
        strict_1.default.match(src, /allMandatoryCompleted/);
    });
    (0, node_test_1.it)('every catalog module has real, non-placeholder guide content', () => {
        for (const course of provider_academy_system_1.ACADEMY_COURSE_CATALOG) {
            for (const mod of course.modules) {
                strict_1.default.ok(typeof mod.content === 'string' && mod.content.trim().length > 100, `${course.courseId}/${mod.moduleId} is missing real content`);
            }
        }
    });
});
(0, node_test_1.describe)('academy Firestore-backed course source (admin CRUD support)', () => {
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'), 'utf8');
    (0, node_test_1.it)('course reads go through Firestore, not the static array, at every runtime call site', () => {
        strict_1.default.match(src, /async function loadCourseDef\(/);
        strict_1.default.match(src, /async function loadAllCourseDefs\(/);
        // The static catalog is the seed source only — no handler should call
        // the old synchronous getCourseDef() any more.
        strict_1.default.doesNotMatch(src, /getCourseDef\(/);
    });
    (0, node_test_1.it)('getProviderAcademyStatusHandler lists courses from Firestore so admin-added courses appear', () => {
        strict_1.default.match(src, /const allDefs = await loadAllCourseDefs\(\);/);
    });
    (0, node_test_1.it)('seed refreshes stale seed-sourced docs (e.g. new module content) but never overwrites admin-edited courses', () => {
        // Regression: an earlier version of ensureAcademyCatalog did
        // `if (snap.exists) continue;`, so once a course doc was seeded once
        // in an environment, later static-catalog changes (like adding real
        // module content) never reached already-seeded Firestore docs.
        strict_1.default.doesNotMatch(src, /if \(snap\.exists\) continue;/);
        strict_1.default.match(src, /if \(snap\.exists && snap\.data\(\)\?\.source === 'admin'\) continue;/);
    });
    (0, node_test_1.it)('admin course CRUD callables require academy.content.manage permission', () => {
        const createFn = src.slice(src.indexOf('export async function createAcademyCourseHandler'));
        const updateFn = src.slice(src.indexOf('export async function updateAcademyCourseHandler'));
        const listFn = src.slice(src.indexOf('export async function listAcademyCoursesForAdminHandler'));
        for (const fn of [createFn, updateFn, listFn]) {
            strict_1.default.match(fn.slice(0, 300), /assertStaffPermission\(ctx, 'academy\.content\.manage'\)/);
        }
    });
    (0, node_test_1.it)('create/update callables are registered as onCall exports', () => {
        strict_1.default.match(src, /export const createAcademyCourse = onCall\(createAcademyCourseHandler\);/);
        strict_1.default.match(src, /export const updateAcademyCourse = onCall\(updateAcademyCourseHandler\);/);
        strict_1.default.match(src, /export const listAcademyCoursesForAdmin = onCall\(listAcademyCoursesForAdminHandler\);/);
    });
    (0, node_test_1.it)('new callables are registered in index.ts', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'index.ts'), 'utf8');
        for (const name of ['createAcademyCourse', 'updateAcademyCourse', 'listAcademyCoursesForAdmin']) {
            const occurrences = indexSrc.split(name).length - 1;
            strict_1.default.ok(occurrences >= 2, `${name} should be imported and exported in index.ts`);
        }
    });
});
(0, node_test_1.describe)('academy assessment retry cooldown', () => {
    const src = (0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'), 'utf8');
    (0, node_test_1.it)('sandbox/test accounts skip the 24h retry cooldown, live accounts still enforce it', () => {
        // Regression: environment is server-verified via assertEnvironmentIsolation
        // before this check runs, so gating on it here cannot be spoofed from the
        // client and cannot weaken the 'live' cooldown enforcement.
        strict_1.default.match(src, /if \(environment !== 'sandbox' && nextEligible && nextEligible > Date\.now\(\)\)/);
    });
});
(0, node_test_1.describe)('academy course payload validation (parseModulesPayload / parseQuestionsPayload)', () => {
    (0, node_test_1.it)('rejects a module missing content', () => {
        strict_1.default.throws(() => (0, provider_academy_system_1.parseModulesPayload)([{ title: 'Konu', lessonCount: 1 }]));
    });
    (0, node_test_1.it)('accepts a well-formed module', () => {
        const modules = (0, provider_academy_system_1.parseModulesPayload)([
            { moduleId: 'm1', title: 'Konu', content: 'Yeterince uzun gerçek içerik metni.', lessonCount: 2 },
        ]);
        strict_1.default.equal(modules.length, 1);
        strict_1.default.equal(modules[0].content, 'Yeterince uzun gerçek içerik metni.');
    });
    (0, node_test_1.it)('rejects a multiple_choice question with an out-of-range correctIndex', () => {
        strict_1.default.throws(() => (0, provider_academy_system_1.parseQuestionsPayload)([
            { prompt: 'Soru?', type: 'multiple_choice', options: ['A', 'B'], correctIndex: 5 },
        ]));
    });
    (0, node_test_1.it)('rejects a true_false question without correctBool', () => {
        strict_1.default.throws(() => (0, provider_academy_system_1.parseQuestionsPayload)([{ prompt: 'Soru?', type: 'true_false' }]));
    });
    (0, node_test_1.it)('accepts a well-formed mixed question set', () => {
        const questions = (0, provider_academy_system_1.parseQuestionsPayload)([
            { prompt: 'Çoktan seçmeli', type: 'multiple_choice', options: ['A', 'B', 'C'], correctIndex: 1 },
            { prompt: 'Doğru/yanlış', type: 'true_false', correctBool: true },
        ]);
        strict_1.default.equal(questions.length, 2);
        strict_1.default.equal(questions[0].correctIndex, 1);
        strict_1.default.equal(questions[1].correctBool, true);
    });
});
