"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const phone_verification_core_1 = require("./phone_verification_core");
(0, node_test_1.describe)('phone_verification_core', () => {
    (0, node_test_1.it)('normalizes Turkish mobile to E.164', () => {
        strict_1.default.equal((0, phone_verification_core_1.normalizePhoneE164)('0532 111 22 33'), '+905321112233');
        strict_1.default.equal((0, phone_verification_core_1.normalizePhoneE164)('+905321112233'), '+905321112233');
    });
    (0, node_test_1.it)('validates Turkish mobile pattern', () => {
        strict_1.default.equal((0, phone_verification_core_1.isValidTurkishMobileE164)('+905321112233'), true);
        strict_1.default.equal((0, phone_verification_core_1.isValidTurkishMobileE164)('+14155552671'), false);
    });
});
