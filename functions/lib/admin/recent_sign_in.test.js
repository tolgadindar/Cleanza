"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const staff_permissions_1 = require("./staff_permissions");
(0, node_test_1.describe)('isRecentSignIn', () => {
    const now = Date.UTC(2026, 9, 4, 12, 0, 0);
    const secs = (offsetSeconds) => Math.floor(now / 1000) - offsetSeconds;
    (0, node_test_1.it)('accepts a sign-in inside the window', () => {
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)(secs(60), now, 900), true);
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)(secs(900), now, 900), true);
    });
    (0, node_test_1.it)('rejects an old or missing sign-in', () => {
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)(secs(901), now, 900), false);
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)(undefined, now, 900), false);
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)('nope', now, 900), false);
        strict_1.default.equal((0, staff_permissions_1.isRecentSignIn)(0, now, 900), false);
    });
});
