"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const job_create_errors_1 = require("./job_create_errors");
(0, node_test_1.describe)('throwJobCreateError client sanitization', () => {
    (0, node_test_1.it)('exposes only reasonCode and message to the client', () => {
        try {
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'super_test_run_mismatch',
                message: 'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.',
                city: 'İzmir',
                district: 'Konak',
                neighborhood: 'Kestelli',
                categoryId: 'renovation',
                serviceName: 'Banyo Tadilatı',
                debug: {
                    uid: 'should-not-reach-client',
                    email: 'cleanza.supertest@cleanza.com.tr',
                    fullAddress: 'secret street',
                },
            });
            strict_1.default.fail('expected throw');
        }
        catch (err) {
            const e = err;
            strict_1.default.equal(e.code, 'failed-precondition');
            strict_1.default.match(e.message ?? '', /Aktif test oturumu güncellendi/);
            strict_1.default.deepEqual(Object.keys(e.details ?? {}).sort(), [
                'message',
                'reasonCode',
            ]);
            strict_1.default.equal(e.details?.reasonCode, 'super_test_run_mismatch');
            strict_1.default.equal(e.details?.city, undefined);
            strict_1.default.equal(e.details?.debug, undefined);
            strict_1.default.equal(e.details?.neighborhood, undefined);
        }
    });
});
