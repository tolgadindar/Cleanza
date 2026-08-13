/**
 * Resolves sandbox / Super Test isolation for customer job creation.
 *
 * Simple test accounts (customer.test, etc.) use sandbox legal context
 * (`legal_gate_{uid}`) without Super Test run isolation.
 */
export type CustomerJobCreateSandboxContext = {
  userIsSuperTest: boolean;
  /** Super Test run / actor isolation — requires payload isTestData + active run. */
  isSuperTestIsolation: boolean;
  /** Legal acceptance lookup uses sandbox-scoped documents for any test account. */
  legalIsTestData: boolean;
  legalTestRunId?: string;
  sandboxEnvironment: 'sandbox' | 'live';
  sandboxTestRunId?: string;
  superTestAvailabilityBypass: boolean;
  /** Allow sandbox job create without live provider roster match (non-discovery). */
  sandboxAvailabilityBypass: boolean;
  /** Stamp jobs created by any test account. */
  markJobAsSandboxData: boolean;
  jobSandboxTestRunId?: string;
};

export function simpleTestLegalRunId(uid: string): string {
  return `legal_gate_${uid.trim()}`;
}

export function resolveCustomerJobCreateSandboxContext(
  user: Record<string, unknown>,
  uid: string,
  input: Record<string, unknown>,
): CustomerJobCreateSandboxContext {
  const userIsSuperTest =
    user.isTestAccount === true && user.isSuperTestAccount === true;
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
