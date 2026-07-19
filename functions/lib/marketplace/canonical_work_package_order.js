"use strict";
/**
 * Canonical work-package order for discovery child drafts (Phase 06).
 * Mirrors lib/core/marketplace/canonical_work_package_order.dart.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.HARD_DEPENDS_ON = exports.CANONICAL_PHASE_BY_TRADE = exports.CANONICAL_SORT_BY_TRADE = void 0;
exports.normalizeTradeId = normalizeTradeId;
exports.sortOrderForTrade = sortOrderForTrade;
exports.phaseForTrade = phaseForTrade;
exports.buildOrderedTradePlans = buildOrderedTradePlans;
exports.CANONICAL_SORT_BY_TRADE = {
    protection_preparation: 5,
    demolition_removal: 10,
    debris_transport: 20,
    electrical_infrastructure: 30,
    plumbing_infrastructure: 40,
    waterproofing: 50,
    rough_plaster: 60,
    screed_floor_preparation: 65,
    tile_ceramic: 70,
    painting_finishing: 80,
    carpentry_cabinet: 90,
    installation_assembly: 100,
    post_construction_cleaning: 110,
    final_control_delivery: 120,
};
exports.CANONICAL_PHASE_BY_TRADE = {
    protection_preparation: 0,
    demolition_removal: 1,
    debris_transport: 2,
    electrical_infrastructure: 3,
    plumbing_infrastructure: 3,
    waterproofing: 4,
    rough_plaster: 5,
    screed_floor_preparation: 5,
    tile_ceramic: 6,
    painting_finishing: 7,
    carpentry_cabinet: 8,
    installation_assembly: 8,
    post_construction_cleaning: 9,
    final_control_delivery: 10,
};
/** tradeId → prerequisite tradeIds (only enforced when those trades are present). */
exports.HARD_DEPENDS_ON = {
    demolition_removal: ['protection_preparation'],
    debris_transport: ['demolition_removal'],
    waterproofing: ['plumbing_infrastructure'],
    tile_ceramic: [
        'waterproofing',
        'rough_plaster',
        'screed_floor_preparation',
    ],
    painting_finishing: ['tile_ceramic', 'rough_plaster'],
    carpentry_cabinet: ['painting_finishing', 'tile_ceramic'],
    installation_assembly: [
        'painting_finishing',
        'tile_ceramic',
        'carpentry_cabinet',
    ],
    post_construction_cleaning: [
        'debris_transport',
        'painting_finishing',
        'installation_assembly',
        'carpentry_cabinet',
        'tile_ceramic',
    ],
    final_control_delivery: ['post_construction_cleaning'],
};
const ALIAS_TO_TRADE = {
    demolition: 'demolition_removal',
    demolition_removal: 'demolition_removal',
    yikim: 'demolition_removal',
    yıkım: 'demolition_removal',
    debris: 'debris_transport',
    debris_transport: 'debris_transport',
    moloz: 'debris_transport',
    moloz_tasima: 'debris_transport',
    moloz_taşıma: 'debris_transport',
    painting: 'painting_finishing',
    painting_finishing: 'painting_finishing',
    boya: 'painting_finishing',
    tile: 'tile_ceramic',
    tile_ceramic: 'tile_ceramic',
    tiling: 'tile_ceramic',
    seramik: 'tile_ceramic',
    electrical: 'electrical_infrastructure',
    electrical_infrastructure: 'electrical_infrastructure',
    elektrik: 'electrical_infrastructure',
    plumbing: 'plumbing_infrastructure',
    plumbing_infrastructure: 'plumbing_infrastructure',
    tesisat: 'plumbing_infrastructure',
    waterproofing: 'waterproofing',
    izolasyon: 'waterproofing',
    cleaning: 'post_construction_cleaning',
    post_construction_cleaning: 'post_construction_cleaning',
    temizlik: 'post_construction_cleaning',
    protection: 'protection_preparation',
    protection_preparation: 'protection_preparation',
    koruma: 'protection_preparation',
};
function normalizeTradeId(raw) {
    const key = String(raw ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '_');
    if (!key)
        return 'general_trade';
    if (ALIAS_TO_TRADE[key])
        return ALIAS_TO_TRADE[key];
    if (exports.CANONICAL_SORT_BY_TRADE[key] != null)
        return key;
    // Turkish label fragments
    if (key.includes('yikim') || key.includes('demolition')) {
        return 'demolition_removal';
    }
    if (key.includes('moloz') || key.includes('debris')) {
        return 'debris_transport';
    }
    if (key.includes('boya') || key.includes('paint')) {
        return 'painting_finishing';
    }
    if (key.includes('seramik') || key.includes('tile')) {
        return 'tile_ceramic';
    }
    if (key.includes('elektrik') || key.includes('electric')) {
        return 'electrical_infrastructure';
    }
    if (key.includes('tesisat') || key.includes('plumb')) {
        return 'plumbing_infrastructure';
    }
    if (key.includes('temizlik') || key.includes('clean')) {
        return 'post_construction_cleaning';
    }
    if (key.includes('koruma') || key.includes('protection')) {
        return 'protection_preparation';
    }
    return key.replace(/\s+/g, '_').slice(0, 48) || 'general_trade';
}
function sortOrderForTrade(tradeId) {
    return exports.CANONICAL_SORT_BY_TRADE[tradeId] ?? 999;
}
function phaseForTrade(tradeId) {
    return exports.CANONICAL_PHASE_BY_TRADE[tradeId] ?? 2;
}
/**
 * Build unique sequence + dependency plans for the selected trade set.
 * Missing hard-deps (not in selection) are skipped so demolition-only still starts.
 */
function buildOrderedTradePlans(tradeIds) {
    const unique = [];
    const seen = new Set();
    for (const raw of tradeIds) {
        const id = normalizeTradeId(raw);
        if (!id || seen.has(id))
            continue;
        seen.add(id);
        unique.push(id);
    }
    unique.sort((a, b) => {
        const c = sortOrderForTrade(a) - sortOrderForTrade(b);
        return c !== 0 ? c : a.localeCompare(b);
    });
    const plans = [];
    for (let i = 0; i < unique.length; i++) {
        const tradeId = unique[i];
        const hard = (exports.HARD_DEPENDS_ON[tradeId] ?? []).filter((d) => seen.has(d));
        let phaseDeps = [];
        if (hard.length === 0 && i > 0) {
            // Mirror Dart: depend on prior-phase packages when no hard edge applies.
            const myPhase = phaseForTrade(tradeId);
            const prev = unique.slice(0, i).filter((t) => phaseForTrade(t) < myPhase);
            if (prev.length > 0) {
                const maxPrevPhase = Math.max(...prev.map((t) => phaseForTrade(t)));
                phaseDeps = prev.filter((t) => phaseForTrade(t) === maxPrevPhase);
            }
        }
        const dependsOn = [...new Set([...hard, ...phaseDeps])];
        const phaseIndex = phaseForTrade(tradeId);
        const peers = unique.filter((t) => phaseForTrade(t) === phaseIndex && t !== tradeId);
        const blockedByPeer = peers.some((p) => dependsOn.includes(p) || (exports.HARD_DEPENDS_ON[p] ?? []).includes(tradeId));
        plans.push({
            tradeId,
            phaseIndex,
            sequenceIndex: i,
            dependsOnTradeIds: dependsOn,
            canStartInParallel: peers.length > 0 && !blockedByPeer,
        });
    }
    return plans;
}
