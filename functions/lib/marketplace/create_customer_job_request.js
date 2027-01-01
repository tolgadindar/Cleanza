"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.__createCustomerJobRequestTestHelpers = exports.createCustomerJobRequest = void 0;
exports.cleanzaManagedJobPatch = cleanzaManagedJobPatch;
exports.handleCreateCustomerJobRequest = handleCreateCustomerJobRequest;
const https_1 = require("firebase-functions/v2/https");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const legal_acceptance_assert_1 = require("../legal/legal_acceptance_assert");
const discovery_rules_1 = require("./discovery_rules");
const job_create_errors_1 = require("./job_create_errors");
const job_private_data_1 = require("./job_private_data");
const resolve_service_availability_1 = require("./resolve_service_availability");
const usta_opening_1 = require("./usta_opening");
const text_normalize_1 = require("./text_normalize");
const customer_open_jobs_policy_1 = require("./customer_open_jobs_policy");
const phone_verification_core_1 = require("../identity/phone_verification_core");
const phone_identity_registry_1 = require("../identity/phone_identity_registry");
const abuse_rate_limit_1 = require("../security/abuse_rate_limit");
const app_check_policy_1 = require("../security/app_check_policy");
const project_desk_core_1 = require("./project_desk_core");
const fixed_price_orders_1 = require("./fixed_price_orders");
const customer_job_create_sandbox_context_1 = require("./customer_job_create_sandbox_context");
const approved_sandbox_test_policy_1 = require("../test_accounts/approved_sandbox_test_policy");
const INTAKE_FIELD_KEYS = new Set([
    'title',
    'description',
    'urgency',
    'priority',
    'preferredDateType',
    'preferredTimeRange',
    'propertyType',
    'floor',
    'elevatorAvailable',
    'parkingAvailable',
    'buildingAge',
    'materialProvidedBy',
    'invoiceNeeded',
    'addressNote',
    'siteAccessType',
    'photosRequiredStatus',
    'answers',
    'siteConditions',
    'discoveryData',
    'budgetMin',
    'budgetMax',
    'customerNote',
    'subCategory',
    'serviceType',
    'imageUrls',
    'mediaCount',
    'hasMedia',
    'urgencyType',
    'isEmergency',
]);
function stringList(raw) {
    if (!Array.isArray(raw))
        return [];
    return raw.map((item) => String(item ?? '').trim()).filter((item) => item.length > 0);
}
function isCustomerUser(data) {
    const userType = String(data.userType ?? '').trim().toLowerCase();
    if (userType === 'customer')
        return true;
    if (data.isCustomer === true)
        return true;
    const roles = stringList(data.roles).map((role) => role.toLowerCase());
    if (roles.includes('customer'))
        return true;
    // SuperTest persona overlay (mirrors discovery_operator_requests.ts): the
    // client-side persona switcher never writes userType/isCustomer/roles to
    // Firestore, only activeTestPersona — so a server-verified sandbox account
    // currently switched into the customer persona must be recognized here too.
    const isSuperTestAccount = data.isTestAccount === true && data.isSuperTestAccount === true;
    const persona = String(data.activeTestPersona ?? '').trim().toLowerCase();
    if (isSuperTestAccount && (persona === 'customer' || persona === 'corporate_requester')) {
        return true;
    }
    return false;
}
function isProfileComplete(data) {
    if (data.profileCompleted === true)
        return true;
    const firstName = String(data.firstName ?? '').trim();
    const lastName = String(data.lastName ?? '').trim();
    if (firstName.length >= 2 && lastName.length >= 2)
        return true;
    // Guest/quick-start customers (phone-verified sign-in, no name yet) may
    // still create a job — resolvePublicName() falls back to 'Müşteri' for
    // display, and actual publishing still separately requires phone
    // verification via assertCustomerCanPublishJob below.
    const phone = String(data.phoneNumber ?? data.phoneNumberE164 ?? '').trim();
    return phone.length >= 8;
}
function resolvePublicName(data) {
    const publicDisplay = String(data.publicDisplayName ?? '').trim();
    if (publicDisplay)
        return publicDisplay;
    const displayName = String(data.displayName ?? '').trim();
    if (displayName)
        return displayName;
    const firstName = String(data.firstName ?? '').trim();
    const lastName = String(data.lastName ?? '').trim();
    if (firstName || lastName)
        return `${firstName} ${lastName}`.trim();
    return 'Müşteri';
}
function pickIntakeFields(input) {
    const picked = {};
    for (const key of INTAKE_FIELD_KEYS) {
        if (!(key in input))
            continue;
        const value = input[key];
        if (value == null)
            continue;
        if (typeof value === 'string' && value.trim().length === 0)
            continue;
        picked[key] = value;
    }
    return picked;
}
/**
 * "Cleanza Halletsin": the customer asks Cleanza to collect prices itself.
 * The job is hidden from every provider/operator feed (bids are refused via
 * visibleToNormalProviders=false); staff quote it through
 * dispatchJobToInternalTeam.
 *
 * `operationalOwner` is the server-read users.assistedBookingEnabled flag
 * (Cleanza's own booking account). Only such jobs offer the CRM "invite usta"
 * action; inviteProviderToCleanzaJob re-checks the flag itself.
 */
