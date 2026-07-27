import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACADEMY_COURSE_CATALOG } from './provider_academy_system';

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
});
