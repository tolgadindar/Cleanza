import '../marketplace/discovery_flow_constants.dart';
import '../services/project_trade_registry.dart';

/// Operatörün seçebileceği usta kategorileri.
class DiscoveryTradeOption {
  const DiscoveryTradeOption({
    required this.tradeKey,
    required this.label,
    required this.categoryName,
    this.defaultPhase = 2,
  });

  final String tradeKey;
  final String label;
  final String categoryName;
  final int defaultPhase;

  Map<String, dynamic> toMap() => {
        'tradeKey': tradeKey,
        'label': label,
        'categoryName': categoryName,
        'defaultPhase': defaultPhase,
      };
}

class DiscoveryTradeCatalog {
  DiscoveryTradeCatalog._();

  /// Kanonik tradeId kullanılır; legacy `needs_*` alias registry'de kalır.
  static final all = <DiscoveryTradeOption>[
    ...ProjectTradeRegistry.activeProjectTrades().map(
      (t) => DiscoveryTradeOption(
        tradeKey: t.tradeId,
        label: t.displayName,
        categoryName: t.categoryName,
        defaultPhase: t.defaultPhase,
      ),
    ),
    const DiscoveryTradeOption(
      tradeKey: 'needs_pest',
      label: 'İlaçlama',
      categoryName: 'İlaçlama',
      defaultPhase: 4,
    ),
    const DiscoveryTradeOption(
      tradeKey: 'needs_hvac',
      label: 'Klima',
      categoryName: 'Klima',
      defaultPhase: 1,
    ),
    const DiscoveryTradeOption(
      tradeKey: 'needs_washing',
      label: 'Halı / Koltuk Yıkama',
      categoryName: 'Halı Yıkama',
      defaultPhase: 4,
    ),
    const DiscoveryTradeOption(
      tradeKey: 'needs_other',
      label: 'Beyaz Eşya / Diğer',
      categoryName: 'Diğer',
      defaultPhase: 4,
    ),
  ];

  static List<DiscoveryTradeOption> uniqueOptions() {
    final seen = <String>{};
    final out = <DiscoveryTradeOption>[];
    for (final o in all) {
      if (seen.add(o.tradeKey)) out.add(o);
    }
    return out;
  }

  static DiscoveryTradeOption? byKey(String key) {
    final resolved = ProjectTradeRegistry.resolve(key);
    if (resolved != null) {
      return DiscoveryTradeOption(
        tradeKey: resolved.tradeId,
        label: resolved.displayName,
        categoryName: resolved.categoryName,
        defaultPhase: resolved.defaultPhase,
      );
    }
    for (final o in all) {
      if (o.tradeKey == key) return o;
    }
    return null;
  }

  static List<String> defaultSequenceForSchema(String schemaId) {
    switch (schemaId) {
      case 'discovery_bathroom':
        return [
          'Kırım/söküm',
          'Moloz',
          'Su tesisatı',
          'Elektrik',
          'Su yalıtımı',
          'Fayans/seramik',
          'Montaj',
          'Boya/tavan',
          'Temizlik/final',
        ];
      case 'discovery_kitchen':
        return [
          'Söküm',
          'Su tesisatı',
          'Elektrik',
          'Fayans',
          'Marangoz/Dolap',
          'Tezgah/Montaj',
          'Boya',
          'Temizlik',
        ];
      case 'discovery_facade':
        return [
          'Cephe ön hazırlık / zemin koruma',
          'İskele/vinç organizasyonu',
          'Yüzey tamiri / çatlak onarım',
          'Dış cephe boya',
          'Temizlik / teslim',
        ];
      case 'discovery_paint_large':
        return ['Alan hazırlık/koruma', 'Alçı/sıva tamir', 'Boya badana', 'Temizlik/final'];
      case 'discovery_tile':
        return [
          'Söküm/kırım',
          'Yüzey hazırlık',
          'Su yalıtımı',
          'Fayans/seramik',
          'Derz/silikon',
          'Temizlik',
        ];
      case 'discovery_floor':
        return [
          'Söküm',
          'Zemin hazırlık/şap',
          'Parke/zemin uygulama',
          'Süpürgelik/montaj',
          'Temizlik',
        ];
      case 'discovery_roof_waterproof':
        return ['Ön temizlik/söküm', 'Yüzey hazırlık', 'İzolasyon', 'Test/kontrol', 'Final temizlik'];
      default:
        return DiscoveryFlowConstants.tradeOptions.values.toList();
    }
  }
}

/// Operatörün seçtiği usta kalemi.
class SelectedDiscoveryTrade {
  SelectedDiscoveryTrade({
    required this.tradeKey,
    required this.label,
    required this.categoryName,
    this.description = '',
    this.priority = 1,
    this.dependsOnTradeKey,
    this.canStartInParallel = false,
    this.measurementNote,
    this.mediaRefs = const [],
  });

  final String tradeKey;
  final String label;
  final String categoryName;
  String description;
  int priority;
  String? dependsOnTradeKey;
  bool canStartInParallel;
  String? measurementNote;
  List<String> mediaRefs;

  Map<String, dynamic> toMap() => {
        'tradeKey': tradeKey,
        'label': label,
        'categoryName': categoryName,
        'description': description,
        'priority': priority,
        'canStartInParallel': canStartInParallel,
        if (dependsOnTradeKey != null) 'dependsOnTradeKey': dependsOnTradeKey,
        if (measurementNote != null) 'measurementNote': measurementNote,
        'mediaRefs': mediaRefs,
      };

  factory SelectedDiscoveryTrade.fromMap(Map<String, dynamic> map) {
    final rawKey = map['tradeKey']?.toString() ?? '';
    final label = map['label']?.toString() ?? '';
    final resolved = ProjectTradeRegistry.resolve(label) ??
        ProjectTradeRegistry.resolve(rawKey) ??
        ProjectTradeRegistry.resolve(map['categoryName']?.toString());
    return SelectedDiscoveryTrade(
      tradeKey: resolved?.tradeId ?? rawKey,
      label: label.isNotEmpty ? label : (resolved?.displayName ?? rawKey),
      categoryName: map['categoryName']?.toString() ??
          resolved?.categoryName ??
          '',
      description: map['description']?.toString() ?? '',
      priority: (map['priority'] as num?)?.toInt() ?? 1,
      dependsOnTradeKey: map['dependsOnTradeKey']?.toString(),
      canStartInParallel: map['canStartInParallel'] == true,
      measurementNote: map['measurementNote']?.toString(),
      mediaRefs:
          (map['mediaRefs'] as List?)?.map((e) => e.toString()).toList() ??
              const [],
    );
  }
}
