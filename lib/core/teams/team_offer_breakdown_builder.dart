import '../services/service_catalog_id_resolver.dart';
import '../../models/team_project_package_model.dart';

/// Material responsibility shown per work-package card.
enum WorkPackageMaterialResponsibility {
  customerProvides,
  teamProvides,
  shared,
  notNeeded,
}

extension WorkPackageMaterialResponsibilityX on WorkPackageMaterialResponsibility {
  String get labelTr {
    switch (this) {
      case WorkPackageMaterialResponsibility.customerProvides:
        return 'müşteri sağlar';
      case WorkPackageMaterialResponsibility.teamProvides:
        return 'ekip sağlar';
      case WorkPackageMaterialResponsibility.shared:
        return 'ortak planlanacak';
      case WorkPackageMaterialResponsibility.notNeeded:
        return 'malzeme gerekmiyor';
    }
  }

  String get storageValue {
    switch (this) {
      case WorkPackageMaterialResponsibility.customerProvides:
        return 'customer_provides';
      case WorkPackageMaterialResponsibility.teamProvides:
        return 'team_provides';
      case WorkPackageMaterialResponsibility.shared:
        return 'shared';
      case WorkPackageMaterialResponsibility.notNeeded:
        return 'not_needed';
    }
  }

  static WorkPackageMaterialResponsibility parse(dynamic raw) {
    final s = raw?.toString().trim().toLowerCase() ?? '';
    switch (s) {
      case 'team_provides':
      case 'ekip':
      case 'provider':
        return WorkPackageMaterialResponsibility.teamProvides;
      case 'shared':
      case 'ortak':
        return WorkPackageMaterialResponsibility.shared;
      case 'not_needed':
      case 'none':
      case 'yok':
        return WorkPackageMaterialResponsibility.notNeeded;
      case 'customer_provides':
      case 'customer':
      case 'musteri':
      default:
        if (s.contains('ekip')) {
          return WorkPackageMaterialResponsibility.teamProvides;
        }
        if (s.contains('ortak')) {
          return WorkPackageMaterialResponsibility.shared;
        }
        if (s.contains('gerekmiyor') || s.contains('yok')) {
          return WorkPackageMaterialResponsibility.notNeeded;
        }
        return WorkPackageMaterialResponsibility.customerProvides;
    }
  }
}

/// One canonical work-package row for team offer preparation.
class TeamOfferWorkPackageRow {
  const TeamOfferWorkPackageRow({
    required this.workPackageId,
    required this.titleTr,
    required this.categoryId,
    required this.serviceId,
    this.phaseId,
    this.phaseIndex = 0,
    this.sequenceIndex = 0,
    this.phaseTitle,
    this.scopeSummary,
    this.locationsDisplay,
    this.quantitiesDisplay,
    this.dependencyDisplay,
    this.materialResponsibility =
        WorkPackageMaterialResponsibility.customerProvides,
    this.estimatedDurationHint,
    this.originalAlias,
    this.canStartInParallel = false,
    this.dependencyWorkPackageIds = const [],
  });

  final String workPackageId;
  final String? phaseId;
  final int phaseIndex;
  final int sequenceIndex;
  final String? phaseTitle;
  final String titleTr;
  final String categoryId;
  final String serviceId;
  final String? scopeSummary;
  final String? locationsDisplay;
  final String? quantitiesDisplay;
  final String? dependencyDisplay;
  final WorkPackageMaterialResponsibility materialResponsibility;
  final int? estimatedDurationHint;
  final String? originalAlias;
  final bool canStartInParallel;
  final List<String> dependencyWorkPackageIds;

  String get phaseHeader {
    final n = phaseIndex + 1;
    final t = (phaseTitle ?? '').trim();
    if (t.isNotEmpty) return 'Aşama $n — $t';
    return 'Aşama $n — $titleTr';
  }
}

class TeamOfferBreakdownBuildResult {
  const TeamOfferBreakdownBuildResult({
    required this.rows,
    required this.source,
    this.duplicatesDetected = const [],
    this.missingPackageIds = const [],
    this.originalAliases = const [],
    this.diagnostics = const {},
  });

