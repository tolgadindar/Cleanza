/**
 * Pure direct-service field step order (shared by callable + unit tests).
 * Order: on_the_way → arrived → started → completed.
 */

export const PROVIDER_ADVANCE_TARGET_STATUS: Record<string, string> = {
  on_the_way: 'provider_on_the_way',
  arrived: 'provider_arrived',
  started: 'work_started',
  completed: 'work_completed',
};

export const PROVIDER_ADVANCE_ALLOWED_FROM: Record<string, ReadonlySet<string>> =
  {
    on_the_way: new Set(['payment_received', 'offer_accepted']),
    arrived: new Set(['provider_on_the_way']),
    started: new Set(['provider_arrived']),
    completed: new Set(['work_started']),
  };

export function isProviderAdvanceIdempotent(
  step: string,
  currentStatus: string,
): boolean {
  const target = PROVIDER_ADVANCE_TARGET_STATUS[step];
  return Boolean(target && currentStatus === target);
}

export function isProviderAdvanceAllowed(
  step: string,
  currentStatus: string,
): boolean {
  if (isProviderAdvanceIdempotent(step, currentStatus)) return true;
  const allowed = PROVIDER_ADVANCE_ALLOWED_FROM[step];
  if (!allowed) return true;
  return allowed.has(currentStatus);
}
