/// Canonical Small Renovation work-package order — single source for sequencing,
/// dependency resolution, and repair/idempotency tests.
library;

/// Hard operational dependencies (tradeId → prerequisite tradeIds).
const Map<String, List<String>> kHardDependsOn = {
  'demolition_removal': ['protection_preparation'],
  'debris_transport': ['demolition_removal'],
  'waterproofing': ['plumbing_infrastructure'],
  'tile_ceramic': [
    'waterproofing',
    'rough_plaster',
    'screed_floor_preparation',
  ],
  'painting_finishing': ['tile_ceramic', 'rough_plaster'],
  'carpentry_cabinet': ['painting_finishing', 'tile_ceramic'],
  'installation_assembly': [
    'painting_finishing',
    'tile_ceramic',
    'carpentry_cabinet',
  ],
  'post_construction_cleaning': [
    'debris_transport',
    'painting_finishing',
    'installation_assembly',
    'carpentry_cabinet',
    'tile_ceramic',
  ],
  'final_control_delivery': ['post_construction_cleaning'],
};

const Map<String, int> kCanonicalPhaseByTrade = {
  'protection_preparation': 0,
  'demolition_removal': 1,
  'debris_transport': 2,
  'electrical_infrastructure': 3,
  'plumbing_infrastructure': 3,
  'waterproofing': 4,
  'rough_plaster': 5,
  'screed_floor_preparation': 5,
  'tile_ceramic': 6,
  'painting_finishing': 7,
  'carpentry_cabinet': 8,
  'installation_assembly': 8,
  'post_construction_cleaning': 9,
  'final_control_delivery': 10,
};

const Map<String, int> kCanonicalSortByTrade = {
  'protection_preparation': 5,
  'demolition_removal': 10,
  'debris_transport': 20,
  'electrical_infrastructure': 30,
  'plumbing_infrastructure': 40,
  'waterproofing': 50,
  'rough_plaster': 60,
  'screed_floor_preparation': 65,
  'tile_ceramic': 70,
  'painting_finishing': 80,
  'carpentry_cabinet': 90,
  'installation_assembly': 100,
  'post_construction_cleaning': 110,
  'final_control_delivery': 120,
};

class CanonicalPackagePlan {
  const CanonicalPackagePlan({
    required this.tradeId,
    required this.phaseIndex,
    required this.sequenceIndex,
    required this.sortOrder,
    required this.dependsOnTradeIds,
    required this.canStartInParallel,
  });

  final String tradeId;
  final int phaseIndex;
  final int sequenceIndex;
  final int sortOrder;
  final List<String> dependsOnTradeIds;
  final bool canStartInParallel;
}

class CanonicalWorkPackageOrder {
  CanonicalWorkPackageOrder._();

  static int sortOrderForTrade(String tradeId, {int fallback = 999}) =>
      kCanonicalSortByTrade[tradeId] ?? fallback;

  static int phaseForTrade(String tradeId, {int fallback = 2}) =>
      kCanonicalPhaseByTrade[tradeId] ?? fallback;

  /// Build ordered plans for the selected trade set only.
  static List<CanonicalPackagePlan> buildPlans(Iterable<String> tradeIds) {
    final unique = <String>[];
    final seen = <String>{};
    for (final raw in tradeIds) {
      final id = raw.trim();
      if (id.isEmpty || !seen.add(id)) continue;
      unique.add(id);
    }
    final present = seen;
    unique.sort((a, b) {
      final c = sortOrderForTrade(a).compareTo(sortOrderForTrade(b));
      if (c != 0) return c;
      return a.compareTo(b);
    });

    final plans = <CanonicalPackagePlan>[];
    for (var i = 0; i < unique.length; i++) {
      final tradeId = unique[i];
      final hard = (kHardDependsOn[tradeId] ?? const [])
          .where(present.contains)
          .toList();

      var phaseDeps = <String>[];
      if (hard.isEmpty && i > 0) {
        final myPhase = phaseForTrade(tradeId);
        final prev = unique
            .take(i)
            .where((t) => phaseForTrade(t) < myPhase)
            .toList();
        if (prev.isNotEmpty) {
          final maxPrevPhase = prev
              .map(phaseForTrade)
              .reduce((a, b) => a > b ? a : b);
          phaseDeps = prev
              .where((t) => phaseForTrade(t) == maxPrevPhase)
              .toList();
        }
      }

      final dependsOn = <String>{...hard, ...phaseDeps}.toList();
      final phaseIndex = phaseForTrade(tradeId);
      final peers = unique
          .where((t) => phaseForTrade(t) == phaseIndex && t != tradeId)
          .toList();
      final blockedByPeer = peers.any(
        (p) =>
            dependsOn.contains(p) ||
            (kHardDependsOn[p] ?? const []).contains(tradeId),
      );
      // Parallel with same-phase peers that do not depend on each other
      // (both may still depend on earlier packages such as debris).
      final canParallel = peers.isNotEmpty && !blockedByPeer;

      plans.add(
        CanonicalPackagePlan(
          tradeId: tradeId,
          phaseIndex: phaseIndex,
          sequenceIndex: i,
          sortOrder: sortOrderForTrade(tradeId),
          dependsOnTradeIds: dependsOn,
          canStartInParallel: canParallel,
        ),
      );
    }
    return plans;
  }

  static String? resolveActiveTradeId({
    required List<CanonicalPackagePlan> plans,
    required Set<String> completedTradeIds,
    Set<String> cancelledTradeIds = const {},
  }) {
    for (final plan in plans) {
      if (cancelledTradeIds.contains(plan.tradeId)) continue;
      if (completedTradeIds.contains(plan.tradeId)) continue;
      final depsOk = plan.dependsOnTradeIds.every(completedTradeIds.contains);
      if (depsOk) return plan.tradeId;
    }
    return null;
  }

  static bool demolitionPrecedesDebris(List<CanonicalPackagePlan> plans) {
    CanonicalPackagePlan? demo;
    CanonicalPackagePlan? debris;
    for (final p in plans) {
      if (p.tradeId == 'demolition_removal') demo = p;
      if (p.tradeId == 'debris_transport') debris = p;
    }
    if (demo == null || debris == null) return true;
    return demo.sequenceIndex < debris.sequenceIndex &&
        debris.dependsOnTradeIds.contains('demolition_removal');
  }

  static bool cleaningSeparatedFromDebris(List<CanonicalPackagePlan> plans) {
    CanonicalPackagePlan? cleaning;
    CanonicalPackagePlan? debris;
    for (final p in plans) {
      if (p.tradeId == 'post_construction_cleaning') cleaning = p;
      if (p.tradeId == 'debris_transport') debris = p;
    }
    if (cleaning == null || debris == null) return true;
    return cleaning.sequenceIndex > debris.sequenceIndex &&
        cleaning.tradeId != debris.tradeId;
  }
}
