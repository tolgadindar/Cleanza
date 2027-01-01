import { CallableRequest, HttpsError, onCall } from 'firebase-functions/v2/https';

import { adminFieldValue, adminFirestore, adminTimestamp } from '../test_accounts/admin_sdk';
import { assertLegalRequirements, LegalProtectedAction } from '../legal/legal_acceptance_assert';
import { deriveServiceId, requiresDiscoveryForJob } from './discovery_rules';
import { jobCreateContext, throwJobCreateError } from './job_create_errors';
import {
  buildPublicLocationText,
  extractPrivateCustomerData,
  stripPublicSensitiveFields,
} from './job_private_data';
import {
  DISCOVERY_UNAVAILABLE_MESSAGE,
  resolveServiceAvailability,
  UNAVAILABLE_MESSAGE,
} from './resolve_service_availability';
import { assertServiceRequestAllowed, MARKET_OPENED_BY_USTA } from './usta_opening';
import { hasText } from './text_normalize';
import { assertCustomerOpenJobLimit } from './customer_open_jobs_policy';
import {
  assertCustomerCanPublishJob,
  loadTrustedPhoneState,
} from '../identity/phone_verification_core';
import { claimVerifiedPhoneIdentity, isSeparateBuyerUid } from '../identity/phone_identity_registry';
import { assertUserRateLimit } from '../security/abuse_rate_limit';
import { observeAppCheckToken } from '../security/app_check_policy';
import {
  buildProjectDeskJobPatch,
  classifyProjectRisk,
} from './project_desk_core';
import { FIXED_PRICE_ORDERS, prepareFixedPriceOrder } from './fixed_price_orders';
import { resolveCustomerJobCreateSandboxContext } from './customer_job_create_sandbox_context';
import { createJobRateLimitForUser } from '../test_accounts/approved_sandbox_test_policy';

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

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item ?? '').trim()).filter((item) => item.length > 0);
}

function isCustomerUser(data: Record<string, unknown>): boolean {
  const userType = String(data.userType ?? '').trim().toLowerCase();
  if (userType === 'customer') return true;
  if (data.isCustomer === true) return true;
  const roles = stringList(data.roles).map((role) => role.toLowerCase());
  if (roles.includes('customer')) return true;
  // SuperTest persona overlay (mirrors discovery_operator_requests.ts): the
  // client-side persona switcher never writes userType/isCustomer/roles to
  // Firestore, only activeTestPersona — so a server-verified sandbox account
  // currently switched into the customer persona must be recognized here too.
  const isSuperTestAccount =
    data.isTestAccount === true && data.isSuperTestAccount === true;
  const persona = String(data.activeTestPersona ?? '').trim().toLowerCase();
  if (isSuperTestAccount && (persona === 'customer' || persona === 'corporate_requester')) {
    return true;
  }
  return false;
}

function isProfileComplete(data: Record<string, unknown>): boolean {
  if (data.profileCompleted === true) return true;
  const firstName = String(data.firstName ?? '').trim();
  const lastName = String(data.lastName ?? '').trim();
  if (firstName.length >= 2 && lastName.length >= 2) return true;
  // Guest/quick-start customers (phone-verified sign-in, no name yet) may
  // still create a job — resolvePublicName() falls back to 'Müşteri' for
  // display, and actual publishing still separately requires phone
  // verification via assertCustomerCanPublishJob below.
  const phone = String(data.phoneNumber ?? data.phoneNumberE164 ?? '').trim();
  return phone.length >= 8;
}

function resolvePublicName(data: Record<string, unknown>): string {
  const publicDisplay = String(data.publicDisplayName ?? '').trim();
  if (publicDisplay) return publicDisplay;
  const displayName = String(data.displayName ?? '').trim();
  if (displayName) return displayName;
  const firstName = String(data.firstName ?? '').trim();
  const lastName = String(data.lastName ?? '').trim();
  if (firstName || lastName) return `${firstName} ${lastName}`.trim();
  return 'Müşteri';
}

