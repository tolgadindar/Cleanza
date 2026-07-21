"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.__legalTestHelpers = exports.cleanupLegalTestData = exports.exportLegalDisputeBundle = exports.createLegalDisputeCase = exports.createContractChangeOrder = exports.verifyLegalDocumentHash = exports.acceptLegalDocument = exports.generateLegalDocumentInstance = exports.seedLegalTestTemplates = void 0;
/**
 * Cleanza Contract / Legal Document Engine (server).
 *
 * Sample template text is NOT attorney-approved for production.
 * Only legalReviewStatus === 'approved_for_production' may be used for real data.
 * Test data may use 'approved_for_test'.
 *
 * PDF generation: not implemented yet — HTML snapshot + SHA-256 only.
 * Email copy delivery: pending_email_integration; in-app access preserved.
 */
const crypto_1 = require("crypto");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const admin_sdk_1 = require("../test_accounts/admin_sdk");
const db = () => (0, admin_sdk_1.adminFirestore)();
const ATTORNEY_BANNER = 'Bu metin hukukçu incelemesinden geçmemiştir. Gerçek kullanıcı işlemlerinde yayınlanamaz.';
function sha256(content) {
    return (0, crypto_1.createHash)('sha256').update(content, 'utf8').digest('hex');
}
function requireAuth(request) {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Oturum gerekli.');
    }
    return uid;
}
async function isPrivilegedLegalAdmin(uid) {
    const userSnap = await db().collection('users').doc(uid).get();
    const staffSnap = await db().collection('staff').doc(uid).get();
    const user = userSnap.data() ?? {};
    const staff = staffSnap.data() ?? {};
    if (user['isAdmin'] === true)
        return true;
    const role = String(staff['role'] ?? '').toLowerCase();
    if (role === 'admin' || role === 'owner' || role === 'super_admin')
        return true;
    const perms = staff['permissions'] ?? {};
    return (perms['legal_template_approve_production'] === true ||
        perms['legalTemplateApproveProduction'] === true);
}
function substitute(template, data) {
    const missing = [];
    const content = template.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (_, key) => {
        const value = (data[key] ?? '').trim();
        if (!value) {
            missing.push(key);
            return `{{${key}}}`;
        }
        return value;
    });
    return { content, missing: [...new Set(missing)] };
}
function seedTemplates() {
    const mk = (templateId, documentType, title, parties, fields, mustDisplayBeforePayment = false) => ({
        templateId,
        documentType,
        title,
        shortTitle: title,
        description: `${title} — test yer tutucu şablon`,
        audienceRoles: parties,
        language: 'tr',
        country: 'TR',
        legalJurisdiction: 'TR',
        version: '1.0.0',
        versionMajor: 1,
        versionMinor: 0,
        contentFormat: 'markdown',
        contentTemplate: `# ${title}\n\n${ATTORNEY_BANNER}\n\nTarih: {{contractDate}}\n\nOTP yalnızca tanımlı teslim/kabul olayını kanıtlar.\n`,
        summaryTemplate: `${title} özeti — {{contractDate}}`,
        requiredDataFields: fields,
        requiredAcceptanceParties: parties,
        acceptanceMethod: 'authenticated_click',
        otpRequired: false,
        mustDisplayBeforePayment,
        mustDeliverCopy: true,
        reacceptanceRequiredOnVersionChange: true,
        materialChangeRequiresReacceptance: true,
        legalReviewStatus: 'approved_for_test',
        isActive: true,
        isTestTemplate: true,
    });
    return [
        {
            templateId: 'tpl_cleanza_constitution_v1',
            documentType: 'cleanza_constitution',
            title: 'Cleanza Anayasası',
            shortTitle: 'Anayasa',
            description: 'Kamuya açık operasyonel ilkeler',
            audienceRoles: ['public'],
            language: 'tr',
            country: 'TR',
            legalJurisdiction: 'TR',
            version: '1.0.0',
            versionMajor: 1,
            versionMinor: 0,
            contentFormat: 'markdown',
            contentTemplate: `# Cleanza Anayasası\n\n${ATTORNEY_BANNER}\n\n1. Kapsam belirlenmeden iş başlamaz.\n2. Herkes yalnızca yetkili olduğu işi yapar.\n3. İşler doğru sırada ve bağımlılıklara göre yapılır.\n4. Moloz tahliyesi ve inşaat sonrası temizlik ayrı işlerdir.\n5. Fiyat, kapsam ve sorumluluklar gizlenmez.\n6. Platform dışı anlaşma ve delil sistemini devre dışı bırakma yasaktır.\n7. Gerekli işlerde dijital kanıt zorunludur.\n8. Kapsam, fiyat, süre ve malzeme değişiklikleri ayrı onay gerektirir.\n9. OTP yalnızca tanımlı teslim/kabul olayını kanıtlar.\n10. Keşif operatörü tarafsız olmalıdır.\n11. Ekip üyeliği otomatik görev kabulü değildir.\n12. Çakışan görev ve habersiz görevlendirme yasaktır.\n13. Acil müdahalenin geçici veya kalıcı niteliği açıklanmalıdır.\n14. Kişisel veriler amaçla sınırlı işlenir.\n15. Güvenlik ticari kazançtan önce gelir.\n16. Yaptırımlar gerekçeli, ölçülü ve itiraza açık olmalıdır.\n17. Müşteri, sağlayıcı ve ekip yalnızca açıkça kabul ettikleri kapsamdan sorumludur.\n18. Değiştirilen anlaşmalar geçmişe etkili olarak değiştirilemez.\n`,
            summaryTemplate: 'Cleanza Anayasası — 18 operasyonel ilke.',
            requiredDataFields: ['contractDate'],
            requiredAcceptanceParties: [],
            acceptanceMethod: 'authenticated_click',
            otpRequired: false,
            mustDisplayBeforePayment: false,
            mustDeliverCopy: true,
            reacceptanceRequiredOnVersionChange: true,
            materialChangeRequiresReacceptance: false,
            legalReviewStatus: 'approved_for_test',
            isActive: true,
            isTestTemplate: true,
            effectiveAt: firestore_1.FieldValue.serverTimestamp(),
        },
        mk('tpl_platform_membership_v1', 'platform_membership_agreement', 'Platform Üyelik Sözleşmesi', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_customer_framework_v1', 'customer_framework_agreement', 'Müşteri Çerçeve Sözleşmesi', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_provider_framework_v1', 'provider_framework_agreement', 'Usta Çerçeve Sözleşmesi', ['provider'], ['provider.fullName', 'contractDate']),
        mk('tpl_discovery_operator_framework_v1', 'discovery_operator_framework_agreement', 'Keşif Operatörü Çerçeve Sözleşmesi', ['discovery_operator'], ['provider.fullName', 'contractDate']),
        mk('tpl_team_owner_framework_v1', 'team_owner_framework_agreement', 'Ekip Sahibi Çerçeve Sözleşmesi', ['team_owner'], ['team.legalPartyName', 'contractDate']),
        mk('tpl_team_member_framework_v1', 'team_member_framework_agreement', 'Ekip Üyesi Çerçeve Sözleşmesi', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'contractDate']),
        mk('tpl_multi_team_membership_v1', 'multi_team_membership_agreement', 'Çoklu Ekip Üyeliği Sözleşmesi', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'contractDate']),
        mk('tpl_kvkk_notice_v1', 'kvkk_information_notice', 'KVKK Aydınlatma Metni', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_commercial_comm_v1', 'commercial_communication_consent', 'Ticari İleti İzni', ['user'], ['user.fullName', 'contractDate']),
        mk('tpl_discovery_agreement_v1', 'discovery_service_agreement', 'Keşif Hizmet Sözleşmesi', ['customer', 'discovery_operator'], ['customer.fullName', 'provider.fullName', 'project.projectId', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_direct_service_v1', 'direct_service_agreement', 'Doğrudan Hizmet Sözleşmesi', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'workPackage.title', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_work_package_v1', 'work_package_service_agreement', 'İş Paketi Hizmet Sözleşmesi', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'project.projectId', 'workPackage.title', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_team_project_v1', 'team_project_agreement', 'Ekip Proje Sözleşmesi', ['customer', 'team_owner'], ['customer.fullName', 'team.legalPartyName', 'project.projectId', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_team_offer_record_v1', 'team_offer_record', 'Ekip Teklif Kaydı', ['customer', 'team_owner'], ['customer.fullName', 'team.legalPartyName', 'project.projectId', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_early_performance_v1', 'early_performance_request', 'Erken İfa Talebi', ['customer'], ['customer.fullName', 'project.projectId', 'requestedStartDate', 'contractDate']),
        mk('tpl_change_order_v1', 'change_order', 'Değişiklik Emri', ['customer', 'provider'], ['project.projectId', 'workPackage.title', 'oldPrice', 'newPrice', 'changeReason', 'contractDate']),
        mk('tpl_roster_acceptance_v1', 'confirmed_roster_acceptance', 'Kesin Kadro Kabulü', ['team_member'], ['provider.fullName', 'team.legalPartyName', 'project.projectId', 'contractDate']),
        mk('tpl_otp_acceptance_v1', 'otp_acceptance_record', 'OTP Kabul Kaydı', ['customer'], ['customer.fullName', 'project.projectId', 'workPackage.title', 'otpTransactionId', 'contractDate']),
        mk('tpl_final_delivery_v1', 'final_delivery_record', 'Final Teslim Belgesi', ['customer'], ['customer.fullName', 'project.projectId', 'offer.customerTotal', 'contractDate']),
        mk('tpl_terms_of_use_v1', 'terms_of_use', 'Kullanım Koşulları', ['public'], ['contractDate']),
        mk('tpl_prohibited_conduct_v1', 'prohibited_conduct_policy', 'Yasaklı Davranış Politikası', ['public'], ['contractDate']),
        mk('tpl_sanctions_policy_v1', 'sanctions_policy', 'Yaptırım Politikası', ['public'], ['contractDate']),
        mk('tpl_privacy_policy_v1', 'privacy_policy', 'Gizlilik Politikası', ['public'], ['contractDate']),
        mk('tpl_cookie_policy_v1', 'cookie_policy', 'Çerez Politikası', ['public'], ['contractDate']),
        mk('tpl_trust_and_safety_v1', 'trust_and_safety_policy', 'Güven ve Güvenlik İlkeleri', ['public'], ['contractDate']),
        mk('tpl_complaint_appeal_v1', 'complaint_and_appeal_policy', 'Şikâyet ve İtiraz Politikası', ['public'], ['contractDate']),
        mk('tpl_service_request_summary_v1', 'service_request_summary', 'Hizmet Talebi Özeti', ['customer'], ['customer.fullName', 'workPackage.title', 'contractDate']),
        mk('tpl_offer_record_v1', 'offer_record', 'Teklif Kaydı', ['provider'], ['provider.fullName', 'offer.customerTotal', 'contractDate']),
        mk('tpl_accepted_offer_record_v1', 'accepted_offer_record', 'Kabul Edilen Teklif Kaydı', ['customer'], ['customer.fullName', 'provider.fullName', 'offer.customerTotal', 'contractDate']),
        mk('tpl_payment_terms_v1', 'payment_terms', 'Ödeme Koşulları', ['customer'], ['customer.fullName', 'offer.customerTotal', 'contractDate'], true),
        mk('tpl_work_order_v1', 'work_order', 'İş Emri', ['customer', 'provider'], ['customer.fullName', 'provider.fullName', 'workPackage.title', 'contractDate']),
        mk('tpl_corporate_customer_v1', 'corporate_customer_agreement', 'Kurumsal Müşteri Sözleşmesi', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_corporate_authorized_user_v1', 'corporate_authorized_user_agreement', 'Kurumsal Yetkili Kullanıcı Sözleşmesi', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_corporate_approval_record_v1', 'corporate_approval_record', 'Kurumsal Onay Kaydı', ['corporate_requester'], ['customer.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_corporate_recurring_plan_v1', 'corporate_recurring_plan', 'Kurumsal Periyodik Plan', ['corporate_requester'], ['customer.fullName', 'contractDate']),
        mk('tpl_pest_provider_v1', 'pest_provider_agreement', 'Haşere Kontrolü Sağlayıcı Sözleşmesi', ['provider'], ['provider.fullName', 'contractDate']),
        mk('tpl_pest_customer_safety_v1', 'pest_customer_safety_notice', 'Haşere Uygulaması Müşteri Güvenlik Bilgilendirmesi', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_pest_application_report_v1', 'pest_application_report', 'Haşere Uygulama Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_periodic_maintenance_plan_v1', 'periodic_maintenance_plan', 'Periyodik Bakım Planı', ['customer'], ['customer.fullName', 'contractDate']),
        mk('tpl_periodic_visit_report_v1', 'periodic_visit_report', 'Periyodik Ziyaret Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
        mk('tpl_periodic_official_inspection_v1', 'periodic_official_inspection_report', 'Periyodik Resmi Muayene Raporu', ['provider'], ['provider.fullName', 'project.projectId', 'contractDate']),
    ];
}
async function writeAudit(event) {
    const eventId = `lae_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    await db()
        .collection('legalAuditEvents')
        .doc(eventId)
        .set({
        eventId,
        ...event,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
    });
}
exports.seedLegalTestTemplates = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const privileged = await isPrivilegedLegalAdmin(uid);
    const isSuperTest = request.data?.isSuperTest === true;
    if (!privileged && !isSuperTest) {
        throw new https_1.HttpsError('permission-denied', 'Yetkisiz.');
    }
    const templates = seedTemplates();
    const batch = db().batch();
    for (const t of templates) {
        const id = String(t.templateId);
        const ref = db().collection('legalDocumentTemplates').doc(id);
        batch.set(ref, {
            ...t,
            createdBy: uid,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
            publishedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    }
    await batch.commit();
    await writeAudit({
        eventType: 'template_published',
        actorUserId: uid,
        reason: 'seed_approved_for_test_templates',
        metadata: { count: templates.length },
        isTestData: true,
    });
    return {
        ok: true,
        count: templates.length,
        warning: ATTORNEY_BANNER,
        legalReviewStatus: 'approved_for_test',
    };
});
exports.generateLegalDocumentInstance = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const templateId = String(data.templateId ?? '').trim();
    const documentType = String(data.documentType ?? '').trim();
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    const placeholderData = data.placeholderData ?? {};
    const requiredPartyUserIds = Array.isArray(data.requiredPartyUserIds)
        ? data.requiredPartyUserIds.map(String)
        : [uid];
    if (!templateId && !documentType) {
        throw new https_1.HttpsError('invalid-argument', 'templateId veya documentType gerekli.');
    }
    if (isTestData && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId zorunlu (test verisi).');
    }
    let templateSnap;
    if (templateId) {
        templateSnap = await db().collection('legalDocumentTemplates').doc(templateId).get();
    }
    else {
        const q = await db()
            .collection('legalDocumentTemplates')
            .where('documentType', '==', documentType)
            .where('isActive', '==', true)
            .limit(5)
            .get();
        templateSnap = q.docs[0];
    }
    if (!templateSnap || !templateSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Şablon bulunamadı. Önce test şablonlarını oluşturun.');
    }
    const template = templateSnap.data();
    const review = String(template.legalReviewStatus ?? 'draft');
    if (isTestData) {
        if (review !== 'approved_for_test' && review !== 'approved_for_production') {
            throw new https_1.HttpsError('failed-precondition', 'LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED: Test için onaylı şablon gerekli.');
        }
    }
    else if (review !== 'approved_for_production') {
        throw new https_1.HttpsError('failed-precondition', 'LEGAL_TEMPLATE_NOT_PRODUCTION_APPROVED: Üretim için hukukçu onayı gerekli. ' +
            ATTORNEY_BANNER);
    }
    const contentTemplate = String(template.contentTemplate ?? '');
    const summaryTemplate = String(template.summaryTemplate ?? '');
    const requiredFields = template.requiredDataFields ?? [];
    const missingFields = requiredFields.filter((f) => !(placeholderData[f] ?? '').trim());
    if (missingFields.length > 0) {
        throw new https_1.HttpsError('failed-precondition', `REQUIRED_PLACEHOLDER_MISSING: ${missingFields.join(', ')}`);
    }
    const rendered = substitute(contentTemplate, placeholderData);
    const summary = substitute(summaryTemplate, placeholderData);
    if (rendered.missing.length > 0) {
        throw new https_1.HttpsError('failed-precondition', `REQUIRED_PLACEHOLDER_MISSING: ${rendered.missing.join(', ')}`);
    }
    const hash = sha256(rendered.content);
    const documentInstanceId = `ldi_${(0, crypto_1.randomBytes)(10).toString('hex')}`;
    const htmlPath = `legal_archives/${isTestData ? 'test' : 'prod'}/${documentInstanceId}.html`;
    const instance = {
        documentInstanceId,
        templateId: String(template.templateId ?? templateSnap.id),
        templateVersion: String(template.version ?? '1.0.0'),
        documentType: String(template.documentType),
        title: String(template.title ?? ''),
        legalReviewStatusSnapshot: review,
        language: 'tr',
        country: 'TR',
        documentStatus: 'awaiting_parties',
        transactionType: String(data.transactionType ?? ''),
        projectId: data.projectId ? String(data.projectId) : null,
        parentJobId: data.parentJobId ? String(data.parentJobId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        discoveryRequestId: data.discoveryRequestId
            ? String(data.discoveryRequestId)
            : null,
        offerId: data.offerId ? String(data.offerId) : null,
        teamOfferId: data.teamOfferId ? String(data.teamOfferId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        milestoneId: data.milestoneId ? String(data.milestoneId) : null,
        assignmentId: data.assignmentId ? String(data.assignmentId) : null,
        paymentId: data.paymentId ? String(data.paymentId) : null,
        changeOrderId: data.changeOrderId ? String(data.changeOrderId) : null,
        categoryId: data.categoryId ? String(data.categoryId) : null,
        serviceId: data.serviceId ? String(data.serviceId) : null,
        customerId: data.customerId ? String(data.customerId) : null,
        providerId: data.providerId ? String(data.providerId) : null,
        discoveryOperatorId: data.discoveryOperatorId
            ? String(data.discoveryOperatorId)
            : null,
        teamId: data.teamId ? String(data.teamId) : null,
        teamLegalPartyId: data.teamLegalPartyId ? String(data.teamLegalPartyId) : null,
        requiredPartyUserIds,
        renderedContentSnapshot: rendered.content,
        renderedSummarySnapshot: summary.content,
        renderedHtmlPath: htmlPath,
        renderedPdfPath: null,
        pdfGenerationStatus: 'not_implemented',
        documentHashAlgorithm: 'SHA-256',
        documentHash: hash,
        dataSnapshot: placeholderData,
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        finalizedAt: null,
        copyDeliveryStatus: 'in_app_only',
        copyDeliveryMethod: 'in_app',
        emailDeliveryStatus: 'pending_email_integration',
        isTestData,
        testRunId: isTestData ? testRunId : null,
        createdByUserId: uid,
    };
    await db().collection('legalDocumentInstances').doc(documentInstanceId).set(instance);
    const partyRoleByUserId = data.partyRoleByUserId ?? {};
    // Pending acceptance stubs for required parties (server-created).
    for (const partyUid of requiredPartyUserIds) {
        const acceptanceId = `lac_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
        await db()
            .collection('legalAcceptances')
            .doc(acceptanceId)
            .set({
            acceptanceId,
            documentInstanceId,
            templateId: instance.templateId,
            templateVersion: instance.templateVersion,
            documentHash: hash,
            documentType: instance.documentType,
            userId: partyUid,
            partyRole: String(partyRoleByUserId[partyUid] ?? 'party'),
            acceptanceStatus: 'pending',
            acceptanceMethod: String(template.acceptanceMethod ?? 'authenticated_click'),
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            isTestData,
            testRunId: isTestData ? testRunId : null,
            projectId: instance.projectId,
            workPackageId: instance.workPackageId,
            offerId: instance.offerId,
            teamOfferId: instance.teamOfferId ?? instance.offerId,
            teamId: instance.teamId,
            categoryId: instance.categoryId,
            serviceId: instance.serviceId,
        });
    }
    await writeAudit({
        eventType: 'instance_generated',
        actorUserId: uid,
        templateId: instance.templateId,
        documentInstanceId,
        projectId: instance.projectId,
        afterHash: hash,
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    await writeAudit({
        eventType: 'hash_created',
        actorUserId: uid,
        documentInstanceId,
        afterHash: hash,
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return {
        ok: true,
        documentInstanceId,
        documentHash: hash,
        documentHashAlgorithm: 'SHA-256',
        documentStatus: 'awaiting_parties',
        pdfGenerationStatus: 'not_implemented',
        copyDeliveryStatus: 'in_app_only',
        emailDeliveryStatus: 'pending_email_integration',
        warning: review === 'approved_for_test' ? ATTORNEY_BANNER : null,
    };
});
exports.acceptLegalDocument = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const documentInstanceId = String(data.documentInstanceId ?? '').trim();
    const expectedHash = String(data.documentHash ?? '').trim().toLowerCase();
    const action = String(data.action ?? 'accept').trim(); // accept | reject
    if (!documentInstanceId) {
        throw new https_1.HttpsError('invalid-argument', 'documentInstanceId gerekli.');
    }
    const instanceRef = db().collection('legalDocumentInstances').doc(documentInstanceId);
    const instanceSnap = await instanceRef.get();
    if (!instanceSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Belge örneği bulunamadı.');
    }
    const instance = instanceSnap.data();
    const parties = instance.requiredPartyUserIds ?? [];
    if (!parties.includes(uid)) {
        throw new https_1.HttpsError('permission-denied', 'Bu belge için gerekli taraf değilsiniz. Başkası adına kabul edilemez.');
    }
    const storedHash = String(instance.documentHash ?? '').toLowerCase();
    if (expectedHash && expectedHash !== storedHash) {
        throw new https_1.HttpsError('failed-precondition', 'DOCUMENT_HASH_MISMATCH');
    }
    const content = String(instance.renderedContentSnapshot ?? '');
    if (sha256(content) !== storedHash) {
        throw new https_1.HttpsError('failed-precondition', 'DOCUMENT_HASH_MISMATCH');
    }
    // Find pending acceptance for this user
    const accQ = await db()
        .collection('legalAcceptances')
        .where('documentInstanceId', '==', documentInstanceId)
        .where('userId', '==', uid)
        .limit(3)
        .get();
    if (accQ.empty) {
        throw new https_1.HttpsError('not-found', 'Kabul kaydı bulunamadı.');
    }
    const accDoc = accQ.docs[0];
    const acc = accDoc.data();
    if (acc.acceptanceStatus === 'accepted') {
        return { ok: true, alreadyAccepted: true, acceptanceId: accDoc.id };
    }
    const status = action === 'reject' ? 'rejected' : 'accepted';
    // Server time only — never trust client acceptedAt.
    await accDoc.ref.update({
        acceptanceStatus: status,
        acceptedAtServer: firestore_1.FieldValue.serverTimestamp(),
        ...(status === 'accepted'
            ? {
                acceptedAt: firestore_1.FieldValue.serverTimestamp(),
                checkboxConfirmedAt: firestore_1.FieldValue.serverTimestamp(),
                copyDeliveredAt: firestore_1.FieldValue.serverTimestamp(),
                copyDeliveryMethod: 'in_app',
                copyDeliveryStatus: 'in_app_available',
            }
            : {
                rejectedAt: firestore_1.FieldValue.serverTimestamp(),
            }),
        ipAddress: request.rawRequest?.ip ?? null,
        userAgent: request.rawRequest?.headers?.['user-agent'] ?? null,
        locale: 'tr',
        documentHash: storedHash,
    });
    // Recompute instance status
    const allAcc = await db()
        .collection('legalAcceptances')
        .where('documentInstanceId', '==', documentInstanceId)
        .get();
    const statuses = allAcc.docs.map((d) => String(d.data().acceptanceStatus));
    let documentStatus = 'awaiting_parties';
    if (statuses.some((s) => s === 'rejected')) {
        documentStatus = 'cancelled';
    }
    else if (statuses.every((s) => s === 'accepted')) {
        documentStatus = 'accepted';
    }
    else if (statuses.some((s) => s === 'accepted')) {
        documentStatus = 'partially_accepted';
    }
    const updates = {
        documentStatus,
    };
    if (documentStatus === 'accepted') {
        updates['finalizedAt'] = firestore_1.FieldValue.serverTimestamp();
        updates['documentStatus'] = 'effective';
    }
    await instanceRef.update(updates);
    await writeAudit({
        eventType: status === 'accepted' ? 'document_accepted' : 'document_rejected',
        actorUserId: uid,
        documentInstanceId,
        acceptanceId: accDoc.id,
        afterHash: storedHash,
        isTestData: instance.isTestData === true,
        testRunId: instance.testRunId ?? null,
    });
    return {
        ok: true,
        acceptanceId: accDoc.id,
        acceptanceStatus: status,
        documentStatus: documentStatus === 'accepted' ? 'effective' : documentStatus,
        acceptedAtServer: true,
        copyDeliveryStatus: 'in_app_available',
        emailDeliveryStatus: 'pending_email_integration',
    };
});
exports.verifyLegalDocumentHash = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    requireAuth(request);
    const documentInstanceId = String(request.data?.documentInstanceId ?? '').trim();
    if (!documentInstanceId) {
        throw new https_1.HttpsError('invalid-argument', 'documentInstanceId gerekli.');
    }
    const snap = await db()
        .collection('legalDocumentInstances')
        .doc(documentInstanceId)
        .get();
    if (!snap.exists) {
        throw new https_1.HttpsError('not-found', 'Belge bulunamadı.');
    }
    const d = snap.data();
    const content = String(d.renderedContentSnapshot ?? '');
    const stored = String(d.documentHash ?? '').toLowerCase();
    const computed = sha256(content);
    return {
        ok: computed === stored,
        documentInstanceId,
        algorithm: 'SHA-256',
        storedHash: stored,
        computedHash: computed,
        pdfGenerationStatus: d.pdfGenerationStatus ?? 'not_implemented',
    };
});
exports.createContractChangeOrder = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    if (isTestData && !testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId zorunlu.');
    }
    const changeOrderId = `cco_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    const jobId = data.jobId ? String(data.jobId).trim() : '';
    const doc = {
        changeOrderId,
        jobId: jobId || null,
        parentJobId: jobId || null,
        projectId: data.projectId ? String(data.projectId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        milestoneId: data.milestoneId ? String(data.milestoneId) : null,
        requestedByUserId: uid,
        changeType: String(data.changeType ?? 'scope'),
        changeReason: String(data.changeReason ?? ''),
        oldScopeSnapshot: data.oldScopeSnapshot ?? null,
        newScopeSnapshot: data.newScopeSnapshot ?? null,
        oldPriceSnapshot: data.oldPriceSnapshot ?? null,
        newPriceSnapshot: data.newPriceSnapshot ?? null,
        oldScheduleSnapshot: data.oldScheduleSnapshot ?? null,
        newScheduleSnapshot: data.newScheduleSnapshot ?? null,
        oldMaterialResponsibility: data.oldMaterialResponsibility ?? null,
        newMaterialResponsibility: data.newMaterialResponsibility ?? null,
        affectedDocumentInstanceIds: data.affectedDocumentInstanceIds ?? [],
        requiredPartyUserIds: data.requiredPartyUserIds ?? [uid],
        status: 'awaiting_acceptance',
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        submittedAt: firestore_1.FieldValue.serverTimestamp(),
        isTestData,
        testRunId: isTestData ? testRunId : null,
    };
    await db().collection('contractChangeOrders').doc(changeOrderId).set(doc);
    await writeAudit({
        eventType: 'change_order_created',
        actorUserId: uid,
        projectId: doc.projectId,
        metadata: { changeOrderId },
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return { ok: true, changeOrderId, status: 'awaiting_acceptance' };
});
exports.createLegalDisputeCase = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const data = (request.data ?? {});
    const isTestData = data.isTestData === true;
    const testRunId = String(data.testRunId ?? '').trim();
    const caseId = `ldc_${(0, crypto_1.randomBytes)(8).toString('hex')}`;
    await db()
        .collection('legalDisputeCases')
        .doc(caseId)
        .set({
        caseId,
        projectId: data.projectId ? String(data.projectId) : null,
        workPackageId: data.workPackageId ? String(data.workPackageId) : null,
        teamProjectId: data.teamProjectId ? String(data.teamProjectId) : null,
        customerId: data.customerId ? String(data.customerId) : uid,
        providerIds: data.providerIds ?? [],
        teamId: data.teamId ? String(data.teamId) : null,
        relatedDocumentInstanceIds: data.relatedDocumentInstanceIds ?? [],
        relatedAcceptanceIds: data.relatedAcceptanceIds ?? [],
        caseType: String(data.caseType ?? 'service_dispute'),
        customerClaim: String(data.customerClaim ?? ''),
        status: 'open',
        priority: 'normal',
        openedAt: firestore_1.FieldValue.serverTimestamp(),
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    await writeAudit({
        eventType: 'dispute_opened',
        actorUserId: uid,
        projectId: data.projectId ? String(data.projectId) : null,
        metadata: { caseId },
        isTestData,
        testRunId: isTestData ? testRunId : null,
    });
    return { ok: true, caseId };
});
exports.exportLegalDisputeBundle = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const caseId = String(request.data?.caseId ?? '').trim();
    if (!caseId)
        throw new https_1.HttpsError('invalid-argument', 'caseId gerekli.');
    const caseSnap = await db().collection('legalDisputeCases').doc(caseId).get();
    if (!caseSnap.exists)
        throw new https_1.HttpsError('not-found', 'Dosya bulunamadı.');
    const c = caseSnap.data();
    const docIds = c.relatedDocumentInstanceIds ?? [];
    const docs = [];
    for (const id of docIds) {
        const s = await db().collection('legalDocumentInstances').doc(id).get();
        if (s.exists) {
            const d = s.data();
            docs.push({
                documentInstanceId: id,
                title: d.title,
                documentHash: d.documentHash,
                documentType: d.documentType,
                templateVersion: d.templateVersion,
            });
        }
    }
    await writeAudit({
        eventType: 'export_created',
        actorUserId: uid,
        metadata: { caseId, documentCount: docs.length },
        isTestData: c.isTestData === true,
        testRunId: c.testRunId ?? null,
    });
    return {
        ok: true,
        caseId,
        bundle: {
            case: {
                caseId,
                status: c.status,
                projectId: c.projectId,
                caseType: c.caseType,
            },
            documents: docs,
            note: 'Kişisel veri alanları sadeleştirilmiştir.',
        },
    };
});
exports.cleanupLegalTestData = (0, https_1.onCall)({ region: 'us-central1' }, async (request) => {
    const uid = requireAuth(request);
    const testRunId = String(request.data?.testRunId ?? '').trim();
    if (!testRunId) {
        throw new https_1.HttpsError('invalid-argument', 'testRunId gerekli.');
    }
    const collections = [
        'legalDocumentInstances',
        'legalAcceptances',
        'contractChangeOrders',
        'legalDisputeCases',
        'legalAuditEvents',
        'incidentDamageRecords',
    ];
    let deleted = 0;
    for (const col of collections) {
        const snap = await db()
            .collection(col)
            .where('isTestData', '==', true)
            .where('testRunId', '==', testRunId)
            .limit(400)
            .get();
        const batch = db().batch();
        for (const doc of snap.docs) {
            batch.delete(doc.ref);
            deleted += 1;
        }
        if (!snap.empty)
            await batch.commit();
    }
    return { ok: true, deleted, testRunId, actorUserId: uid };
});
/** Pure helpers exported for unit-style tests via TS compile. */
exports.__legalTestHelpers = {
    sha256,
    substitute,
    ATTORNEY_BANNER,
};
