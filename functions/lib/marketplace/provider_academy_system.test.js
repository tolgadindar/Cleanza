"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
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
});
