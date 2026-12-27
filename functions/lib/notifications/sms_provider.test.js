"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const sms_provider_1 = require("./sms_provider");
const ENV_KEYS = ['SMS_PROVIDER', 'SMS_API_KEY', 'SMS_API_SECRET', 'SMS_SENDER'];
const originalEnv = {};
const originalFetch = globalThis.fetch;
function setEnv(values) {
    for (const key of ENV_KEYS) {
        if (values[key] != null)
            process.env[key] = values[key];
        else
            delete process.env[key];
    }
}
(0, node_test_1.describe)('P0: real Netgsm SMS send — registration OTP and notifications depend on this actually reaching a carrier', () => {
    (0, node_test_1.beforeEach)(() => {
        for (const key of ENV_KEYS)
            originalEnv[key] = process.env[key];
    });
    (0, node_test_1.afterEach)(() => {
        for (const key of ENV_KEYS) {
            if (originalEnv[key] != null)
                process.env[key] = originalEnv[key];
            else
                delete process.env[key];
        }
        globalThis.fetch = originalFetch;
    });
    (0, node_test_1.it)('is not configured (config_missing, not failed) when secrets are absent', async () => {
        setEnv({});
        strict_1.default.equal((0, sms_provider_1.isSmsConfigured)(), false);
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: '+905551234567', message: 'test' });
        strict_1.default.equal(result.status, 'config_missing');
    });
    (0, node_test_1.it)('treats a non-netgsm provider as not configured rather than guessing an integration', async () => {
        setEnv({ SMS_PROVIDER: 'some_other_provider', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: '+905551234567', message: 'test' });
        strict_1.default.equal(result.status, 'config_missing');
    });
    (0, node_test_1.it)('uses Netgsm REST v2 OTP with Basic Auth and the domestic phone format', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'user1', SMS_API_SECRET: 'pass1', SMS_SENDER: 'CLEANZA' });
        let calledUrl = '';
        let calledInit;
        globalThis.fetch = (async (input, init) => {
            calledUrl = String(input);
            calledInit = init;
            return { text: async () => '{"code":"00","jobid":"123456789"}' };
        });
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: '+905551234567', message: 'kod: 111111' });
        strict_1.default.equal(result.status, 'sent');
        strict_1.default.equal(calledUrl, 'https://api.netgsm.com.tr/sms/rest/v2/otp');
        strict_1.default.equal(calledInit?.method, 'POST');
        strict_1.default.deepEqual(calledInit?.headers, {
            Authorization: `Basic ${Buffer.from('user1:pass1').toString('base64')}`,
            'Content-Type': 'application/json',
        });
        strict_1.default.deepEqual(JSON.parse(String(calledInit?.body)), {
            msgheader: 'CLEANZA',
            msg: 'kod: 111111',
            no: '5551234567',
        });
    });
    (0, node_test_1.it)('reports failed with the Netgsm error code on a rejected response (e.g. bad credentials)', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'bad', SMS_API_SECRET: 'bad', SMS_SENDER: 'CLEANZA' });
        globalThis.fetch = (async () => ({ text: async () => '{"code":"30","description":"invalid credentials"}' }));
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: '+905551234567', message: 'test' });
        strict_1.default.equal(result.status, 'failed');
        strict_1.default.equal(result.errorCode, 'netgsm_30');
    });
    (0, node_test_1.it)('reports failed (not throwing) on a network error', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
        globalThis.fetch = (async () => {
            throw new Error('ECONNRESET');
        });
        const result = await (0, sms_provider_1.sendSmsNotification)({ toPhone: '+905551234567', message: 'test' });
        strict_1.default.equal(result.status, 'failed');
        strict_1.default.equal(result.errorCode, 'netgsm_network_error');
    });
    (0, node_test_1.it)('an information text goes to everyone in one request on the normal route, not the OTP route', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'user1', SMS_API_SECRET: 'pass1', SMS_SENDER: 'CLEANZA' });
        const calls = [];
        globalThis.fetch = (async (input, init) => {
            calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
            return { text: async () => '{"code":"00","jobid":"99"}' };
        });
        const result = await (0, sms_provider_1.sendInfoSmsBatch)({ toPhones: ['+905551234567', '+905321112233'], message: 'bilgi' });
        strict_1.default.deepEqual(result, { status: 'sent', jobId: '99' });
        strict_1.default.deepEqual(calls, [
            {
                url: 'https://api.netgsm.com.tr/sms/rest/v2/send',
                body: {
                    msgheader: 'CLEANZA',
                    iysfilter: '0',
                    messages: [
                        { msg: 'bilgi', no: '5551234567' },
                        { msg: 'bilgi', no: '5321112233' },
                    ],
                },
            },
        ]);
    });
    (0, node_test_1.it)('a refusal is told apart from an unclear answer, which may have gone out', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
        const send = () => (0, sms_provider_1.sendInfoSmsBatch)({ toPhones: ['+905551234567'], message: 'x' });
        globalThis.fetch = (async () => ({ text: async () => '{"code":"30"}' }));
        strict_1.default.deepEqual([(await send()).status, (await send()).errorCode], ['refused', 'netgsm_30']);
        globalThis.fetch = (async () => ({ text: async () => '<html>Bad gateway</html>' }));
        strict_1.default.equal((await send()).status, 'unknown');
        globalThis.fetch = (async () => {
            throw new Error('timeout');
        });
        strict_1.default.equal((await send()).status, 'unknown');
    });
    (0, node_test_1.it)('the access check only reads the sender names', async () => {
        setEnv({ SMS_PROVIDER: 'netgsm', SMS_API_KEY: 'k', SMS_API_SECRET: 's', SMS_SENDER: 'CLEANZA' });
        let url = '';
        let method;
        globalThis.fetch = (async (input, init) => {
            url = String(input);
            method = init?.method;
            return { text: async () => '{"code":"00","msgheaders":["CLEANZA"]}' };
        });
        strict_1.default.deepEqual(await (0, sms_provider_1.checkNetgsmAccess)(), { ok: true, code: '00', senderFound: true });
        strict_1.default.deepEqual([url, method], ['https://api.netgsm.com.tr/sms/rest/v2/msgheader', undefined]);
        globalThis.fetch = (async () => ({ text: async () => '{"code":"30"}' }));
        strict_1.default.deepEqual(await (0, sms_provider_1.checkNetgsmAccess)(), { ok: false, code: '30', senderFound: false });
    });
});
