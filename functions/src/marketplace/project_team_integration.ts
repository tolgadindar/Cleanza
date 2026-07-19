/**
 * Canonical project ↔ team execution bridge.
 * Parent job = project. Child jobs = work packages.
 * teamProjects / milestones / assignments attach to those IDs — they do not replace them.
 */
import { adminFieldValue, adminFirestore } from '../test_accounts/admin_sdk';
import {
  displayNameTr,
  normalizeRequirementList,
  resolveCanonicalServiceId,
} from '../services/service_catalog_id_resolver';

const db = () => adminFirestore();

export type CanonicalWorkPackage = {
  id: string;
  data: Record<string, unknown>;
};

export async function loadCanonicalWorkPackages(
  parentJobId: string,
): Promise<CanonicalWorkPackage[]> {
  const snap = await db()
    .collection('jobs')
    .where('parentDiscoveryJobId', '==', parentJobId)
    .get();
  const rows = snap.docs.map((d) => ({
    id: d.id,
    data: d.data() as Record<string, unknown>,
  }));
  rows.sort((a, b) => {
    const pa = Number(a.data.phaseIndex ?? 999);
    const pb = Number(b.data.phaseIndex ?? 999);
    if (pa !== pb) return pa - pb;
    return Number(a.data.sequenceIndex ?? 999) - Number(b.data.sequenceIndex ?? 999);
  });
  return rows;
}

/** Prefer explicit trade tokens; skip placeholder catalog ids like `general`. */
export function pickWorkPackageTradeToken(
  data: Record<string, unknown>,
): string {
  const candidates = [
    data.requiredTradeId,
    data.requiredTrade,
    data.tradeKey,
    data.tradeId,
    data.serviceId,
    data.categoryId,
    data.requiredTradeName,
    data.categoryName,
    data.serviceName,
  ];
  for (const cand of candidates) {
    const s = String(cand ?? '').trim();
    if (!s) continue;
    const lower = s.toLowerCase();
    if (lower === 'general' || lower === 'general_trade') continue;
    return s;
  }
  return '';
}

export function buildWorkPackageSnapshot(
  children: CanonicalWorkPackage[],
): Array<Record<string, unknown>> {
  return children.map((c) => {
    const rawTrade = pickWorkPackageTradeToken(c.data);
    const serviceId = resolveCanonicalServiceId(rawTrade);
    return {
      workPackageId: c.id,
      title: String(c.data.title ?? c.data.requiredTradeName ?? 'İş paketi'),
      categoryId: serviceId ?? c.data.categoryId ?? c.data.serviceId ?? null,
      subcategoryId: c.data.subcategoryId ?? null,
      serviceId: serviceId ?? c.data.serviceId ?? null,
      requiredTrade: serviceId ?? c.data.requiredTrade ?? null,
      requiredTradeName: serviceId
        ? displayNameTr(serviceId)
        : c.data.requiredTradeName ?? null,
      phaseIndex: Number(c.data.phaseIndex ?? 0),
      sequenceIndex: Number(c.data.sequenceIndex ?? 0),
      phaseId: c.data.phaseId ?? `phase_${c.data.phaseIndex ?? 0}`,
      scopeSummary:
        c.data.scopeSummary ??
        c.data.workDescription ??
        c.data.description ??
        null,
      dependencyWorkPackageIds: Array.isArray(c.data.dependencyJobIds)
        ? c.data.dependencyJobIds
        : Array.isArray(c.data.dependencyWorkPackageIds)
          ? c.data.dependencyWorkPackageIds
          : [],
      quantities: c.data.quantities ?? c.data.measurementValues ?? null,
      measurementUnits: c.data.measurementUnits ?? c.data.quantityUnit ?? null,
      risks: c.data.risks ?? null,
      estimatedDuration: c.data.estimatedDuration ?? null,
    };
  });
}

export function buildPhaseSnapshot(
  children: CanonicalWorkPackage[],
): Array<Record<string, unknown>> {
  const byPhase = new Map<number, CanonicalWorkPackage[]>();
  for (const c of children) {
    const p = Number(c.data.phaseIndex ?? 0);
    const list = byPhase.get(p) ?? [];
    list.push(c);
    byPhase.set(p, list);
  }
  return Array.from(byPhase.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([phaseIndex, pkgs]) => ({
      phaseId: `phase_${phaseIndex}`,
      phaseIndex,
      title: String(pkgs[0]?.data.phaseTitle ?? `Aşama ${phaseIndex + 1}`),
      workPackageIds: pkgs.map((p) => p.id),
    }));
}

export function buildDependencySnapshot(
  children: CanonicalWorkPackage[],
): Array<Record<string, unknown>> {
  return children.map((c) => ({
    workPackageId: c.id,
    dependencyWorkPackageIds: Array.isArray(c.data.dependencyJobIds)
      ? c.data.dependencyJobIds.map(String)
      : [],
  }));
}