function cleanzaManagedJobPatch(requested, operationalOwner = false) {
    if (requested !== true)
        return {};
    return {
        ...(operationalOwner ? { cleanzaOperationalJob: true } : {}),
        cleanzaManaged: true,
        visibleToNormalProviders: false,
        visibleToDiscoveryProviders: false,
        visibleToDiscoveryOperators: false,
    };
}
function removeUndefinedDeep(value) {
    if (value === undefined || value === null)
        return undefined;
    if (Array.isArray(value)) {
        return value
            .map((item) => removeUndefinedDeep(item))
            .filter((item) => item !== undefined);
    }
    if (typeof value === 'object') {
        // Firestore's own values (Timestamp, serverTimestamp()) must pass untouched:
        // copying one field by field saved createdAt as an empty map.
        const proto = Object.getPrototypeOf(value);
        if (proto !== Object.prototype && proto !== null)
            return value;
        const obj = value;
        const next = {};
        for (const [key, nested] of Object.entries(obj)) {
            const cleaned = removeUndefinedDeep(nested);
            if (cleaned !== undefined)
                next[key] = cleaned;
        }
        return next;
    }
    return value;
}
function validateMedia(media) {
    if (!Array.isArray(media) || media.length === 0) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'invalid_payload',
            message: 'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
            debug: { field: 'media', issue: 'empty' },
        });
    }
    const normalized = [];
    for (const item of media) {
        if (!item || typeof item !== 'object')
            continue;
        const obj = item;
        const url = String(obj.url ?? '').trim();
        if (!url.startsWith('https://firebasestorage.googleapis.com/') &&
            !url.startsWith('https://storage.googleapis.com/') &&
            !url.startsWith('http://localhost') &&
            !url.startsWith('http://127.0.0.1')) {
            (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
                reasonCode: 'invalid_payload',
                message: 'Fotoğraf/video yüklenemedi. Lütfen tekrar dene.',
                debug: { field: 'media.url', url },
            });
        }
        normalized.push({
            type: String(obj.type ?? 'image'),
            url,
            storagePath: String(obj.storagePath ?? ''),
            fileName: String(obj.fileName ?? ''),
            contentType: String(obj.contentType ?? ''),
            sizeBytes: Number(obj.sizeBytes ?? 0),
            uploadedAt: (0, admin_sdk_1.adminTimestamp)().now(),
        });
    }
    if (normalized.length === 0) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'invalid_payload',
            message: 'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
            debug: { field: 'media', issue: 'no_valid_items' },
        });
    }
    return normalized;
}
async function handleCreateCustomerJobRequest(request) {
    (0, app_check_policy_1.observeAppCheckToken)(request, 'createCustomerJobRequest');
    const input = (request.data ?? {});
    const ctx = (0, job_create_errors_1.jobCreateContext)(input);
    console.log('CREATE_CUSTOMER_JOB_REQUEST_ENTERED', {
        uid: request.auth?.uid ?? null,
        email: request.auth?.token?.email ?? null,
        payloadKeys: Object.keys(input),
        mediaCount: Array.isArray(input.media) ? input.media.length : 0,
        ...ctx,
    });
    if (!request.auth?.uid) {
        (0, job_create_errors_1.throwJobCreateError)('unauthenticated', {
            reasonCode: 'unauthenticated',
            message: 'Giriş gerekli.',
            debug: { auth: 'missing' },
        });
    }
    const uid = request.auth.uid;
    console.log('CUSTOMER_CREATE_DEBUG_USER', {
        uid,
        email: request.auth.token.email ?? null,
    });
    const userSnap = await (0, admin_sdk_1.adminFirestore)().collection('users').doc(uid).get();
    let user;
    if (!userSnap.exists) {
        // Guest/quick-start entry: a phone-verified Firebase Auth user with no
        // Firestore profile yet (skipped full registration — see job_create_v2
        // "kayıtsız iş oluşturma" flow). Auto-provision a minimal customer
        // profile instead of blocking; real publishing rights still separately
        // require phone verification via assertCustomerCanPublishJob below.
        const guestPhone = String(request.auth.token.phone_number ?? '').trim();
        if (!guestPhone) {
            console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'missing_user_doc');
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'missing_customer_profile',
                message: 'Bu işlem için müşteri hesabı gerekir.',
                debug: { usersDoc: 'missing' },
                ...ctx,
            });
        }
        user = {
            uid,
            userType: 'customer',
            isCustomer: true,
            phoneNumber: guestPhone,
            profileCompleted: false,
            guestCreated: true,
            createdAt: (0, admin_sdk_1.adminFieldValue)().serverTimestamp(),
        };
        await (0, admin_sdk_1.adminFirestore)().collection('users').doc(uid).set(user, { merge: true });
        console.log('CUSTOMER_CREATE_DEBUG_GUEST_PROFILE_PROVISIONED', { uid });
    }
    else {
        user = userSnap.data();
    }
    const rateLimit = (0, approved_sandbox_test_policy_1.createJobRateLimitForUser)(user);
    await (0, abuse_rate_limit_1.assertUserRateLimit)({
        subjectId: uid,
        action: 'createCustomerJobRequest',
        ...rateLimit,
    });
    if (!isCustomerUser(user)) {
        console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'not_customer');
        (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
            reasonCode: 'missing_customer_profile',
            message: 'Bu işlem için müşteri hesabı gerekir.',
            debug: {
                userType: user.userType,
                roles: user.roles,
                isCustomer: user.isCustomer,
                isTestAccount: user.isTestAccount,
                isSuperTestAccount: user.isSuperTestAccount,
                activeTestPersona: user.activeTestPersona,
            },
            ...ctx,
        });
    }
    if (!isProfileComplete(user)) {
        console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'profile_incomplete');
        (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
            reasonCode: 'missing_customer_profile',
            message: 'Devam etmek için ad ve soyad bilgilerinizi tamamlayın.',
            debug: { profileCompleted: user.profileCompleted },
            ...ctx,
        });
    }
    const inputTestRunId = String(input.testRunId ?? '').trim();
    const activeRunId = String(user.activeSuperTestRunId ?? '').trim();
    const actorKey = String(input.actorKey ?? '').trim();
    const sandbox = (0, customer_job_create_sandbox_context_1.resolveCustomerJobCreateSandboxContext)(user, uid, input);
    if (sandbox.isSuperTestIsolation) {
        if (user.isTestAccount !== true || user.isSuperTestAccount !== true) {
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'super_test_boundary',
                message: 'Bu işlem yalnızca Super Test hesabı ile yapılabilir.',
            });
        }
        if (!activeRunId) {
            console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'super_test_run_missing', {
                hasInputRun: Boolean(inputTestRunId),
            });
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'super_test_run_missing',
                message: 'Aktif Super Test oturumu hazırlanamadı. Form bilgileriniz korundu.',
                debug: {
                    submittedPresent: Boolean(inputTestRunId),
                    activePresent: false,
                },
            });
        }
        if (!inputTestRunId || inputTestRunId !== activeRunId) {
            console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'super_test_run_mismatch', {
                submittedPresent: Boolean(inputTestRunId),
                activePresent: Boolean(activeRunId),
                match: false,
            });
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'super_test_run_mismatch',
                message: 'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.',
                debug: {
                    submittedPresent: Boolean(inputTestRunId),
                    activePresent: Boolean(activeRunId),
                    match: false,
                },
            });
        }
        if (actorKey && actorKey !== 'supertest:customer') {
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: 'super_test_actor_mismatch',
                message: 'Bu işlem için müşteri test rolü gerekli.',
            });
        }
    }
    await (0, legal_acceptance_assert_1.assertLegalRequirements)({
        uid,
        actionKey: legal_acceptance_assert_1.LegalProtectedAction.customerRequestSubmit,
        isTestData: sandbox.legalIsTestData,
        testRunId: sandbox.legalTestRunId,
        scope: {
            categoryId: ctx.categoryId || undefined,
            serviceId: ctx.serviceId || (0, discovery_rules_1.deriveServiceId)(ctx.serviceName) || undefined,
        },
    });
    const city = ctx.city;
    const district = ctx.district;
    const neighborhood = ctx.neighborhood || district;
    const categoryId = ctx.categoryId;
    const categoryName = ctx.categoryName;
    const serviceName = ctx.serviceName;
    const serviceId = ctx.serviceId || (0, discovery_rules_1.deriveServiceId)(serviceName);
    const description = String(input.description ?? '').trim();
    const fullAddress = String(input.fullAddress ?? '').trim();
    const isEmergency = input.isEmergency === true;
    const clientRequiresDiscovery = input.requiresDiscovery === true;
    const phoneState = await (0, phone_verification_core_1.loadTrustedPhoneState)(uid, request.auth?.token?.phone_number ?? undefined);
    let phoneVerified = phoneState.phoneVerified;
    // A separate customer account shares its number with the usta or staff account that holds the claim.
    if (phoneVerified && phoneState.phoneNumberE164 && !(0, phone_identity_registry_1.isSeparateBuyerUid)(uid)) {
        try {
            await (0, phone_identity_registry_1.claimVerifiedPhoneIdentity)({
                uid,
                phoneE164: phoneState.phoneNumberE164,
                roles: ['customer'],
            });
        }
        catch (error) {
            if (error instanceof https_1.HttpsError &&
                error.details?.reasonCode === 'phone_identity_conflict') {
                (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                    reasonCode: 'phone_identity_conflict',
                    message: error.message,
                    ...ctx,
                });
            }
        }
    }
    // Publishing to marketplace requires verified phone; drafts stay pending_phone_verification.
    const wantsPublish = input.publish !== false && input.saveAsDraft !== true;
    if (wantsPublish && !phoneVerified) {
        await (0, phone_verification_core_1.assertCustomerCanPublishJob)(uid, request.auth?.token?.phone_number ?? undefined, { isEmergency });
        phoneVerified = true;
    }
    // An order at an usta's fixed price: the usta is asked at once, so no draft without a proven phone.
    const isFixedPriceOrder = input.fixedPriceOrder != null;
    if (isFixedPriceOrder && !phoneVerified) {
        (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
            reasonCode: 'phone_verification_required',
            message: 'Sipariş vermek için telefon numaranızı doğrulayın.',
            ...ctx,
        });
    }
    const jobId = String(input.jobId ?? '').trim() || (0, admin_sdk_1.adminFirestore)().collection('jobs').doc().id;
    console.log('CUSTOMER_CREATE_DEBUG_LOCATION', { city, district, neighborhood });
    console.log('CUSTOMER_CREATE_DEBUG_CATEGORY', { categoryId, categoryName });
    console.log('CUSTOMER_CREATE_DEBUG_SERVICE', { serviceId, serviceName });
    if (!categoryId && !categoryName) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'missing_category',
            message: 'Hizmet kategorisi seçilemedi.',
            ...ctx,
        });
    }
    if (city.length < 2 || district.length < 2) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'missing_location',
            message: 'Önce hizmet konumunuzu seçin.',
            ...ctx,
        });
    }
    if (description.length < 8) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'invalid_payload',
            message: 'İş açıklaması en az 8 karakter olmalıdır.',
            debug: { descriptionLength: description.length },
            ...ctx,
        });
    }
    if (fullAddress.length < 10) {
        (0, job_create_errors_1.throwJobCreateError)('invalid-argument', {
            reasonCode: 'invalid_payload',
            message: 'Tam adres bilgisi eksik veya geçersiz.',
            debug: { fullAddressLength: fullAddress.length },
            ...ctx,
        });
    }
    let marketCategoryOverrides = {};
    let marketOpenedByUsta = false;
    try {
        const marketResult = await (0, usta_opening_1.assertServiceRequestAllowed)({
            city,
            district,
            categoryId: categoryId || categoryName,
            needsSiteVisit: clientRequiresDiscovery || (0, discovery_rules_1.requiresDiscoveryForJob)({ categoryId, categoryName, serviceId, serviceName }),
            action: isEmergency ? 'emergency_job' : 'normal_job',
            environment: sandbox.sandboxEnvironment,
            testRunId: sandbox.sandboxTestRunId,
            sandboxReadsLiveMarket: true,
        });
        marketCategoryOverrides = marketResult.categoryOverrides;
        marketOpenedByUsta = marketResult.openedByUsta;
    }
    catch (error) {
        if (!isFixedPriceOrder || !(error instanceof https_1.HttpsError) || error.code !== 'failed-precondition') {
            const message = error instanceof Error ? error.message : resolve_service_availability_1.UNAVAILABLE_MESSAGE;
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode: isEmergency ? 'market_emergency_denied' : 'market_location_denied',
                message,
                ...ctx,
            });
        }
        // The usta who wrote this price opens the district for the order (fixed_price_orders.ts).
        const details = error.details;
        marketCategoryOverrides = details?.categoryOverrides ?? {};
    }
    const media = validateMedia(input.media);
    const fixedPrice = isFixedPriceOrder
        ? await (0, fixed_price_orders_1.prepareFixedPriceOrder)({
            jobId,
            customerId: uid,
            customer: user,
            city,
            district,
            neighborhood,
            testRunId: sandbox.jobSandboxTestRunId,
            categoryOverrides: marketCategoryOverrides,
            raw: input.fixedPriceOrder,
        })
        : null;
    // The usta of an order is already known and checked, so there is nobody to look for.
    const availability = fixedPrice
        ? { available: true, reasonCode: 'available', message: null, requiresDiscovery: false, matchedProviderIds: [], matchedProviderCount: 1 }
        : await (0, resolve_service_availability_1.resolveServiceAvailability)({
            city,
            district,
            neighborhood,
            categoryId: categoryId || categoryName,
            categoryName: categoryName || categoryId,
            serviceId: serviceId || undefined,
            serviceName: serviceName || undefined,
            categoryMetadata: input.categoryMetadata && typeof input.categoryMetadata === 'object'
                ? input.categoryMetadata
                : null,
            requiresDiscoveryHint: clientRequiresDiscovery,
            trace: true,
            environment: sandbox.sandboxEnvironment,
            testRunId: sandbox.sandboxTestRunId,
            skipMarketCheck: true,
            categoryOverrides: marketCategoryOverrides,
        });
    console.log('CUSTOMER_CREATE_DEBUG_MATCHED_PROVIDERS', {
        count: availability.matchedProviderIds.length,
        ids: availability.matchedProviderIds,
        requiresDiscovery: availability.requiresDiscovery,
    });
    if (!availability.available) {
        const requiresDiscoveryFlow = clientRequiresDiscovery || availability.requiresDiscovery;
        // Super Test / sandbox: allow direct (non-discovery) create when no live
        // provider roster matches — same UID offers as provider_normal persona.
        if (!(sandbox.sandboxAvailabilityBypass && !requiresDiscoveryFlow) &&
            !requiresDiscoveryFlow) {
            console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', availability.reasonCode);
            const reasonCode = availability.reasonCode === 'no_discovery_provider'
                ? 'no_discovery_provider'
                : 'no_provider';
            (0, job_create_errors_1.throwJobCreateError)('failed-precondition', {
                reasonCode,
                message: availability.message ??
                    (availability.requiresDiscovery ? resolve_service_availability_1.DISCOVERY_UNAVAILABLE_MESSAGE : resolve_service_availability_1.UNAVAILABLE_MESSAGE),
                matchedProviderCount: availability.matchedProviderCount,
                matchedProviderIds: availability.matchedProviderIds,
                ...ctx,
                categoryId: categoryId || categoryName,
                categoryName: categoryName || categoryId,
                serviceId,
                serviceName,
            });
        }
        console.log('CUSTOMER_CREATE_SUPERTEST_DIRECT_AVAILABILITY_BYPASS', {
            uid,
            reasonCode: availability.reasonCode,
        });
    }
    const requiresDiscovery = !fixedPrice && (clientRequiresDiscovery || availability.requiresDiscovery);
    const publicLocation = (0, job_private_data_1.buildPublicLocationText)({ city, district, neighborhood });
    // Assisted-booking override (18 Kasım 2026, Tolga'nın talimatı): server-verified
    // per-account flag, never a client-supplied one — only the one account this was
    // enabled for (via a direct Firestore write, not reachable by any client path) can
    // submit a job under a different customer-facing name. Every other account keeps
    // getting its own live profile name exactly as before.
    const assistedCustomerName = user.assistedBookingEnabled === true
        ? String(input.customerName ?? '').trim()
        : '';
    const publicName = assistedCustomerName || resolvePublicName(user);
    const customerEmail = String(user.email ?? request.auth.token.email ?? '').trim();
    const customerPhone = phoneVerified
        ? String(input.customerPhone ?? user.phoneNumber ?? user.phoneNumberE164 ?? '').trim()
        : '';
    // Canonical open discovery parent status (selectDiscoveryOperator +
    // DiscoveryOpenRequestHelper). Legacy alias discovery_required is not used
    // for new creates — it blocked operator selection on live Phase 03 runs.
    const discoveryStatus = requiresDiscovery
        ? 'discovery_request_open'
        : 'open';
    const initialStatus = phoneVerified
        ? discoveryStatus
        : 'pending_phone_verification';
    const offerStatus = requiresDiscovery ? 'locked_until_discovery' : 'waiting_offers';
    const categoryLabel = categoryName || categoryId;
    const FieldValue = (0, admin_sdk_1.adminFieldValue)();
    console.log('JOB_DOC_BUILD_STARTED', { jobId, uid, requiresDiscovery });
    const payload = {
        id: jobId,
        customerId: uid,
        userId: uid,
        customerName: publicName,
        customerPublicName: publicName,
        source: 'customer_app',
        phoneVerified,
        city,
        district,
        neighborhood,
        category: categoryLabel,
        categoryId: categoryId || categoryName,
        categoryName: categoryLabel,
        serviceId: serviceId || (0, discovery_rules_1.deriveServiceId)(serviceName),
        serviceName: serviceName || categoryLabel,
        description,
        title: String(input.title ?? categoryLabel).trim() || categoryLabel,
        status: initialStatus,
        offerStatus,
        paymentStatus: 'not_paid',
        requiresDiscovery,
        discoveryRequired: requiresDiscovery,
        discoveryReportCompleted: false,
        visibleToDiscoveryProviders: requiresDiscovery,
        visibleToDiscoveryOperators: requiresDiscovery,
        visibleToNormalProviders: !requiresDiscovery,
        addressLocked: true,
        fullAddressHidden: true,
        fullAddressLocked: true,
        addressHiddenUntilPayment: true,
        publicLocationText: publicLocation,
        approximateLocationText: publicLocation,
        locationText: publicLocation,
        location: publicLocation,
        fullAddress,
        privateLocation: fullAddress,
        addressLine: fullAddress,
        media,
        mediaCount: media.length,
        hasMedia: true,
        photosRequiredStatus: 'completed',
        mediaUploadedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        ...pickIntakeFields(input),
    };
    if (requiresDiscovery) {
        payload.discoveryStatus = 'waiting_operator_requests';
    }
    // Lets the payment through later although the district itself is closed (iyzico_checkout.ts).
    if (marketOpenedByUsta)
        payload.marketOpenedBy = usta_opening_1.MARKET_OPENED_BY_USTA;
    if (customerEmail)
        payload.customerEmail = customerEmail;
    if (customerPhone)
        payload.customerPhone = customerPhone;
    if (user.isTestAccount === true) {
        payload.isTestAccount = true;
        if ((0, text_normalize_1.hasText)(user.createdFor))
            payload.createdFor = user.createdFor;
    }
    if (sandbox.markJobAsSandboxData) {
        payload.isTestData = true;
        if (sandbox.jobSandboxTestRunId) {
            payload.testRunId = sandbox.jobSandboxTestRunId;
        }
        if (sandbox.isSuperTestIsolation) {
            payload.customerActorKey = 'supertest:customer';
        }
    }
    const scheduledDateRaw = input.scheduledDate;
    if (scheduledDateRaw != null && String(scheduledDateRaw).trim().length > 0) {
        const parsed = new Date(String(scheduledDateRaw));
        if (!Number.isNaN(parsed.getTime())) {
            payload.scheduledDate = (0, admin_sdk_1.adminTimestamp)().fromDate(parsed);
        }
    }
    console.log('JOB_DOC_BUILD_KEYS', Object.keys(payload));
    const publicPayload = removeUndefinedDeep({ ...payload });
    const projectRisk = (0, project_desk_core_1.classifyProjectRisk)({
        description,
        title: String(input.title ?? categoryLabel).trim() || categoryLabel,
        categoryId: categoryId || categoryName,
        categoryName: categoryLabel,
        serviceId: serviceId || undefined,
        serviceName: serviceName || categoryLabel,
        budgetMin: Number(input.budgetMin),
        budgetMax: Number(input.budgetMax),
        propertyType: String(input.propertyType ?? ''),
        answers: input.answers && typeof input.answers === 'object'
            ? input.answers
            : undefined,
        categories: Array.isArray(input.categories)
            ? input.categories.map((c) => String(c))
            : undefined,
        durationDaysEstimate: Number(input.estimatedDurationDays ?? input.durationDaysEstimate ?? 0),
        requiresSiteInspection: input.requiresSiteInspection === true,
        commercialProperty: input.commercialProperty === true,
    });
    if (!fixedPrice)
        Object.assign(publicPayload, (0, project_desk_core_1.buildProjectDeskJobPatch)(projectRisk));
    // Applied last so no earlier patch can re-open a managed job or an order to providers.
    Object.assign(publicPayload, fixedPrice
        ? fixedPrice.jobPatch
        : cleanzaManagedJobPatch(input.cleanzaManaged, user.assistedBookingEnabled === true));
    const effectiveStatus = String(publicPayload.status ?? initialStatus);
    const effectiveOfferStatus = String(publicPayload.offerStatus ?? offerStatus);
    const privatePayload = (0, job_private_data_1.extractPrivateCustomerData)(publicPayload, uid);
    (0, job_private_data_1.stripPublicSensitiveFields)(publicPayload);
    const jobRef = (0, admin_sdk_1.adminFirestore)().collection('jobs').doc(jobId);
    const existing = await jobRef.get();
    if (existing.exists) {
        const existingData = existing.data();
        if (String(existingData?.customerId ?? '') === uid) {
            console.log('JOB_DOC_CREATE_IDEMPOTENT_REUSE', { jobId, uid });
            return {
                success: true,
                jobId,
                status: String(existingData?.status ?? effectiveStatus),
                offerStatus: String(existingData?.offerStatus ?? effectiveOfferStatus),
                requiresDiscovery: existingData?.requiresDiscovery === true || requiresDiscovery,
                needsPhoneVerification: !phoneVerified,
                matchedProviderCount: availability.matchedProviderCount,
                reasonCode: 'available',
                reused: true,
            };
        }
        (0, job_create_errors_1.throwJobCreateError)('already-exists', {
            reasonCode: 'job_create_failed',
            message: 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
            debug: { jobId, issue: 'job_id_exists' },
            ...ctx,
        });
    }
    console.log('JOB_DOC_CREATE_STARTED', { jobId });
    const jobEnvironment = sandbox.sandboxEnvironment;
    await (0, customer_open_jobs_policy_1.assertCustomerOpenJobLimit)(uid, jobEnvironment, user);
    const FieldValueForUser = (0, admin_sdk_1.adminFieldValue)();
    try {
        const batch = (0, admin_sdk_1.adminFirestore)().batch();
        batch.set(jobRef, publicPayload);
        batch.set(jobRef.collection('private').doc('customer'), {
            ...privatePayload,
            userId: uid,
            updatedAt: FieldValueForUser.serverTimestamp(),
        });
        if (fixedPrice)
            batch.set((0, admin_sdk_1.adminFirestore)().collection(fixed_price_orders_1.FIXED_PRICE_ORDERS).doc(jobId), fixedPrice.order);
        await batch.commit();
    }
    catch (error) {
        console.error('JOB_DOC_CREATE_FAILED', { jobId, error });
        (0, job_create_errors_1.throwJobCreateError)('internal', {
            reasonCode: 'job_create_failed',
            message: 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
            debug: {
                jobId,
                error: error instanceof Error ? error.message : String(error),
            },
            ...ctx,
        });
    }
    console.log('JOB_DOC_CREATE_SUCCESS', { jobId, status: effectiveStatus, offerStatus: effectiveOfferStatus });
    const { setCustomerActiveFlow } = await Promise.resolve().then(() => __importStar(require('./customer_active_flow')));
    const flowType = requiresDiscovery ? 'discovery_request' : 'normal_job';
    await setCustomerActiveFlow({
        customerId: uid,
        jobId,
        projectId: jobId,
        flowType,
    });
    return {
        success: true,
        jobId,
        status: effectiveStatus,
        offerStatus: effectiveOfferStatus,
        requiresDiscovery,
        needsPhoneVerification: !phoneVerified,
        matchedProviderCount: availability.matchedProviderCount,
        reasonCode: 'available',
        projectClassification: projectRisk.classification,
        projectDeskReview: !fixedPrice && projectRisk.marketplaceBlocked,
    };
}
exports.createCustomerJobRequest = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    try {
        return await handleCreateCustomerJobRequest(request);
    }
    catch (error) {
        if (error instanceof https_1.HttpsError)
            throw error;
        console.error('CREATE_CUSTOMER_JOB_REQUEST_UNCAUGHT', error);
        throw new https_1.HttpsError('internal', 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.', {
            reasonCode: 'internal',
            message: 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
            debug: {
                error: error instanceof Error ? error.message : String(error),
            },
        });
    }
});
exports.__createCustomerJobRequestTestHelpers = { isCustomerUser, removeUndefinedDeep };
