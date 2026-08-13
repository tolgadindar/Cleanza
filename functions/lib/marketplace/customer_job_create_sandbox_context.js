"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.simpleTestLegalRunId = simpleTestLegalRunId;
exports.resolveCustomerJobCreateSandboxContext = resolveCustomerJobCreateSandboxContext;
function simpleTestLegalRunId(uid) {
    return `legal_gate_${uid.trim()}`;
}
function resolveCustomerJobCreateSandboxContext(user, uid, input) {
    const userIsSuperTest = user.isTestAccount === true && user.isSuperTestAccount === true;
    const userIsSandboxTest = user.isTestAccount === true;
    const inputIsTestData = input.isTestData === true;
    const inputTestRunId = String(input.testRunId ?? '').trim();
    const activeRunId = String(user.activeSuperTestRunId ?? '').trim();
    const userTestRunId = String(user.testRunId ?? '').trim();
    const isSuperTestIsolation = userIsSuperTest && inputIsTestData;
    const legalTestRunId = userIsSuperTest
        ? inputTestRunId || activeRunId || userTestRunId || undefined
        : userIsSandboxTest
            ? simpleTestLegalRunId(uid)
            : undefined;
    const sandboxTestRunId = userIsSuperTest
        ? inputTestRunId || activeRunId || undefined
        : userIsSandboxTest
            ? userTestRunId || simpleTestLegalRunId(uid)
            : undefined;
    return {
        userIsSuperTest,
        isSuperTestIsolation,
        legalIsTestData: userIsSandboxTest,
        legalTestRunId,
        sandboxEnvironment: userIsSandboxTest ? 'sandbox' : 'live',
        sandboxTestRunId,
        superTestAvailabilityBypass: userIsSuperTest && inputIsTestData,
        sandboxAvailabilityBypass: userIsSandboxTest,
        markJobAsSandboxData: userIsSandboxTest,
        jobSandboxTestRunId: isSuperTestIsolation
            ? inputTestRunId || activeRunId || undefined
            : userIsSandboxTest
                ? sandboxTestRunId
                : undefined,
    };
}
