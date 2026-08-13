"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const ai_core_1 = require("../ai/ai_core");
(0, node_test_1.describe)('classifyCustomerIntent 12-category routing', () => {
    (0, node_test_1.it)('maps plumbing phrase', () => {
        const r = (0, ai_core_1.classifyCustomerIntent)('Musluk akıtıyor');
        strict_1.default.equal(r.category, 'Su Tesisatı');
        strict_1.default.ok(r.confidence >= 0.8);
    });
    (0, node_test_1.it)('maps pest phrase', () => {
        const r = (0, ai_core_1.classifyCustomerIntent)('Evde hamam böceği var');
        strict_1.default.equal(r.category, 'İlaçlama / Haşere');
    });
    (0, node_test_1.it)('maps painting phrase', () => {
        const r = (0, ai_core_1.classifyCustomerIntent)('Duvar boyatacağım');
        strict_1.default.equal(r.category, 'Boya/Badana');
    });
    (0, node_test_1.it)('maps hvac phrase', () => {
        const r = (0, ai_core_1.classifyCustomerIntent)('Klima bakımı');
        strict_1.default.equal(r.category, 'Kombi ve Klima');
    });
    (0, node_test_1.it)('ambiguous text has no forced cleaning category', () => {
        const r = (0, ai_core_1.classifyCustomerIntent)('yardım lazım');
        strict_1.default.notEqual(r.category, 'Temizlik');
        strict_1.default.equal(r.intent, 'ambiguous');
    });
});
