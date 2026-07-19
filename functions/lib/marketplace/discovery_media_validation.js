"use strict";
/**
 * Canonical discovery media validation — mirrors Dart DiscoveryCanonicalValidator
 * mediaManifestForBackend / DiscoveryMediaStepLogic.requiredVisible.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeMediaGroupId = normalizeMediaGroupId;
exports.anyRiskMarked = anyRiskMarked;
exports.requiredMediaGroupIds = requiredMediaGroupIds;
exports.isCountablePhoto = isCountablePhoto;
exports.mediaCountForGroup = mediaCountForGroup;
exports.buildMediaManifest = buildMediaManifest;
exports.assertDiscoveryMediaReady = assertDiscoveryMediaReady;
exports.isDiscoveryReportAlreadySubmitted = isDiscoveryReportAlreadySubmitted;
const ALWAYS_REQUIRED = [
    'general_area',
    'problem_area',
    'measurement_proof',
];
const RISK_CONDITIONAL = 'risk_area';
const RISK_ANSWER_KEYS = [
    'demolition_needed',
    'debris_expected',
    'plumbing_risk',
    'electrical_risk',
    'moisture_mold',
    'height_work_risk',
];
function normalizeMediaGroupId(raw) {
    const id = String(raw ?? '')
        .trim()
        .toLowerCase();
    if (!id)
        return '';
    switch (id) {
        case 'risk_area':
        case 'risky_area':
        case 'riskli_alan':
        case 'riskli alan':
        case 'risk':
        case 'risk_areas':
            return 'risk_area';
        case 'general_area':
        case 'genel_alan':
        case 'genel alan':
            return 'general_area';
        case 'problem_area':
        case 'problem_areas':
        case 'sorunlu_bolge':
            return 'problem_area';
        case 'measurement_proof':
        case 'olcu_kaniti':
            return 'measurement_proof';
        case 'material_condition':
        case 'malzeme':
            return 'material_condition';
        default:
            return id;
    }
}
function isTruthyRisk(v) {
    return v === true || v === 'true' || v === 1 || v === '1';
}
function anyRiskMarked(answers) {
    if (!answers || typeof answers !== 'object')
        return false;
    return RISK_ANSWER_KEYS.some((k) => isTruthyRisk(answers[k]));
}
function requiredMediaGroupIds(answers) {
    const ids = [...ALWAYS_REQUIRED];
    if (anyRiskMarked(answers)) {
        ids.push(RISK_CONDITIONAL);
    }
    return ids;
}
function isCountablePhoto(item) {
    const type = String(item.captureType ?? item.mediaType ?? 'photo');
    return type !== 'video';
}
function mediaCountForGroup(groupId, mediaByGroup) {
    const canonical = normalizeMediaGroupId(groupId);
    if (!canonical || !mediaByGroup || typeof mediaByGroup !== 'object')
        return 0;
    const seen = new Set();
    let count = 0;
    for (const [key, value] of Object.entries(mediaByGroup)) {
        const keyCanon = normalizeMediaGroupId(key);
        if (!Array.isArray(value))
            continue;
        for (const raw of value) {
            if (!raw || typeof raw !== 'object')
                continue;
            const item = raw;
            if (!isCountablePhoto(item))
                continue;
            const itemCanon = normalizeMediaGroupId(item.mediaGroupId ?? item.groupId ?? item.group);
            if (keyCanon !== canonical && itemCanon !== canonical)
                continue;
            const mid = String(item.mediaId ?? item.id ?? `${item.downloadUrl}_${item.createdAt}`);
            if (seen.has(mid))
                continue;
            seen.add(mid);
            count += 1;
        }
    }
    return count;
}
function buildMediaManifest(input) {
    const required = requiredMediaGroupIds(input.answers);
    const min = input.requiredCountPerGroup ?? 1;
    const completed = [];
    const missing = [];
    for (const id of required) {
        if (mediaCountForGroup(id, input.mediaByGroup) >= min) {
            completed.push(id);
        }
        else {
            missing.push(id);
        }
    }
    return {
        requiredMediaGroupIds: required,
        completedMediaGroupIds: completed,
        missingMediaGroupIds: missing,
        isMediaValid: missing.length === 0,
    };
}
function assertDiscoveryMediaReady(report) {
    const answers = report.formAnswers && typeof report.formAnswers === 'object'
        ? report.formAnswers
        : {};
    const mediaByGroup = report.mediaByGroup && typeof report.mediaByGroup === 'object'
        ? report.mediaByGroup
        : report.media && typeof report.media === 'object'
            ? report.media
            : {};
    const computed = buildMediaManifest({ answers, mediaByGroup });
    const clientManifest = report.mediaManifest && typeof report.mediaManifest === 'object'
        ? report.mediaManifest
        : null;
    // Prefer recomputed server truth; client manifest must not claim valid when server disagrees.
    if (!computed.isMediaValid) {
        const labels = computed.missingMediaGroupIds
            .map((id) => {
            switch (id) {
                case 'general_area':
                    return 'Genel Alan fotoğrafı';
                case 'problem_area':
                    return 'Sorunlu Bölgeler fotoğrafı';
                case 'measurement_proof':
                    return 'Ölçü Kanıtı fotoğrafı';
                case 'risk_area':
                    return 'Riskli Alan fotoğrafı';
                default:
                    return id;
            }
        })
            .join(', ');
        throw Object.assign(new Error(`Eksik zorunlu medya: ${labels}`), {
            code: 'failed-precondition',
            missingMediaGroupIds: computed.missingMediaGroupIds,
        });
    }
    if (clientManifest && clientManifest.isMediaValid === false) {
        const missing = Array.isArray(clientManifest.missingMediaGroupIds)
            ? clientManifest.missingMediaGroupIds.map(String).join(', ')
            : '';
        throw Object.assign(new Error(missing
            ? `Eksik zorunlu medya grupları: ${missing}`
            : 'Zorunlu medya grupları tamamlanmadan rapor gönderilemez.'), { code: 'failed-precondition' });
    }
    return computed;
}
function isDiscoveryReportAlreadySubmitted(job) {
    if (job.discoveryReportCompleted === true)
        return true;
    const status = String(job.discoveryStatus ?? '');
    if (status === 'report_submitted')
        return true;
    const report = job.discoveryReport;
    if (report && typeof report === 'object') {
        const r = report;
        if (r.submittedAt != null || r.operatorId != null)
            return true;
    }
    return false;
}
