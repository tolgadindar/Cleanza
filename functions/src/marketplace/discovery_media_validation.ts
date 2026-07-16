/**
 * Canonical discovery media validation — mirrors Dart DiscoveryCanonicalValidator
 * mediaManifestForBackend / DiscoveryMediaStepLogic.requiredVisible.
 */

export type DiscoveryMediaManifest = {
  requiredMediaGroupIds: string[];
  completedMediaGroupIds: string[];
  missingMediaGroupIds: string[];
  isMediaValid: boolean;
};

const ALWAYS_REQUIRED = [
  'general_area',
  'problem_area',
  'measurement_proof',
] as const;

const RISK_CONDITIONAL = 'risk_area';

const RISK_ANSWER_KEYS = [
  'demolition_needed',
  'debris_expected',
  'plumbing_risk',
  'electrical_risk',
  'moisture_mold',
  'height_work_risk',
] as const;

export function normalizeMediaGroupId(raw: unknown): string {
  const id = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (!id) return '';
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

function isTruthyRisk(v: unknown): boolean {
  return v === true || v === 'true' || v === 1 || v === '1';
}

export function anyRiskMarked(answers: Record<string, unknown> | null | undefined): boolean {
  if (!answers || typeof answers !== 'object') return false;
  return RISK_ANSWER_KEYS.some((k) => isTruthyRisk(answers[k]));
}

export function requiredMediaGroupIds(
  answers: Record<string, unknown> | null | undefined,
): string[] {
  const ids: string[] = [...ALWAYS_REQUIRED];
  if (anyRiskMarked(answers)) {
    ids.push(RISK_CONDITIONAL);
  }
  return ids;
}

export function isCountablePhoto(item: Record<string, unknown>): boolean {
  const type = String(item.captureType ?? item.mediaType ?? 'photo');
  return type !== 'video';
}

export function mediaCountForGroup(
  groupId: string,
  mediaByGroup: Record<string, unknown> | null | undefined,
): number {
  const canonical = normalizeMediaGroupId(groupId);
  if (!canonical || !mediaByGroup || typeof mediaByGroup !== 'object') return 0;
  const seen = new Set<string>();
  let count = 0;

  for (const [key, value] of Object.entries(mediaByGroup)) {
    const keyCanon = normalizeMediaGroupId(key);
    if (!Array.isArray(value)) continue;
    for (const raw of value) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      if (!isCountablePhoto(item)) continue;
      const itemCanon = normalizeMediaGroupId(
        item.mediaGroupId ?? item.groupId ?? item.group,
      );
      if (keyCanon !== canonical && itemCanon !== canonical) continue;
      const mid = String(
        item.mediaId ?? item.id ?? `${item.downloadUrl}_${item.createdAt}`,
      );
      if (seen.has(mid)) continue;
      seen.add(mid);
      count += 1;
    }
  }
  return count;
}

export function buildMediaManifest(input: {
  answers?: Record<string, unknown> | null;
  mediaByGroup?: Record<string, unknown> | null;
  requiredCountPerGroup?: number;
}): DiscoveryMediaManifest {
  const required = requiredMediaGroupIds(input.answers);
  const min = input.requiredCountPerGroup ?? 1;
  const completed: string[] = [];
  const missing: string[] = [];
  for (const id of required) {
    if (mediaCountForGroup(id, input.mediaByGroup) >= min) {
      completed.push(id);
    } else {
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

export function assertDiscoveryMediaReady(report: Record<string, unknown>): DiscoveryMediaManifest {
  const answers =
    report.formAnswers && typeof report.formAnswers === 'object'
      ? (report.formAnswers as Record<string, unknown>)
      : {};
  const mediaByGroup =
    report.mediaByGroup && typeof report.mediaByGroup === 'object'
      ? (report.mediaByGroup as Record<string, unknown>)
      : report.media && typeof report.media === 'object'
        ? (report.media as Record<string, unknown>)
        : {};

  const computed = buildMediaManifest({ answers, mediaByGroup });

  const clientManifest =
    report.mediaManifest && typeof report.mediaManifest === 'object'
      ? (report.mediaManifest as Record<string, unknown>)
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
      ? (clientManifest.missingMediaGroupIds as unknown[]).map(String).join(', ')
      : '';
    throw Object.assign(
      new Error(
        missing
          ? `Eksik zorunlu medya grupları: ${missing}`
          : 'Zorunlu medya grupları tamamlanmadan rapor gönderilemez.',
      ),
      { code: 'failed-precondition' },
    );
  }

  return computed;
}

export function isDiscoveryReportAlreadySubmitted(job: Record<string, unknown>): boolean {
  if (job.discoveryReportCompleted === true) return true;
  const status = String(job.discoveryStatus ?? '');
  if (status === 'report_submitted') return true;
  const report = job.discoveryReport;
  if (report && typeof report === 'object') {
    const r = report as Record<string, unknown>;
    if (r.submittedAt != null || r.operatorId != null) return true;
  }
  return false;
}