function pickIntakeFields(input: Record<string, unknown>): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const key of INTAKE_FIELD_KEYS) {
    if (!(key in input)) continue;
    const value = input[key];
    if (value == null) continue;
    if (typeof value === 'string' && value.trim().length === 0) continue;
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
export function cleanzaManagedJobPatch(
  requested: unknown,
  operationalOwner = false,
): Record<string, unknown> {
  if (requested !== true) return {};
  return {
    ...(operationalOwner ? { cleanzaOperationalJob: true } : {}),
    cleanzaManaged: true,
    visibleToNormalProviders: false,
    visibleToDiscoveryProviders: false,
    visibleToDiscoveryOperators: false,
  };
}

function removeUndefinedDeep(value: unknown): unknown {
  if (value === undefined || value === null) return undefined;
  if (Array.isArray(value)) {
    return value
      .map((item) => removeUndefinedDeep(item))
      .filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    // Firestore's own values (Timestamp, serverTimestamp()) must pass untouched:
    // copying one field by field saved createdAt as an empty map.
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return value;
    const obj = value as Record<string, unknown>;
    const next: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(obj)) {
      const cleaned = removeUndefinedDeep(nested);
      if (cleaned !== undefined) next[key] = cleaned;
    }
    return next;
  }
  return value;
}

function validateMedia(media: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(media) || media.length === 0) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'invalid_payload',
      message:
        'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
      debug: { field: 'media', issue: 'empty' },
    });
  }

  const normalized: Array<Record<string, unknown>> = [];
  for (const item of media) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = String(obj.url ?? '').trim();
    if (
      !url.startsWith('https://firebasestorage.googleapis.com/') &&
      !url.startsWith('https://storage.googleapis.com/') &&
      !url.startsWith('http://localhost') &&
      !url.startsWith('http://127.0.0.1')
    ) {
      throwJobCreateError('invalid-argument', {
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
      uploadedAt: adminTimestamp().now(),
    });
  }

  if (normalized.length === 0) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'invalid_payload',
      message:
        'Ustanın doğru teklif verebilmesi için en az 1 fotoğraf veya video eklemelisin.',
      debug: { field: 'media', issue: 'no_valid_items' },
    });
  }

  return normalized;
}

