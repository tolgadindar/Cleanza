import 'project_trade_registry.dart';
import 'service_catalog.dart';
import '../marketplace/canonical_work_package_order.dart';

/// Bir iş planı fazı.
class WorkPlanPhase {
  const WorkPlanPhase({required this.index, required this.title});

  final int index;
  final String title;
}

/// Keşif raporundan üretilen alt iş taslağı.
class ChildJobDraft {
  const ChildJobDraft({
    required this.tradeKey,
    required this.serviceCategory,
    required this.serviceName,
    required this.requiredTrade,
    required this.phaseIndex,
    required this.sequenceIndex,
    this.requiredTradeId,
    this.categoryId,
    this.serviceId,
    this.catalogResolved = true,
    this.description,
    this.canStartInParallel = false,
    this.dependsOnPhaseIndex,
    this.dependsOnTradeIds = const [],
  });

  final String tradeKey;
  final String serviceCategory;
  final String serviceName;
  final String requiredTrade;
  final String? requiredTradeId;
  final String? categoryId;
  final String? serviceId;
  final bool catalogResolved;
  final int phaseIndex;
  final int sequenceIndex;
  final String? description;
  final bool canStartInParallel;
  final int? dependsOnPhaseIndex;
  final List<String> dependsOnTradeIds;

  /// İlk paket (bağımlılıksız) hemen açılır.
  bool get opensImmediately => dependsOnTradeIds.isEmpty;

  Map<String, dynamic> toMap() => {
    'tradeKey': tradeKey,
    'serviceCategory': serviceCategory,
    'serviceName': serviceName,
    'requiredTrade': requiredTrade,
    if (requiredTradeId != null) 'requiredTradeId': requiredTradeId,
    if (categoryId != null) 'categoryId': categoryId,
    if (serviceId != null) 'serviceId': serviceId,
    'catalogResolved': catalogResolved,
    'phaseIndex': phaseIndex,
    'sequenceIndex': sequenceIndex,
    'canStartInParallel': canStartInParallel,
    'dependsOnPhaseIndex': dependsOnPhaseIndex,
    'dependsOnTradeIds': dependsOnTradeIds,
    if (description != null) 'description': description,
  };
}

/// Üretilen iş planı.
class WorkPlan {
  const WorkPlan({required this.phases, required this.childJobDrafts});

  final List<WorkPlanPhase> phases;
  final List<ChildJobDraft> childJobDrafts;

  bool get isEmpty => childJobDrafts.isEmpty;
}

/// Kategori-bağımsız iş planı üretici.
class WorkPlanGenerator {
  WorkPlanGenerator._();

  static const _renovationPhases = [
    WorkPlanPhase(index: 0, title: 'Kırım / Söküm'),
    WorkPlanPhase(index: 1, title: 'İlk moloz toplama'),
    WorkPlanPhase(index: 2, title: 'Altyapı: Elektrik + Su'),
    WorkPlanPhase(index: 3, title: 'Su yalıtımı'),
    WorkPlanPhase(index: 4, title: 'Yüzey hazırlığı'),
    WorkPlanPhase(index: 5, title: 'Fayans / Seramik'),
    WorkPlanPhase(index: 6, title: 'Boya / Kaplama'),
    WorkPlanPhase(index: 7, title: 'Montaj / Marangoz'),
    WorkPlanPhase(index: 8, title: 'Temizlik / Son kontrol'),
  ];

  static const _cleaningPhases = [
    WorkPlanPhase(index: 0, title: 'Ön kontrol'),
    WorkPlanPhase(index: 1, title: 'Ana temizlik'),
    WorkPlanPhase(index: 2, title: 'Detay temizlik'),
    WorkPlanPhase(index: 3, title: 'Son kontrol'),
  ];

  static const _washingPhases = [
    WorkPlanPhase(index: 0, title: 'Alım/Yerinde hazırlık'),
    WorkPlanPhase(index: 1, title: 'Yıkama/Temizleme'),
    WorkPlanPhase(index: 2, title: 'Kurutma/Kontrol'),
    WorkPlanPhase(index: 3, title: 'Teslim'),
  ];

  static const _pestPhases = [
    WorkPlanPhase(index: 0, title: 'Ön tespit'),
    WorkPlanPhase(index: 1, title: 'Uygulama'),
    WorkPlanPhase(index: 2, title: 'Güvenlik bekleme/uyarı'),
    WorkPlanPhase(index: 3, title: 'Kontrol/tekrar planı'),
  ];

