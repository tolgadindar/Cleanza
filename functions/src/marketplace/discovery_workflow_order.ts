/**
 * Pure discovery travel step order guards (shared by callable + unit tests).
 * Order: on_the_way → arrived → started (forms_saved is status-preserving).
 */

export const DISCOVERY_ADVANCE_TARGET_STATUS: Record<string, string> = {
  on_the_way: 'discovery_operator_on_the_way',
  arrived: 'discovery_operator_arrived',
  started: 'discovery_in_progress',
};

export const DISCOVERY_ADVANCE_ALLOWED_FROM: Record<string, ReadonlySet<string>> = {
  on_the_way: new Set([
    'discovery_paid_assigned',
    'discovery_scheduled',
    'discovery_assignment_pending',
  ]),
  arrived: new Set(['discovery_operator_on_the_way']),
  started: new Set(['discovery_operator_arrived']),
};

export function isDiscoveryAdvanceIdempotent(
  step: string,
  currentStatus: string,
): boolean {
  const target = DISCOVERY_ADVANCE_TARGET_STATUS[step];
  return Boolean(target && currentStatus === target);
}

/** Returns false when step is order-gated and currentStatus is not allowed. */
export function isDiscoveryAdvanceAllowed(
  step: string,
  currentStatus: string,
): boolean {
  if (isDiscoveryAdvanceIdempotent(step, currentStatus)) return true;
  const allowed = DISCOVERY_ADVANCE_ALLOWED_FROM[step];
  if (!allowed) return true;
  return allowed.has(currentStatus);
}