export async function handleCreateCustomerJobRequest(request: CallableRequest) {
  observeAppCheckToken(request, 'createCustomerJobRequest');
  const input = (request.data ?? {}) as Record<string, unknown>;
  const ctx = jobCreateContext(input);

  console.log('CREATE_CUSTOMER_JOB_REQUEST_ENTERED', {
    uid: request.auth?.uid ?? null,
    email: request.auth?.token?.email ?? null,
    payloadKeys: Object.keys(input),
    mediaCount: Array.isArray(input.media) ? input.media.length : 0,
    ...ctx,
  });

  if (!request.auth?.uid) {
    throwJobCreateError('unauthenticated', {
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

  const userSnap = await adminFirestore().collection('users').doc(uid).get();
  let user: Record<string, unknown>;
  if (!userSnap.exists) {
    // Guest/quick-start entry: a phone-verified Firebase Auth user with no
    // Firestore profile yet (skipped full registration — see job_create_v2
    // "kayıtsız iş oluşturma" flow). Auto-provision a minimal customer
    // profile instead of blocking; real publishing rights still separately
    // require phone verification via assertCustomerCanPublishJob below.
    const guestPhone = String(request.auth.token.phone_number ?? '').trim();
    if (!guestPhone) {
      console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'missing_user_doc');
      throwJobCreateError('failed-precondition', {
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
      createdAt: adminFieldValue().serverTimestamp(),
    };
    await adminFirestore().collection('users').doc(uid).set(user, { merge: true });
    console.log('CUSTOMER_CREATE_DEBUG_GUEST_PROFILE_PROVISIONED', { uid });
  } else {
    user = userSnap.data() as Record<string, unknown>;
  }

  const rateLimit = createJobRateLimitForUser(user);
  await assertUserRateLimit({
    subjectId: uid,
    action: 'createCustomerJobRequest',
    ...rateLimit,
  });
  if (!isCustomerUser(user)) {
    console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'not_customer');
    throwJobCreateError('failed-precondition', {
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
    throwJobCreateError('failed-precondition', {
      reasonCode: 'missing_customer_profile',
      message: 'Devam etmek için ad ve soyad bilgilerinizi tamamlayın.',
      debug: { profileCompleted: user.profileCompleted },
      ...ctx,
    });
  }

  const inputTestRunId = String(input.testRunId ?? '').trim();
  const activeRunId = String(user.activeSuperTestRunId ?? '').trim();
  const actorKey = String(input.actorKey ?? '').trim();
  const sandbox = resolveCustomerJobCreateSandboxContext(user, uid, input);

  if (sandbox.isSuperTestIsolation) {
    if (user.isTestAccount !== true || user.isSuperTestAccount !== true) {
      throwJobCreateError('failed-precondition', {
        reasonCode: 'super_test_boundary',
        message: 'Bu işlem yalnızca Super Test hesabı ile yapılabilir.',
      });
    }
    if (!activeRunId) {
      console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', 'super_test_run_missing', {
        hasInputRun: Boolean(inputTestRunId),
      });
      throwJobCreateError('failed-precondition', {
        reasonCode: 'super_test_run_missing',
        message:
          'Aktif Super Test oturumu hazırlanamadı. Form bilgileriniz korundu.',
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
      throwJobCreateError('failed-precondition', {
        reasonCode: 'super_test_run_mismatch',
        message:
          'Aktif test oturumu güncellendi. Bilgileriniz korundu; lütfen tekrar deneyin.',
        debug: {
          submittedPresent: Boolean(inputTestRunId),
          activePresent: Boolean(activeRunId),
          match: false,
        },
      });
    }
    if (actorKey && actorKey !== 'supertest:customer') {
      throwJobCreateError('failed-precondition', {
        reasonCode: 'super_test_actor_mismatch',
        message: 'Bu işlem için müşteri test rolü gerekli.',
      });
    }
  }

  await assertLegalRequirements({
    uid,
    actionKey: LegalProtectedAction.customerRequestSubmit,
    isTestData: sandbox.legalIsTestData,
    testRunId: sandbox.legalTestRunId,
    scope: {
      categoryId: ctx.categoryId || undefined,
      serviceId: ctx.serviceId || deriveServiceId(ctx.serviceName) || undefined,
    },
  });

  const city = ctx.city;
  const district = ctx.district;
  const neighborhood = ctx.neighborhood || district;
  const categoryId = ctx.categoryId;
  const categoryName = ctx.categoryName;
  const serviceName = ctx.serviceName;
  const serviceId = ctx.serviceId || deriveServiceId(serviceName);
  const description = String(input.description ?? '').trim();
  const fullAddress = String(input.fullAddress ?? '').trim();
  const isEmergency = input.isEmergency === true;
  const clientRequiresDiscovery = input.requiresDiscovery === true;

  const phoneState = await loadTrustedPhoneState(
    uid,
    (request.auth?.token?.phone_number as string | undefined) ?? undefined,
  );
  let phoneVerified = phoneState.phoneVerified;
  // A separate customer account shares its number with the usta or staff account that holds the claim.
  if (phoneVerified && phoneState.phoneNumberE164 && !isSeparateBuyerUid(uid)) {
    try {
      await claimVerifiedPhoneIdentity({
        uid,
        phoneE164: phoneState.phoneNumberE164,
        roles: ['customer'],
      });
    } catch (error) {
      if (
        error instanceof HttpsError &&
        (error.details as { reasonCode?: string } | undefined)?.reasonCode === 'phone_identity_conflict'
      ) {
        throwJobCreateError('failed-precondition', {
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
    await assertCustomerCanPublishJob(
      uid,
      (request.auth?.token?.phone_number as string | undefined) ?? undefined,
      { isEmergency },
    );
    phoneVerified = true;
  }

  // An order at an usta's fixed price: the usta is asked at once, so no draft without a proven phone.
  const isFixedPriceOrder = input.fixedPriceOrder != null;
  if (isFixedPriceOrder && !phoneVerified) {
    throwJobCreateError('failed-precondition', {
      reasonCode: 'phone_verification_required',
      message: 'Sipariş vermek için telefon numaranızı doğrulayın.',
      ...ctx,
    });
  }

  const jobId = String(input.jobId ?? '').trim() || adminFirestore().collection('jobs').doc().id;

  console.log('CUSTOMER_CREATE_DEBUG_LOCATION', { city, district, neighborhood });
  console.log('CUSTOMER_CREATE_DEBUG_CATEGORY', { categoryId, categoryName });
  console.log('CUSTOMER_CREATE_DEBUG_SERVICE', { serviceId, serviceName });

  if (!categoryId && !categoryName) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'missing_category',
      message: 'Hizmet kategorisi seçilemedi.',
      ...ctx,
    });
  }
  if (city.length < 2 || district.length < 2) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'missing_location',
      message: 'Önce hizmet konumunuzu seçin.',
      ...ctx,
    });
  }
  if (description.length < 8) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'invalid_payload',
      message: 'İş açıklaması en az 8 karakter olmalıdır.',
      debug: { descriptionLength: description.length },
      ...ctx,
    });
  }
  if (fullAddress.length < 10) {
    throwJobCreateError('invalid-argument', {
      reasonCode: 'invalid_payload',
      message: 'Tam adres bilgisi eksik veya geçersiz.',
      debug: { fullAddressLength: fullAddress.length },
      ...ctx,
    });
  }

  let marketCategoryOverrides: Record<string, boolean> = {};
  let marketOpenedByUsta = false;
  try {
    const marketResult = await assertServiceRequestAllowed({
      city,
      district,
      categoryId: categoryId || categoryName,
      needsSiteVisit:
        clientRequiresDiscovery || requiresDiscoveryForJob({ categoryId, categoryName, serviceId, serviceName }),
      action: isEmergency ? 'emergency_job' : 'normal_job',
      environment: sandbox.sandboxEnvironment,
      testRunId: sandbox.sandboxTestRunId,
      sandboxReadsLiveMarket: true,
    });
    marketCategoryOverrides = marketResult.categoryOverrides;
    marketOpenedByUsta = marketResult.openedByUsta;
  } catch (error) {
    if (!isFixedPriceOrder || !(error instanceof HttpsError) || error.code !== 'failed-precondition') {
      const message = error instanceof Error ? error.message : UNAVAILABLE_MESSAGE;
      throwJobCreateError('failed-precondition', {
        reasonCode: isEmergency ? 'market_emergency_denied' : 'market_location_denied',
        message,
        ...ctx,
      });
    }
    // The usta who wrote this price opens the district for the order (fixed_price_orders.ts).
    const details = error.details as { categoryOverrides?: Record<string, boolean> } | undefined;
    marketCategoryOverrides = details?.categoryOverrides ?? {};
  }

  const media = validateMedia(input.media);
  const fixedPrice = isFixedPriceOrder
    ? await prepareFixedPriceOrder({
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
    : await resolveServiceAvailability({
    city,
    district,
    neighborhood,
    categoryId: categoryId || categoryName,
    categoryName: categoryName || categoryId,
    serviceId: serviceId || undefined,
    serviceName: serviceName || undefined,
    categoryMetadata:
      input.categoryMetadata && typeof input.categoryMetadata === 'object'
        ? (input.categoryMetadata as Record<string, unknown>)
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
    const requiresDiscoveryFlow =
      clientRequiresDiscovery || availability.requiresDiscovery;
    // Super Test / sandbox: allow direct (non-discovery) create when no live
    // provider roster matches — same UID offers as provider_normal persona.
    if (
      !(sandbox.sandboxAvailabilityBypass && !requiresDiscoveryFlow) &&
      !requiresDiscoveryFlow
    ) {
      console.log('CUSTOMER_CREATE_DEBUG_FAILURE_REASON', availability.reasonCode);
      const reasonCode =
        availability.reasonCode === 'no_discovery_provider'
          ? 'no_discovery_provider'
          : 'no_provider';
      throwJobCreateError('failed-precondition', {
        reasonCode,
        message:
          availability.message ??
          (availability.requiresDiscovery ? DISCOVERY_UNAVAILABLE_MESSAGE : UNAVAILABLE_MESSAGE),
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

  const requiresDiscovery =
    !fixedPrice && (clientRequiresDiscovery || availability.requiresDiscovery);
  const publicLocation = buildPublicLocationText({ city, district, neighborhood });
  // Assisted-booking override (18 Kasım 2026, Tolga'nın talimatı): server-verified
  // per-account flag, never a client-supplied one — only the one account this was
  // enabled for (via a direct Firestore write, not reachable by any client path) can
  // submit a job under a different customer-facing name. Every other account keeps
  // getting its own live profile name exactly as before.
  const assistedCustomerName =
    user.assistedBookingEnabled === true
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
  const FieldValue = adminFieldValue();

  console.log('JOB_DOC_BUILD_STARTED', { jobId, uid, requiresDiscovery });

  const payload: Record<string, unknown> = {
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
    serviceId: serviceId || deriveServiceId(serviceName),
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
  if (marketOpenedByUsta) payload.marketOpenedBy = MARKET_OPENED_BY_USTA;
  if (customerEmail) payload.customerEmail = customerEmail;
  if (customerPhone) payload.customerPhone = customerPhone;
  if (user.isTestAccount === true) {
    payload.isTestAccount = true;
    if (hasText(user.createdFor)) payload.createdFor = user.createdFor;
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
      payload.scheduledDate = adminTimestamp().fromDate(parsed);
    }
  }

  console.log('JOB_DOC_BUILD_KEYS', Object.keys(payload));

  const publicPayload = removeUndefinedDeep({ ...payload }) as Record<string, unknown>;
  const projectRisk = classifyProjectRisk({
    description,
    title: String(input.title ?? categoryLabel).trim() || categoryLabel,
    categoryId: categoryId || categoryName,
    categoryName: categoryLabel,
    serviceId: serviceId || undefined,
    serviceName: serviceName || categoryLabel,
    budgetMin: Number(input.budgetMin),
    budgetMax: Number(input.budgetMax),
    propertyType: String(input.propertyType ?? ''),
    answers:
      input.answers && typeof input.answers === 'object'
        ? (input.answers as Record<string, unknown>)
        : undefined,
    categories: Array.isArray(input.categories)
      ? (input.categories as unknown[]).map((c) => String(c))
      : undefined,
    durationDaysEstimate: Number(input.estimatedDurationDays ?? input.durationDaysEstimate ?? 0),
    requiresSiteInspection: input.requiresSiteInspection === true,
    commercialProperty: input.commercialProperty === true,
  });
  if (!fixedPrice) Object.assign(publicPayload, buildProjectDeskJobPatch(projectRisk));
  // Applied last so no earlier patch can re-open a managed job or an order to providers.
  Object.assign(
    publicPayload,
    fixedPrice
      ? fixedPrice.jobPatch
      : cleanzaManagedJobPatch(input.cleanzaManaged, user.assistedBookingEnabled === true),
  );
  const effectiveStatus = String(publicPayload.status ?? initialStatus);
  const effectiveOfferStatus = String(publicPayload.offerStatus ?? offerStatus);
  const privatePayload = extractPrivateCustomerData(publicPayload, uid);
  stripPublicSensitiveFields(publicPayload);

  const jobRef = adminFirestore().collection('jobs').doc(jobId);
  const existing = await jobRef.get();
  if (existing.exists) {
    const existingData = existing.data() as Record<string, unknown> | undefined;
    if (String(existingData?.customerId ?? '') === uid) {
      console.log('JOB_DOC_CREATE_IDEMPOTENT_REUSE', { jobId, uid });
      return {
        success: true,
        jobId,
        status: String(existingData?.status ?? effectiveStatus),
        offerStatus: String(existingData?.offerStatus ?? effectiveOfferStatus),
        requiresDiscovery:
          existingData?.requiresDiscovery === true || requiresDiscovery,
        needsPhoneVerification: !phoneVerified,
        matchedProviderCount: availability.matchedProviderCount,
        reasonCode: 'available',
        reused: true,
      };
    }
    throwJobCreateError('already-exists', {
      reasonCode: 'job_create_failed',
      message: 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
      debug: { jobId, issue: 'job_id_exists' },
      ...ctx,
    });
  }

  console.log('JOB_DOC_CREATE_STARTED', { jobId });

  const jobEnvironment = sandbox.sandboxEnvironment;
  await assertCustomerOpenJobLimit(uid, jobEnvironment, user);

  const FieldValueForUser = adminFieldValue();

  try {
    const batch = adminFirestore().batch();
    batch.set(jobRef, publicPayload);
    batch.set(jobRef.collection('private').doc('customer'), {
      ...privatePayload,
      userId: uid,
      updatedAt: FieldValueForUser.serverTimestamp(),
    });
    if (fixedPrice) batch.set(adminFirestore().collection(FIXED_PRICE_ORDERS).doc(jobId), fixedPrice.order);
    await batch.commit();
  } catch (error) {
    console.error('JOB_DOC_CREATE_FAILED', { jobId, error });
    throwJobCreateError('internal', {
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

  const { setCustomerActiveFlow } = await import('./customer_active_flow');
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

export const createCustomerJobRequest = onCall(
  { region: 'us-central1' },
  async (request: CallableRequest) => {
    try {
      return await handleCreateCustomerJobRequest(request);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      console.error('CREATE_CUSTOMER_JOB_REQUEST_UNCAUGHT', error);
      throw new HttpsError('internal', 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.', {
        reasonCode: 'internal',
        message: 'İş talebi oluşturulamadı. Lütfen bilgileri kontrol edip tekrar deneyin.',
        debug: {
          error: error instanceof Error ? error.message : String(error),
        },
      });
    }
  },
);

export const __createCustomerJobRequestTestHelpers = { isCustomerUser, removeUndefinedDeep };
