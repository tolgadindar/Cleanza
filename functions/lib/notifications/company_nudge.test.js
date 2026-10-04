"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const event_catalog_1 = require("./event_catalog");
const notification_settings_defaults_1 = require("./notification_settings_defaults");
(0, node_test_1.describe)('provider company nudge', () => {
    (0, node_test_1.it)('is in-app only by default (no unsolicited SMS/e-mail)', () => {
        strict_1.default.deepEqual(notification_settings_defaults_1.DEFAULT_NOTIFICATION_SETTINGS.providerBusinessTip, {
            email: false,
            sms: false,
            inApp: true,
        });
    });
    (0, node_test_1.it)('has copy that defers the decision to an accountant and points home', () => {
        const copy = event_catalog_1.EVENT_COPY.providerBusinessTip;
        strict_1.default.match(copy.body, /mali müşavir/);
        strict_1.default.equal(copy.actionRoute, '/provider_home');
    });
});
