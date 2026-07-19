/**
 * Phase 04 stub — team package integration is Phase 07.
 * Dynamic import from discovery_workplan team-mode branch.
 */

export type CanonicalChild = {
  id: string;
  phaseId?: string;
  phaseIndex?: number;
  sequenceIndex?: number;
  tradeKey?: string;
  status?: string;
};

export async function loadCanonicalWorkPackages(
  _parentJobId: string,
): Promise<CanonicalChild[]> {
  return [];
}

export function buildWorkPackageSnapshot(children: CanonicalChild[]) {
  return children.map((c) => ({
    workPackageId: c.id,
    tradeKey: c.tradeKey ?? null,
    status: c.status ?? 'draft',
  }));
}

export function buildPhaseSnapshot(children: CanonicalChild[]) {
  const phases = new Map<string, { phaseId: string; phaseIndex: number }>();
  for (const c of children) {
    const phaseId = String(c.phaseId ?? `phase_${c.phaseIndex ?? 1}`);
    if (!phases.has(phaseId)) {
      phases.set(phaseId, {
        phaseId,
        phaseIndex: Number(c.phaseIndex ?? 1),
      });
    }
  }
  return [...phases.values()];
}

export function buildDependencySnapshot(children: CanonicalChild[]) {
  return children.map((c) => ({
    workPackageId: c.id,
    dependsOn: [] as string[],
  }));
}

export function requiredTradesFromWorkPackages(children: CanonicalChild[]) {
  return [
    ...new Set(
      children
        .map((c) => String(c.tradeKey ?? '').trim())
        .filter((t) => t.length > 0),
    ),
  ];
}