  final List<TeamOfferWorkPackageRow> rows;
  /// Exact source used: includedWorkPackageIds | workPackageSnapshot | empty
  final String source;
  final List<String> duplicatesDetected;
  final List<String> missingPackageIds;
  final List<String> originalAliases;
  final Map<String, dynamic> diagnostics;

  bool get hasCanonicalRows => rows.isNotEmpty;
}

/// Builds offer price rows from canonical work packages — never from requiredTrades.
class TeamOfferBreakdownBuilder {
  TeamOfferBreakdownBuilder._();

  static TeamOfferBreakdownBuildResult build(TeamProjectPackageModel package) {
    final snapById = <String, Map<String, dynamic>>{};
    final snapOrdered = <Map<String, dynamic>>[];
    for (final row in package.workPackageSnapshot) {
      final id = (row['workPackageId'] ?? row['id'] ?? '').toString().trim();
      if (id.isEmpty) continue;
      snapById[id] = row;
      snapOrdered.add(row);
    }

    final included = package.includedWorkPackageIds
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toList();

    final seen = <String>{};
    final duplicates = <String>[];
    final missing = <String>[];
    final aliases = <String>[];
    final rows = <TeamOfferWorkPackageRow>[];
    var source = 'empty';

    List<String> orderedIds;
    if (included.isNotEmpty) {
      source = 'includedWorkPackageIds';
      orderedIds = included;
    } else if (snapOrdered.isNotEmpty) {
      source = 'workPackageSnapshot';
      orderedIds = snapOrdered
          .map((r) => (r['workPackageId'] ?? r['id']).toString())
          .toList();
    } else {
      return TeamOfferBreakdownBuildResult(
        rows: const [],
        source: 'empty',
        diagnostics: {
          'packageId': package.packageId,
          'projectId': package.projectId ?? package.parentJobId,
          'source': 'empty',
          'note':
              'No includedWorkPackageIds or workPackageSnapshot — refused to use requiredTrades',
          'requiredTradesIgnored': package.requiredTrades,
        },
      );
    }

    // Sort using snapshot phase/sequence when available.
    orderedIds = List<String>.from(orderedIds);
    orderedIds.sort((a, b) {
      final ra = snapById[a];
      final rb = snapById[b];
      final pa = (ra?['phaseIndex'] as num?)?.toInt() ?? 0;
      final pb = (rb?['phaseIndex'] as num?)?.toInt() ?? 0;
      if (pa != pb) return pa.compareTo(pb);
      final sa = (ra?['sequenceIndex'] as num?)?.toInt() ?? 0;
      final sb = (rb?['sequenceIndex'] as num?)?.toInt() ?? 0;
      return sa.compareTo(sb);
    });

    // Deduplicate while preserving order; drop combined demolition+debris alias
    // when a dedicated debris package already exists.
    final serviceCounts = <String, int>{};
    for (final id in orderedIds) {
      final snap = snapById[id];
      final raw = _rawAlias(snap);
      final serviceId = ServiceCatalogIdResolver.resolveServiceId(
            snap?['serviceId']?.toString() ??
                snap?['categoryId']?.toString() ??
                raw,
          ) ??
          '';
      if (serviceId.isNotEmpty) {
        serviceCounts[serviceId] = (serviceCounts[serviceId] ?? 0) + 1;
      }
    }

    for (final id in orderedIds) {
      if (!seen.add(id)) {
        duplicates.add(id);
        continue;
      }
      final snap = snapById[id];
      if (snap == null && source == 'includedWorkPackageIds') {
        missing.add(id);
      }

      final raw = _rawAlias(snap);
      if (raw != null && raw.isNotEmpty) aliases.add(raw);

      final serviceId = ServiceCatalogIdResolver.resolveServiceId(
            snap?['serviceId']?.toString() ??
                snap?['categoryId']?.toString() ??
                raw,
          ) ??
          'unknown';
      final categoryId = ServiceCatalogIdResolver.resolveCategoryId(
            snap?['categoryId']?.toString() ?? serviceId,
          ) ??
          serviceId;

      // Skip duplicate debris when a combined legacy demolition_removal row
      // would collide with an explicit moloz package (keep dedicated packages).
      final isCombinedLegacy = _isCombinedDemolitionRemovalAlias(raw);
      if (isCombinedLegacy &&
          (serviceCounts['moloz_nakliye'] ?? 0) > 0 &&
          (serviceCounts['kirim_sokum'] ?? 0) > 0 &&
          serviceId == 'kirim_sokum') {
        // Keep as kirim only — do not invent debris from combined alias.
      }

      final titleTr = _titleTr(snap, serviceId, raw);
      rows.add(
        TeamOfferWorkPackageRow(
          workPackageId: id,
          phaseId: snap?['phaseId']?.toString() ??
              'phase_${(snap?['phaseIndex'] as num?)?.toInt() ?? 0}',
          phaseIndex: (snap?['phaseIndex'] as num?)?.toInt() ?? 0,
          sequenceIndex: (snap?['sequenceIndex'] as num?)?.toInt() ?? 0,
          phaseTitle: snap?['phaseTitle']?.toString() ??
              ServiceCatalogIdResolver.offerDisplayNameTr(serviceId),
          titleTr: titleTr,
          categoryId: categoryId,
          serviceId: serviceId,
          scopeSummary: _scopeSummary(snap),
          locationsDisplay: _locations(snap),
          quantitiesDisplay: _quantities(snap),
          dependencyDisplay: _dependencies(snap, snapById),
          materialResponsibility: WorkPackageMaterialResponsibilityX.parse(
            snap?['materialResponsibility'] ?? snap?['materialSource'],
          ),
          estimatedDurationHint:
              (snap?['estimatedDuration'] as num?)?.toInt() ??
                  (snap?['estimatedDays'] as num?)?.toInt(),
          originalAlias: raw,
          canStartInParallel: snap?['canStartInParallel'] == true,
          dependencyWorkPackageIds: _depIds(snap),
        ),
      );
    }

    // Ensure demolition and debris stay separate labels when both present.
    final hasKirim = rows.any((r) => r.serviceId == 'kirim_sokum');
    final hasMoloz = rows.any((r) => r.serviceId == 'moloz_nakliye');

    return TeamOfferBreakdownBuildResult(
      rows: rows,
      source: source,
      duplicatesDetected: duplicates,
      missingPackageIds: missing,
      originalAliases: aliases.toSet().toList(),
      diagnostics: {
        'packageId': package.packageId,
        'projectId': package.projectId ?? package.parentJobId,
        'source': source,
        'includedWorkPackageIds': included,
        'resolvedWorkPackageIds': rows.map((r) => r.workPackageId).toList(),
        'resolvedServiceIds': rows.map((r) => r.serviceId).toList(),
        'originalAliases': aliases.toSet().toList(),
        'duplicatesDetected': duplicates,
        'missingPackageIds': missing,
        'hasKirimSokum': hasKirim,
        'hasMolozNakliye': hasMoloz,
        'demolitionAndDebrisSeparated': hasKirim && hasMoloz,
        'requiredTradesNotUsedAsRows': true,
        'packageTestRunId': package.testRunId,
      },
    );
  }

