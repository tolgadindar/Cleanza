"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENFORCE_NOW_CALLABLES = exports.PHASE20_SENSITIVE_CALLABLES = void 0;
exports.defaultCallableOptions = defaultCallableOptions;
exports.observeAppCheckToken = observeAppCheckToken;
exports.PHASE20_SENSITIVE_CALLABLES = [
    {
        name: 'sendPlatformMessage',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Moderation + rate limit active; enable after App Check token rollout.',
    },
    {
        name: 'markPlatformMessagesRead',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Low abuse risk; batch read limit via query cap.',
    },
    {
        name: 'reportPlatformMessage',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Rate limited; CRM case on high severity.',
    },
    {
        name: 'blockPlatformParticipant',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Rate limited per user.',
    },
    {
        name: 'getPlatformUnreadCount',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Read-only aggregate; enforce after clients ready.',
    },
    {
        name: 'createCustomerJobRequest',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Open-job limit + rate limit; Super Test uses sandbox.',
    },
    {
        name: 'submitProviderOffer',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Legal gate + phone gate + rate limit.',
    },
    {
        name: 'claimVerifiedPhone',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Transactional identity; strict rate limit.',
    },
    {
        name: 'auditPhoneIdentityConflicts',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['staff_tools'],
        notes: 'Staff/support only; enforce with CRM App Check.',
    },
    {
        name: 'listCustomerSavedAddresses',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Owner-scoped reads.',
    },
    {
        name: 'upsertCustomerSavedAddress',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Corporate limit server-side.',
    },
    {
        name: 'archiveCustomerSavedAddress',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Owner-scoped archive.',
    },
    {
        name: 'saveCustomerPriceEstimate',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Rate limited; no auto job creation.',
    },
    {
        name: 'listCustomerPriceEstimates',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Owner-scoped list.',
    },
    {
        name: 'getCustomerPriceEstimateRecord',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Owner-scoped read.',
    },
    {
        name: 'searchMarketplaceProviders',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Sanitized fields only; search rate limited.',
    },
    {
        name: 'getProviderAcademyStatus',
        rolloutClass: 'monitor_then_enforce',
        enforceAppCheck: false,
        affectedClients: ['flutter_web', 'android', 'ios'],
        notes: 'Provider-scoped; academy cooldown server-side.',
    },
];
exports.ENFORCE_NOW_CALLABLES = [
    'getAdminControlCenterSnapshot',
    'executeAdminControlAction',
    'adminGlobalSearch',
    'getAdminProviderMap',
    'ensureIyzicoSubMerchant',
    'createIyzicoCheckoutSession',
    'getProviderFinanceProfile',
    'saveProviderFinanceProfile',
    'createExpenseVoucher',
    'getAdminStaffList',
    'createStaffAccount',
];
function defaultCallableOptions(overrides = {}) {
    return {
        region: 'us-central1',
        enforceAppCheck: false,
        ...overrides,
    };
}
/** Monitor-phase observation: logs presence without rejecting (no token values). */
function observeAppCheckToken(request, callableName) {
    const present = Boolean(request.app?.appId);
    if (!present) {
        console.warn('APP_CHECK_TOKEN_MISSING', { callableName });
    }
}
