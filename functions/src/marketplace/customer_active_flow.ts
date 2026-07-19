/**
 * Müşteri aktif iş/proje kilidi — tek aktif akış.
 */

import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';

const db = () => adminFirestore();

export type CustomerFlowType =
  | 'normal_job'
  | 'discovery_request'
  | 'discovery_project'
  | 'implementation_project';

export async function setCustomerActiveFlow(args: {
  customerId: string;
  jobId: string;
  projectId?: string;
  flowType: CustomerFlowType;
}): Promise<void> {
  const { customerId, jobId, projectId, flowType } = args;
  await db()
    .collection('users')
    .doc(customerId)
    .set(
      {
        hasActiveCustomerFlow: true,
        activeCustomerJobId: jobId,
        activeCustomerProjectId: projectId ?? jobId,
        activeCustomerFlowType: flowType,
        updatedAt: adminFieldValue().serverTimestamp(),
      },
      { merge: true },
    );
}

export async function releaseCustomerActiveFlow(
  customerId: string,
  opts?: { onlyIfJobId?: string },
): Promise<void> {
  if (!customerId) return;
  const ref = db().collection('users').doc(customerId);
  if (opts?.onlyIfJobId) {
    const snap = await ref.get();
    const data = (snap.data() ?? {}) as Record<string, unknown>;
    const active =
      String(data.activeCustomerJobId ?? data.activeCustomerProjectId ?? '').trim();
    if (active && active !== opts.onlyIfJobId) {
      // Farklı aktif iş varsa bu tamamlanma kilidi bırakmaz.
      return;
    }
  }
  await ref.set(
    {
      hasActiveCustomerFlow: false,
      activeCustomerJobId: adminFieldValue().delete(),
      activeCustomerProjectId: adminFieldValue().delete(),
      activeCustomerFlowType: adminFieldValue().delete(),
      updatedAt: adminFieldValue().serverTimestamp(),
    },
    { merge: true },
  );
}

export function customerHasActiveFlow(user: Record<string, unknown>): boolean {
  return user.hasActiveCustomerFlow === true;
}

export function customerActiveJobId(user: Record<string, unknown>): string {
  return String(user.activeCustomerJobId ?? user.activeCustomerProjectId ?? '').trim();
}
