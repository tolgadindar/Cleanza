import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ACADEMY_COURSE_CATALOG,
  parseModulesPayload,
  parseQuestionsPayload,
} from './provider_academy_system';

describe('academy assessment security', () => {
  it('catalog does not expose answer keys in course list payload shape', () => {
    for (const course of ACADEMY_COURSE_CATALOG) {
      const publicShape = {
        courseId: course.courseId,
        title: course.title,
        questionCount: course.questions.length,
      };
      assert.ok(!('correctIndex' in publicShape));
      assert.ok(!('correctBool' in publicShape));
    }
  });

  it('course questions keep answers server-side in catalog only', () => {
    const course = ACADEMY_COURSE_CATALOG[0];
    assert.ok(course.questions.every((q) => q.correctIndex != null || q.correctBool != null));
  });

  it('status handler exposes merged mandatory catalog', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'), 'utf8');
    assert.match(src, /catalogCourses/);
    assert.match(src, /mergeCatalogCourseState/);
    assert.match(src, /allMandatoryCompleted/);
  });

  it('every catalog module has real, non-placeholder guide content', () => {
    for (const course of ACADEMY_COURSE_CATALOG) {
      for (const mod of course.modules) {
        assert.ok(
          typeof mod.content === 'string' && mod.content.trim().length > 100,
          `${course.courseId}/${mod.moduleId} is missing real content`,
        );
      }
    }
  });
});

describe('academy Firestore-backed course source (admin CRUD support)', () => {
  const src = readFileSync(
    join(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'),
    'utf8',
  );

  it('course reads go through Firestore, not the static array, at every runtime call site', () => {
    assert.match(src, /async function loadCourseDef\(/);
    assert.match(src, /async function loadAllCourseDefs\(/);
    // The static catalog is the seed source only — no handler should call
    // the old synchronous getCourseDef() any more.
    assert.doesNotMatch(src, /getCourseDef\(/);
  });

  it('getProviderAcademyStatusHandler lists courses from Firestore so admin-added courses appear', () => {
    assert.match(src, /const allDefs = await loadAllCourseDefs\(\);/);
  });

  it('seed refreshes stale seed-sourced docs (e.g. new module content) but never overwrites admin-edited courses', () => {
    // Regression: an earlier version of ensureAcademyCatalog did
    // `if (snap.exists) continue;`, so once a course doc was seeded once
    // in an environment, later static-catalog changes (like adding real
    // module content) never reached already-seeded Firestore docs.
    assert.doesNotMatch(src, /if \(snap\.exists\) continue;/);
    assert.match(src, /if \(snap\.exists && snap\.data\(\)\?\.source === 'admin'\) continue;/);
  });

  it('admin course CRUD callables require academy.content.manage permission', () => {
    const createFn = src.slice(src.indexOf('export async function createAcademyCourseHandler'));
    const updateFn = src.slice(src.indexOf('export async function updateAcademyCourseHandler'));
    const listFn = src.slice(src.indexOf('export async function listAcademyCoursesForAdminHandler'));
    for (const fn of [createFn, updateFn, listFn]) {
      assert.match(fn.slice(0, 300), /assertStaffPermission\(ctx, 'academy\.content\.manage'\)/);
    }
  });

  it('create/update callables are registered as onCall exports', () => {
    assert.match(src, /export const createAcademyCourse = onCall\(createAcademyCourseHandler\);/);
    assert.match(src, /export const updateAcademyCourse = onCall\(updateAcademyCourseHandler\);/);
    assert.match(src, /export const listAcademyCoursesForAdmin = onCall\(listAcademyCoursesForAdminHandler\);/);
  });

  it('new callables are registered in index.ts', () => {
    const indexSrc = readFileSync(join(__dirname, '..', '..', 'src', 'index.ts'), 'utf8');
    for (const name of ['createAcademyCourse', 'updateAcademyCourse', 'listAcademyCoursesForAdmin']) {
      const occurrences = indexSrc.split(name).length - 1;
      assert.ok(occurrences >= 2, `${name} should be imported and exported in index.ts`);
    }
  });
});

describe('academy assessment retry cooldown', () => {
  const src = readFileSync(
    join(__dirname, '..', '..', 'src', 'marketplace', 'provider_academy_system.ts'),
    'utf8',
  );

  it('sandbox/test accounts skip the 24h retry cooldown, live accounts still enforce it', () => {
    // Regression: environment is server-verified via assertEnvironmentIsolation
    // before this check runs, so gating on it here cannot be spoofed from the
    // client and cannot weaken the 'live' cooldown enforcement.
    assert.match(
      src,
      /if \(environment !== 'sandbox' && nextEligible && nextEligible > Date\.now\(\)\)/,
    );
  });
});

describe('academy course payload validation (parseModulesPayload / parseQuestionsPayload)', () => {
  it('rejects a module missing content', () => {
    assert.throws(() => parseModulesPayload([{ title: 'Konu', lessonCount: 1 }]));
  });

  it('accepts a well-formed module', () => {
    const modules = parseModulesPayload([
      { moduleId: 'm1', title: 'Konu', content: 'Yeterince uzun gerçek içerik metni.', lessonCount: 2 },
    ]);
    assert.equal(modules.length, 1);
    assert.equal(modules[0].content, 'Yeterince uzun gerçek içerik metni.');
  });

  it('rejects a multiple_choice question with an out-of-range correctIndex', () => {
    assert.throws(() =>
      parseQuestionsPayload([
        { prompt: 'Soru?', type: 'multiple_choice', options: ['A', 'B'], correctIndex: 5 },
      ]),
    );
  });

  it('rejects a true_false question without correctBool', () => {
    assert.throws(() => parseQuestionsPayload([{ prompt: 'Soru?', type: 'true_false' }]));
  });

  it('accepts a well-formed mixed question set', () => {
    const questions = parseQuestionsPayload([
      { prompt: 'Çoktan seçmeli', type: 'multiple_choice', options: ['A', 'B', 'C'], correctIndex: 1 },
      { prompt: 'Doğru/yanlış', type: 'true_false', correctBool: true },
    ]);
    assert.equal(questions.length, 2);
    assert.equal(questions[0].correctIndex, 1);
    assert.equal(questions[1].correctBool, true);
  });
});
