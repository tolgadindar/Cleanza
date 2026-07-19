/**
 * Phase 04 stub — full team_system lives in Phase 07.
 * Prevents discovery_workplan team-mode dynamic import from failing compile.
 */

export async function publishTeamPackageFromParent(
  _parentJobId: string,
  _parent: Record<string, unknown>,
  _packageData: Record<string, unknown>,
): Promise<string> {
  throw new Error(
    'TEAM_SYSTEM_DEFERRED: Ekip paketi yayını Phase 07 kapsamındadır.',
  );
}
