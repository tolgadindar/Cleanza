import '../../models/job_card.dart';
import 'workplan_child_ordering.dart';

/// Alt iş kapsamı — ham Firestore alanlarını Türkçe gösterir.
class ChildJobScope {
  const ChildJobScope({
    required this.title,
    this.categoryId,
    this.serviceId,
    this.workArea,
    this.exactLocations = const [],
    this.workItems = const [],
    this.quantities = const [],
    this.measurements = const {},
    this.currentCondition,
    this.requestedResult,
    this.includedWork = const [],
    this.excludedWork = const [],
    this.requiredMaterials = const [],
    this.materialResponsibility,
    this.risks = const [],
    this.dependencies = const [],
    this.relevantMediaRefs = const [],
    this.customerNotes,
    this.operatorNotes,
    this.estimatedDuration,
    this.phaseIndex,
    this.sequenceIndex,
  });

  final String title;
  final String? categoryId;
  final String? serviceId;
  final String? workArea;
  final List<String> exactLocations;
  final List<String> workItems;
  final List<String> quantities;
  final Map<String, String> measurements;
  final String? currentCondition;
  final String? requestedResult;
  final List<String> includedWork;
  final List<String> excludedWork;
  final List<String> requiredMaterials;
  final String? materialResponsibility;
  final List<String> risks;
  final List<String> dependencies;
  final List<String> relevantMediaRefs;
  final String? customerNotes;
  final String? operatorNotes;
  final String? estimatedDuration;
  final int? phaseIndex;
  final int? sequenceIndex;

  factory ChildJobScope.fromJob(
    JobCard job, {
    Map<String, dynamic>? discoveryReport,
    List<JobCard> siblings = const [],
  }) {
    final raw = job.scope;
    final title = WorkPlanChildOrdering.displayName(
      job,
      discoveryReport: discoveryReport,
    );

    List<String> strList(dynamic v) {
      if (v is List) {
        return v
            .map((e) => e.toString().trim())
            .where((e) => e.isNotEmpty)
            .toList();
      }
      if (v is String && v.trim().isNotEmpty) return [v.trim()];
      return const [];
    }

    Map<String, String> measMap(dynamic v) {
      if (v is! Map) return const {};
      final out = <String, String>{};
      v.forEach((k, val) {
        if (val == null) return;
        final label = _measurementLabel(k.toString());
        final text = _readableValue(val);
        if (text != null) out[label] = text;
      });
      return out;
    }

    final deps = <String>[];
    final byId = {for (final c in siblings) c.id: c};
    for (final id in job.dependencyJobIds ?? const []) {
      final dep = byId[id];
      if (dep != null) {
        deps.add(
          WorkPlanChildOrdering.displayName(
            dep,
            discoveryReport: discoveryReport,
          ),
        );
      } else {
        deps.add('Bağlı iş adımı');
      }
    }

    if (raw != null) {
      return ChildJobScope(
        title: raw['title']?.toString().trim().isNotEmpty == true
            ? raw['title'].toString().trim()
            : title,
        categoryId: raw['categoryId']?.toString() ?? job.categoryId,
        serviceId: raw['serviceId']?.toString() ?? job.serviceId,
        workArea: raw['workArea']?.toString(),
        exactLocations: strList(raw['exactLocations']),
        workItems: strList(raw['workItems']),
        quantities: strList(raw['quantities']),
        measurements: measMap(raw['measurements'] ?? raw['measures']),
        currentCondition: raw['currentCondition']?.toString(),
        requestedResult: raw['requestedResult']?.toString(),
        includedWork: strList(raw['includedWork']),
        excludedWork: strList(raw['excludedWork']),
        requiredMaterials: strList(raw['requiredMaterials']),
        materialResponsibility: raw['materialResponsibility']?.toString(),
        risks: strList(raw['risks'] ?? raw['riskNotes']),
        dependencies: strList(raw['dependencies']).isNotEmpty
            ? strList(raw['dependencies'])
            : deps,
        relevantMediaRefs: strList(raw['relevantMediaRefs']),
        customerNotes: raw['customerNotes']?.toString() ?? job.customerNote,
        operatorNotes: raw['operatorNotes']?.toString(),
        estimatedDuration: raw['estimatedDuration']?.toString(),
        phaseIndex: job.phaseIndex,
        sequenceIndex: job.sequenceIndex,
      );
    }

    // Rapor / mevcut alanlardan üretilmiş varsayılan kapsam.
    final report = discoveryReport ?? job.discoveryReport;
    final locations = <String>[];
    final workItems = <String>[];
    if (report != null) {
      final rooms = report['rooms'] ?? report['areas'];
      if (rooms is List) {
        for (final r in rooms) {
          if (r is Map) {
            final n = r['name']?.toString() ?? r['label']?.toString();
            if (n != null && n.trim().isNotEmpty) locations.add(n.trim());
          } else if (r != null) {
            locations.add(r.toString());
          }
        }
      }
      final summary = report['summary']?.toString().trim();
      if (summary != null && summary.isNotEmpty) workItems.add(summary);
    }
    if (job.description.trim().isNotEmpty && workItems.isEmpty) {
      workItems.add(job.description.trim());
    }

    return ChildJobScope(
      title: title,
      categoryId: job.categoryId,
      serviceId: job.serviceId,
      workArea: locations.isEmpty ? null : locations.join(', '),
      exactLocations: locations,
      workItems: workItems.isEmpty
          ? ['Keşif raporuna göre $title kapsamında çalışma yapılacak.']
          : workItems,
      quantities: const [],
      measurements: measMap(report?['measurements']),
      currentCondition: report?['currentCondition']?.toString(),
      requestedResult:
          report?['requestedResult']?.toString() ??
          'Keşif raporundaki hedef sonuca uygun uygulama',
      includedWork: workItems,
      excludedWork: const ['Keşif raporunda belirtilmeyen ek işler'],
      requiredMaterials: strList(report?['materials']),
      materialResponsibility:
          job.materialProvidedBy ??
          report?['materialResponsibility']?.toString(),
      risks: strList(report?['riskNotes'] ?? report?['risks']),
      dependencies: deps,
      relevantMediaRefs: const [],
      customerNotes: job.customerNote,
      operatorNotes:
          report?['operatorNote']?.toString() ??
          (report?['executionModelExplanation'] is Map
              ? (report!['executionModelExplanation'] as Map)['operatorNote']
                    ?.toString()
              : null),
      estimatedDuration: null,
      phaseIndex: job.phaseIndex,
      sequenceIndex: job.sequenceIndex,
    );
  }

