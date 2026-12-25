"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const voice_outbound_satisfaction_call_1 = require("./voice_outbound_satisfaction_call");
(0, node_test_1.describe)('namelessFirstMessage', () => {
    (0, node_test_1.it)('leaves the agent its own opening when there is a name', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.namelessFirstMessage)({ customer_name: 'Ayşe', call_topic: 'usta başvurunuz' }), undefined);
    });
    (0, node_test_1.it)('drops the name and keeps the topic when the name is empty', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.namelessFirstMessage)({ customer_name: '', call_topic: 'usta başvurunuz' }), "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. usta başvurunuz hakkında bir dakikanızı alabilir miyim?");
    });
    (0, node_test_1.it)('treats a whitespace-only name as no name', () => {
        const message = (0, voice_outbound_satisfaction_call_1.namelessFirstMessage)({ customer_name: '   ', call_topic: ' Boya talebiniz ' });
        strict_1.default.equal(message, "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. Boya talebiniz hakkında bir dakikanızı alabilir miyim?");
        strict_1.default.ok(!message?.includes('Merhaba ,'));
    });
    (0, node_test_1.it)('falls back to a topic-free question when there is no topic either', () => {
        strict_1.default.equal((0, voice_outbound_satisfaction_call_1.namelessFirstMessage)({ customer_name: '' }), "Merhaba, ben Elif, Cleanza'nın yapay zekâ asistanıyım. Bir dakikanızı alabilir miyim?");
    });
});
