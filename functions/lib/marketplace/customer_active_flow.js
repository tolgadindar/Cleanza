"use strict";
/**
 * Müşteri aktif iş/proje kilidi — tek aktif akış.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.setCustomerActiveFlow = setCustomerActiveFlow;
exports.releaseCustomerActiveFlow = releaseCustomerActiveFlow;
exports.customerHasActiveFlow = customerHasActiveFlow;
exports.customerActiveJobId = customerActiveJobId;
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
async function setCustomerActiveFlow(args) {
    const { customerId, jobId, projectId, flowType } = args;
    await db()
        .collection('users')
        .doc(customerId)
        .set({
        hasActiveCustomerFlow: true,
        activeCustomerJobId: jobId,
        activeCustomerProjectId: projectId ?? jobId,
        activeCustomerFlowType: flowType,
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
}
async function releaseCustomerActiveFlow(customerId, opts) {
    if (!customerId)
        return;
    const ref = db().collection('users').doc(customerId);
    if (opts?.onlyIfJobId) {
        const snap = await ref.get();
        const data = (snap.data() ?? {});
        const active = String(data.activeCustomerJobId ?? data.activeCustomerProjectId ?? '').trim();
        if (active && active !== opts.onlyIfJobId) {
            // Farklı aktif iş varsa bu tamamlanma kilidi bırakmaz.
            return;
        }
    }
    await ref.set({
        hasActiveCustomerFlow: false,
        activeCustomerJobId: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeCustomerProjectId: (0, admin_sdk_1.adminFieldValue)().delete(),
        activeCustomerFlowType: (0, admin_sdk_1.adminFieldValue)().delete(),
        updatedAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
    }, { merge: true });
}
function customerHasActiveFlow(user) {
    return user.hasActiveCustomerFlow === true;
}
function customerActiveJobId(user) {
    return String(user.activeCustomerJobId ?? user.activeCustomerProjectId ?? '').trim();
}
