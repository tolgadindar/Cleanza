/**
 * Pure child-draft preview from discovery report trade selections.
 * Shared by workplan callables and Phase 04 unit tests.
 */

import {
  resolveCatalogForTrade,
  resolveProjectTrade,
  type ProjectTradeDefinition,
} from '../services/project_trade_registry';
import {
  buildOrderedTradePlans,
  normalizeTradeId,
  phaseForTrade,
} from './canonical_work_package_order';

export function extractTradeKeys(report: Record<string, unknown>): string[] {
  if (Array.isArray(report.requiredTradeKeys)) {
    return (report.requiredTradeKeys as unknown[])
      .map((t) => String(t).trim())
      .filter((t) => t.length > 0);
  }
  const selected = report.selectedTrades;
  if (Array.isArray(selected)) {
    return selected
      .map((t) => {
        if (typeof t === 'string') return t;
        if (t && typeof t === 'object') {
          return String((t as Record<string, unknown>).tradeKey ?? '').trim();
        }
        return '';
      })
      .filter((t) => t.length > 0);
  }
  const requiredTrades = report.requiredTrades;
  if (Array.isArray(requiredTrades)) {
    return requiredTrades
      .map((t) => {
        if (typeof t === 'string') return t;
        if (t && typeof t === 'object') {
          return String((t as Record<string, unknown>).tradeKey ?? '').trim();
        }
        return '';
      })
      .filter((t) => t.length > 0);
  }
  return [];
}

export function buildTradeDetails(report: Record<string, unknown>): Record<string, string> {
  if (report.tradeDetails && typeof report.tradeDetails === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(report.tradeDetails as Record<string, unknown>)) {
      out[k] = String(v ?? '');
    }
    return out;
  }
  const selected = report.selectedTrades;
  if (Array.isArray(selected)) {
    const out: Record<string, string> = {};
    for (const item of selected) {
      if (item && typeof item === 'object') {
        const m = item as Record<string, unknown>;
        const key = String(m.tradeKey ?? '').trim();
        if (key) out[key] = String(m.description ?? '');
      }
    }
    return out;
  }
  return {};
}

export type TradeSelection = {
  rawKey: string;
  label: string;
  categoryName: string;
  description: string;
  priority: number;
};

export function extractTradeSelections(report: Record<string, unknown>): TradeSelection[] {
  const tradeDetails = buildTradeDetails(report);
  const selected = Array.isArray(report.selectedTrades)
    ? (report.selectedTrades as unknown[])
    : [];
  const out: TradeSelection[] = [];

  if (selected.length > 0) {
    for (const item of selected) {
      if (typeof item === 'string') {
        const rawKey = item.trim();
        if (!rawKey) continue;
        out.push({
          rawKey,
          label: rawKey,
          categoryName: rawKey,
          description: tradeDetails[rawKey] ?? String(report.summary ?? ''),
          priority: 99,
        });
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      const rawKey = String(m.tradeKey ?? m.tradeId ?? '').trim();
      const label = String(m.label ?? '').trim();
      const categoryName = String(m.categoryName ?? '').trim();
      if (!rawKey && !label && !categoryName) continue;
      out.push({
        rawKey: rawKey || label || categoryName,
        label: label || categoryName || rawKey,
        categoryName: categoryName || label || rawKey,
        description: String(m.description ?? tradeDetails[rawKey] ?? ''),
        priority: typeof m.priority === 'number' ? m.priority : 99,
      });
    }
    if (out.length > 0) return out;
  }

  for (const key of extractTradeKeys(report)) {
    out.push({
      rawKey: key,
      label: key,
      categoryName: key,
      description: tradeDetails[key] ?? String(report.summary ?? ''),
      priority: 99,
    });
  }
  return out;
}

function resolveSelectionTrade(sel: TradeSelection): ProjectTradeDefinition | null {
  // Prefer explicit tradeKey/rawKey so English catalog keys win over display labels.
  return (
    resolveProjectTrade(sel.rawKey) ??
    resolveProjectTrade(sel.label) ??
    resolveProjectTrade(sel.categoryName)
  );
}

export type ChildDraft = {
  tradeKey: string;
  tradeId: string;
  categoryName: string;
  serviceName: string;
  categoryId: string;
  serviceId: string;
  phaseIndex: number;
  sequenceIndex: number;
  dependsOnPhaseIndex: number | null;
  /** Canonical prerequisite tradeIds present in this selection. */
  dependsOnTradeIds: string[];
  canStartInParallel: boolean;
  description: string;
  priority: number;
  catalogResolved: boolean;
};

export function buildChildDrafts(
  _selectedTrades: string[],
  report: Record<string, unknown>,
): ChildDraft[] {
  const selections = extractTradeSelections(report);
  const resolvedRows: Array<{
    sel: TradeSelection;
    trade: ProjectTradeDefinition | null;
    tradeId: string;
    catalogResolved: boolean;
    categoryId: string;
    serviceId: string;
    displayName: string;
  }> = [];
  const seen = new Set<string>();

  for (const sel of selections) {
    const trade = resolveSelectionTrade(sel);
    const tradeId = normalizeTradeId(
      trade?.tradeId ?? (sel.rawKey || sel.label || sel.categoryName),
    );
    if (seen.has(tradeId)) continue;
    seen.add(tradeId);

    const catalog = trade ? resolveCatalogForTrade(trade) : null;
    const catalogResolved = Boolean(trade && catalog);
    const displayName =
      sel.label ||
      trade?.displayName ||
      catalog?.serviceName ||
      sel.categoryName ||
      sel.rawKey;

    resolvedRows.push({
      sel,
      trade,
      tradeId,
      catalogResolved,
      categoryId: trade?.categoryId ?? catalog?.serviceId ?? '',
      serviceId: trade?.serviceId ?? catalog?.serviceId ?? '',
      displayName,
    });
  }

  const plans = buildOrderedTradePlans(resolvedRows.map((r) => r.tradeId));
  const byTrade = new Map(resolvedRows.map((r) => [r.tradeId, r]));
  const drafts: ChildDraft[] = [];

  for (const plan of plans) {
    const row = byTrade.get(plan.tradeId);
    if (!row) continue;
    const prevPhase =
      plan.dependsOnTradeIds.length > 0
        ? phaseForTrade(plan.dependsOnTradeIds[plan.dependsOnTradeIds.length - 1])
        : null;
    drafts.push({
      tradeKey: row.trade?.tradeId ?? row.sel.rawKey,
      tradeId: plan.tradeId,
      categoryName: row.displayName,
      serviceName: row.displayName,
      categoryId: row.categoryId,
      serviceId: row.serviceId,
      phaseIndex: plan.phaseIndex,
      sequenceIndex: plan.sequenceIndex,
      dependsOnPhaseIndex: prevPhase,
      dependsOnTradeIds: plan.dependsOnTradeIds,
      canStartInParallel: plan.canStartInParallel,
      description: row.sel.description || String(report.summary ?? ''),
      priority:
        row.sel.priority === 99 ? plan.sequenceIndex + 1 : row.sel.priority,
      catalogResolved: row.catalogResolved,
    });
  }
  return drafts;
}

/** Pure preview for unit tests / regen diagnostics (no Firestore writes). */
export function previewChildDraftsFromReport(report: Record<string, unknown>): {
  count: number;
  tradeIds: string[];
  selectionCount: number;
} {
  const selections = extractTradeSelections(report);
  const drafts = buildChildDrafts([...new Set(extractTradeKeys(report))], report);
  return {
    count: drafts.length,
    tradeIds: drafts.map((d) => d.tradeId),
    selectionCount: selections.length,
  };
}