  static String _measurementLabel(String key) {
    const map = {
      'bathroomSqm': 'Banyo alanı (m²)',
      'roomCount': 'Oda sayısı',
      'wallLengthM': 'Duvar uzunluğu (m)',
      'ceilingHeightM': 'Tavan yüksekliği (m)',
      'outletCount': 'Priz adedi',
      'switchCount': 'Anahtar adedi',
      'tileSqm': 'Fayans alanı (m²)',
    };
    return map[key] ?? _humanizeKey(key);
  }

  static String _humanizeKey(String key) {
    final spaced = key
        .replaceAllMapped(RegExp(r'([A-Z])'), (m) => ' ${m[1]}')
        .replaceAll('_', ' ')
        .trim();
    if (spaced.isEmpty) return key;
    return spaced[0].toUpperCase() + spaced.substring(1);
  }

  static String? _readableValue(dynamic val) {
    if (val == null) return null;
    if (val is bool) return val ? 'Evet' : 'Hayır';
    final s = val.toString().trim();
    if (s.isEmpty || s == 'null') return null;
    return s;
  }

  /// Firestore’a yazılacak kapsam haritası (onarım / üretim).
  Map<String, dynamic> toMap() => {
    'title': title,
    if (categoryId != null) 'categoryId': categoryId,
    if (serviceId != null) 'serviceId': serviceId,
    if (workArea != null) 'workArea': workArea,
    'exactLocations': exactLocations,
    'workItems': workItems,
    'quantities': quantities,
    'measurements': measurements,
    if (currentCondition != null) 'currentCondition': currentCondition,
    if (requestedResult != null) 'requestedResult': requestedResult,
    'includedWork': includedWork,
    'excludedWork': excludedWork,
    'requiredMaterials': requiredMaterials,
    if (materialResponsibility != null)
      'materialResponsibility': materialResponsibility,
    'risks': risks,
    'dependencies': dependencies,
    'relevantMediaRefs': relevantMediaRefs,
    if (customerNotes != null) 'customerNotes': customerNotes,
    if (operatorNotes != null) 'operatorNotes': operatorNotes,
    if (estimatedDuration != null) 'estimatedDuration': estimatedDuration,
    if (phaseIndex != null) 'phaseIndex': phaseIndex,
    if (sequenceIndex != null) 'sequenceIndex': sequenceIndex,
  };
}