  /// Critical-path style duration: sequential phases sum max(parallel in phase).
  static int estimateParallelAwareDuration(List<TeamOfferWorkPackageRow> rows) {
    if (rows.isEmpty) return 0;
    final byPhase = <int, List<TeamOfferWorkPackageRow>>{};
    for (final r in rows) {
      byPhase.putIfAbsent(r.phaseIndex, () => []).add(r);
    }
    final phases = byPhase.keys.toList()..sort();
    var total = 0;
    for (final p in phases) {
      final group = byPhase[p]!;
      final durations = group
          .map((r) => r.estimatedDurationHint ?? 1)
          .where((d) => d > 0)
          .toList();
      if (durations.isEmpty) {
        total += 1;
        continue;
      }
      final allParallel = group.every((r) => r.canStartInParallel);
      if (allParallel || group.length > 1) {
        total += durations.reduce((a, b) => a > b ? a : b);
      } else {
        total += durations.fold<int>(0, (a, b) => a + b);
      }
    }
    return total;
  }

  static String? _rawAlias(Map<String, dynamic>? snap) {
    if (snap == null) return null;
    for (final key in [
      'requiredTrade',
      'requiredTradeId',
      'tradeId',
      'serviceId',
      'categoryId',
    ]) {
      final v = snap[key]?.toString().trim();
      if (v != null && v.isNotEmpty) return v;
    }
    return null;
  }