  static const _appliancePhases = [
    WorkPlanPhase(index: 0, title: 'Arıza tespit'),
    WorkPlanPhase(index: 1, title: 'Parça/işçilik teklifi'),
    WorkPlanPhase(index: 2, title: 'Onarım'),
    WorkPlanPhase(index: 3, title: 'Test/teslim'),
  ];

  static const _movingPhases = [
    WorkPlanPhase(index: 0, title: 'Ön hazırlık'),
    WorkPlanPhase(index: 1, title: 'Taşıma/toplama'),
    WorkPlanPhase(index: 2, title: 'Bertaraf/teslim'),
    WorkPlanPhase(index: 3, title: 'Son kontrol'),
  ];

  static List<WorkPlanPhase> phasesForFamily(ServiceFamily family) {
    switch (family) {
      case ServiceFamily.renovationProject:
      case ServiceFamily.tileFloor:
      case ServiceFamily.paintSurface:
        return _renovationPhases;
      case ServiceFamily.cleaning:
        return _cleaningPhases;
      case ServiceFamily.washing:
        return _washingPhases;
      case ServiceFamily.pestControl:
        return _pestPhases;
      case ServiceFamily.appliance:
      case ServiceFamily.hvac:
        return _appliancePhases;
      case ServiceFamily.movingDebris:
        return _movingPhases;
      default:
        return _renovationPhases;
    }
  }

  /// Keşif raporundaki trade seçimlerinden faz sıralı iş planı üretir.
  static WorkPlan generate({
    required ServiceFamily family,
    required List<String> selectedTrades,
    Map<String, dynamic>? report,
  }) {
    final phases = phasesForFamily(family);
    final resolved = <String, ProjectTradeDefinition?>{};

    void addRaw(String raw) {
      final trade = ProjectTradeRegistry.resolve(raw);
      final tradeId = trade?.tradeId ?? 'unresolved_${raw.hashCode}';
      resolved.putIfAbsent(tradeId, () => trade);
    }

    for (final raw in selectedTrades) {
      addRaw(raw);
    }

    final selectedObjects = report?['selectedTrades'];
    if (selectedObjects is List) {
      for (final item in selectedObjects) {
        if (item is! Map) continue;
        final label = item['label']?.toString() ?? '';
        final key = item['tradeKey']?.toString() ?? '';
        final cat = item['categoryName']?.toString() ?? '';
        final trade =
            ProjectTradeRegistry.resolve(label) ??
            ProjectTradeRegistry.resolve(cat) ??
            ProjectTradeRegistry.resolve(key);
        if (trade != null) {
          resolved.putIfAbsent(trade.tradeId, () => trade);
        } else {
          final fallback = label.isNotEmpty ? label : key;
          if (fallback.isNotEmpty) addRaw(fallback);
        }
      }
    }

    final plans = CanonicalWorkPackageOrder.buildPlans(resolved.keys);
    final drafts = <ChildJobDraft>[];
    for (final plan in plans) {
      final t = resolved[plan.tradeId];
      final display = t?.displayName ?? plan.tradeId;
      drafts.add(
        ChildJobDraft(
          tradeKey: t?.tradeId ?? plan.tradeId,
          serviceCategory: display,
          serviceName: display,
          requiredTrade: display,
          requiredTradeId: t?.tradeId ?? plan.tradeId,
          categoryId: t?.categoryId,
          serviceId: t?.serviceId,
          catalogResolved: t != null,
          phaseIndex: plan.phaseIndex,
          sequenceIndex: plan.sequenceIndex,
          canStartInParallel: plan.canStartInParallel,
          dependsOnPhaseIndex: plan.dependsOnTradeIds.isEmpty
              ? null
              : plan.dependsOnTradeIds
                    .map(CanonicalWorkPackageOrder.phaseForTrade)
                    .fold<int>(0, (a, b) => a > b ? a : b),
          dependsOnTradeIds: plan.dependsOnTradeIds,
          description: _tradeDescription(report, plan.tradeId),
        ),
      );
    }

    return WorkPlan(phases: phases, childJobDrafts: drafts);
  }

  static String? _tradeDescription(Map<String, dynamic>? report, String trade) {
    if (report == null) return null;
    final details = report['tradeDetails'];
    if (details is Map && details[trade] != null) {
      return details[trade].toString();
    }
    return null;
  }
}