export function requiredTradesFromWorkPackages(
  children: CanonicalWorkPackage[],
): string[] {
  const raw = children.map((c) => pickWorkPackageTradeToken(c.data)).filter(Boolean);
  const canonical = normalizeRequirementList(raw);
  return canonical.length > 0 ? canonical : Array.from(new Set(raw));
}

/** Group sorted WPs into milestone buckets by phaseIndex (financial groups). */
export function groupWorkPackagesIntoMilestonePlan(
  children: CanonicalWorkPackage[],
): Array<{
  title: string;
  phaseIndex: number;
  includedWorkPackageIds: string[];
  percentage: number;
  canStartInParallel: boolean;
  requiredCategoryIds: string[];
}> {
  if (children.length === 0) {
    return [
      {
        title: 'Proje uygulaması',
        phaseIndex: 0,
        includedWorkPackageIds: [],
        percentage: 100,
        canStartInParallel: false,
        requiredCategoryIds: [],
      },
    ];
  }
  const byPhase = new Map<number, CanonicalWorkPackage[]>();
  for (const c of children) {
    const p = Number(c.data.phaseIndex ?? 0);
    const list = byPhase.get(p) ?? [];
    list.push(c);
    byPhase.set(p, list);
  }
  const phases = Array.from(byPhase.entries()).sort((a, b) => a[0] - b[0]);
  const n = phases.length;
  const base = Math.floor(100 / n);
  let rem = 100 - base * n;
  return phases.map(([phaseIndex, pkgs], i) => {
    const pct = base + (i < rem ? 1 : 0);
    const trades = pkgs
      .map((p) => String(p.data.requiredTrade ?? p.data.categoryId ?? '').trim())
      .filter(Boolean);
    return {
      title: String(
        pkgs[0]?.data.phaseTitle ??
          pkgs[0]?.data.title ??
          `Aşama ${phaseIndex + 1}`,
      ),
      phaseIndex,
      includedWorkPackageIds: pkgs.map((p) => p.id),
      percentage: pct,
      canStartInParallel: pkgs.every((p) => p.data.canStartInParallel === true),
      requiredCategoryIds: Array.from(new Set(trades)),
    };
  });
}

export async function stampTeamOwnershipOnWorkPackages(params: {
  parentJobId: string;
  teamId: string;
  teamProjectId: string;
  includedWorkPackageIds: string[];
}): Promise<void> {
  const batch = db().batch();
  const now = adminFieldValue().serverTimestamp();
  for (const wpId of params.includedWorkPackageIds) {
    batch.set(
      db().collection('jobs').doc(wpId),
      {
        projectId: params.parentJobId,
        parentJobId: params.parentJobId,
        executionOwnerType: 'team',
        executionOwnerId: params.teamId,
        assignedTeamId: params.teamId,
        teamProjectId: params.teamProjectId,
        visibleToNormalProviders: false,
        visibleToTeams: false,
        updatedAt: now,
      },
      { merge: true },
    );
  }
  await batch.commit();
}

export async function syncCanonicalWorkPackageFromAssignment(params: {
  workPackageId: string | null | undefined;
  parentJobId: string;
  teamProjectId: string;
  teamId: string;
  status: string;
  extra?: Record<string, unknown>;
}): Promise<void> {
  const wpId = String(params.workPackageId ?? '').trim();
  if (!wpId) return;
  const now = adminFieldValue().serverTimestamp();
  await db()
    .collection('jobs')
    .doc(wpId)
    .set(
      {
        projectId: params.parentJobId,
        parentJobId: params.parentJobId,
        teamProjectId: params.teamProjectId,
        assignedTeamId: params.teamId,
        executionOwnerType: 'team',
        executionOwnerId: params.teamId,
        status: params.status,
        firestoreStatus: params.status,
        ...params.extra,
        updatedAt: now,
      },
      { merge: true },
    );
}

export async function progressFromCanonicalWorkPackages(
  parentJobId: string,
): Promise<{ completed: number; total: number; percent: number }> {
  const children = await loadCanonicalWorkPackages(parentJobId);
  const total = children.length || 1;
  const completed = children.filter((c) => {
    const st = String(c.data.status ?? '').toLowerCase();
    return (
      st === 'completed' ||
      st === 'job_completed' ||
      st === 'customer_approved' ||
      c.data.customerAcceptanceStatus === 'accepted'
    );
  }).length;
  return {
    completed,
    total: children.length,
    percent: Math.round((completed / total) * 100),
  };
}

export async function markIncludedWorkPackagesCompleted(
  includedWorkPackageIds: string[],
): Promise<void> {
  if (!includedWorkPackageIds.length) return;
  const batch = db().batch();
  const now = adminFieldValue().serverTimestamp();
  for (const id of includedWorkPackageIds) {
    batch.set(
      db().collection('jobs').doc(id),
      {
        status: 'completed',
        customerAcceptanceStatus: 'accepted',
        completedAt: now,
        updatedAt: now,
      },
      { merge: true },
    );
  }
  await batch.commit();
}
