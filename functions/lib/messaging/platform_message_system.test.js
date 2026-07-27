"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const node_test_1 = require("node:test");
const ai_core_1 = require("../ai/ai_core");
const root = (0, node_path_1.join)(__dirname, '..', '..');
(0, node_test_1.describe)('platform message moderation gate', () => {
    (0, node_test_1.it)('blocks phone and WhatsApp bypass deterministically', () => {
        const phone = (0, ai_core_1.moderatePlatformText)('Numaram 05551234567');
        strict_1.default.equal(phone.action, 'redact_sensitive_part');
        const bypass = (0, ai_core_1.moderatePlatformText)('WhatsApp tan yazalım, Cleanza dışında halledelim');
        strict_1.default.equal(bypass.action, 'block_message');
    });
    (0, node_test_1.it)('creates urgent case for threats', () => {
        const threat = (0, ai_core_1.moderatePlatformText)('Seni öldürürüm');
        strict_1.default.equal(threat.action, 'create_urgent_case');
        strict_1.default.equal(threat.requiresUrgentCase, true);
    });
    (0, node_test_1.it)('allows safe messages', () => {
        const safe = (0, ai_core_1.moderatePlatformText)('Merhaba, yarın gelebilir misiniz?');
        strict_1.default.equal(safe.action, 'allow');
    });
    (0, node_test_1.it)('denies direct client message writes in rules', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        strict_1.default.match(rules, /match \/messages\/\{messageId\}/);
        strict_1.default.doesNotMatch(rules, /match \/messages\/\{messageId\}[\s\S]*?allow create: if isSignedIn\(\) && request\.resource\.data\.senderId == request\.auth\.uid/);
    });
    (0, node_test_1.it)('exports trusted send and read callables', () => {
        const indexSrc = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, 'src', 'index.ts'), 'utf8');
        strict_1.default.match(indexSrc, /sendPlatformMessage/);
        strict_1.default.match(indexSrc, /markPlatformMessagesRead/);
    });
    (0, node_test_1.it)('read receipt rule cannot alter message body', () => {
        const rules = (0, node_fs_1.readFileSync)((0, node_path_1.join)(root, '..', 'firestore.rules'), 'utf8');
        const messagesBlock = rules.match(/match \/messages\/\{messageId\} \{[\s\S]*?\n    \}/);
        strict_1.default.ok(messagesBlock);
        strict_1.default.match(messagesBlock[0], /affectedKeys\(\)\.hasOnly\(\['isRead'/);
        strict_1.default.match(messagesBlock[0], /request\.resource\.data\.text == resource\.data\.text/);
    });
});