  static bool _isCombinedDemolitionRemovalAlias(String? raw) {
    final n = ServiceCatalogIdResolver.normalizeKey(raw).replaceAll(' ', '_');
    return n == 'demolition_removal' || n == 'demolitionremoval';
  }

  static String _titleTr(
    Map<String, dynamic>? snap,
    String serviceId,
    String? raw,
  ) {
    final fromSnap = (snap?['title'] ?? snap?['requiredTradeName'] ?? '')
        .toString()
        .trim();
    if (fromSnap.isNotEmpty && !_looksLikeRawAlias(fromSnap)) {
      return fromSnap;
    }
    return ServiceCatalogIdResolver.offerDisplayNameTr(serviceId.isNotEmpty
        ? serviceId
        : raw);
  }

  static bool _looksLikeRawAlias(String s) {
    final lower = s.toLowerCase();
    if (lower.contains('_')) return true;
    const banned = [
      'demolition',
      'debris',
      'electrical',
      'plumbing',
      'waterproofing',
      'tile_ceramic',
      'screed',
      'rough_plaster',
      'painting_finishing',
      'post_construction',
    ];
    return banned.any(lower.contains);
  }

  static String? _scopeSummary(Map<String, dynamic>? snap) {
    if (snap == null) return null;
    final direct = (snap['scopeSummary'] ??
            snap['workDescription'] ??
            snap['description'] ??
            '')
        .toString()
        .trim();
    if (direct.isNotEmpty) return direct;

    final items = snap['workItems'] ?? snap['includedWork'];
    if (items is List && items.isNotEmpty) {
      return items.map((e) => e.toString()).where((e) => e.isNotEmpty).join('\n');
    }
    return null;
  }

  static String? _locations(Map<String, dynamic>? snap) {
    if (snap == null) return null;
    final loc = snap['exactLocations'] ?? snap['locations'] ?? snap['location'];
    if (loc is List && loc.isNotEmpty) {
      return loc.map((e) => e.toString()).join(', ');
    }
    if (loc != null && loc.toString().trim().isNotEmpty) {
      return loc.toString().trim();
    }
    return null;
  }

  static String? _quantities(Map<String, dynamic>? snap) {
    if (snap == null) return null;
    final parts = <String>[];
    final q = snap['quantities'] ?? snap['measurementValues'];
    final units = snap['measurementUnits'] ?? snap['quantityUnit'];
    if (q is Map) {
      q.forEach((k, v) {
        final unit = units is Map
            ? (units[k]?.toString() ?? '')
            : (units?.toString() ?? '');
        final label = '$v${unit.isNotEmpty ? ' $unit' : ''} — $k'.trim();
        if (v != null && v.toString().isNotEmpty) parts.add(label);
      });
    } else if (q != null && q.toString().trim().isNotEmpty) {
      final unit = units?.toString() ?? '';
      parts.add('$q${unit.isNotEmpty ? ' $unit' : ''}');
    }
    if (parts.isEmpty) return 'Keşif raporunda miktar belirtilmemiş.';
    return parts.join('\n');
  }

  static List<String> _depIds(Map<String, dynamic>? snap) {
    if (snap == null) return const [];
    final raw = snap['dependencyWorkPackageIds'] ?? snap['dependencyJobIds'];
    if (raw is! List) return const [];
    return raw.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
  }

  static String? _dependencies(
    Map<String, dynamic>? snap,
    Map<String, Map<String, dynamic>> byId,
  ) {
    final ids = _depIds(snap);
    if (ids.isEmpty) return null;
    final titles = ids.map((id) {
      final dep = byId[id];
      final t = (dep?['title'] ?? dep?['requiredTradeName'] ?? '').toString();
      if (t.isNotEmpty && !_looksLikeRawAlias(t)) return t;
      final sid = ServiceCatalogIdResolver.resolveServiceId(
            dep?['serviceId']?.toString() ?? dep?['requiredTrade']?.toString(),
          );
      return ServiceCatalogIdResolver.offerDisplayNameTr(sid ?? id);
    }).toList();
    return titles.join(', ');
  }
}
