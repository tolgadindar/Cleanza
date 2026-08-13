import '../marketplace/category_marketplace_rules.dart';
import '../services/master_category_catalog.dart';
import '../services/service_catalog.dart';
import 'discovery_flow_constants.dart';
import 'job_flow_decision_service.dart';
import 'request_type.dart';

/// Parent proje başlığı — trade adından türetilmez; müşteri sonucundan gelir.
class ProjectTitleResolver {
  ProjectTitleResolver._();

  static const _tradeOnlyTitles = {
    'moloz',
    'moloz / nakliye',
    'moloz nakliye',
    'elektrik',
    'su tesisati',
    'su tesisatı',
    'tesisat',
    'fayans',
    'fayans / seramik',
    'temizlik',
    'kirim',
    'kırım',
    'kırım / söküm',
    'kirim / sokum',
    'siva',
    'sıva',
    'boya',
    'nakliye',
    'tadilat',
  };

  /// Mevcut başlık trade-only ise true (onarım adayı).
  static bool isTradeOnlyTitle(String? title) {
    final n = CategoryMarketplaceRules.normalizeTr(title);
    if (n.isEmpty) return true;
    if (_tradeOnlyTitles.contains(n)) return true;
    // "Elektrik — Keşif sonrası iş" gibi jenerik paket başlıkları parent olmamalı
    if (n.contains('kesif sonrasi') || n.contains('keşif sonrası')) return true;
    return false;
  }

  static String resolve({
    String? existingTitle,
    String? categoryId,
    String? categoryName,
    String? serviceId,
    String? serviceName,
    Map<String, dynamic>? answers,
    Map<String, dynamic>? discoveryReport,
    List<String>? requiredTrades,
    RequestType? requestType,
  }) {
    final report = discoveryReport;
    String? goal = report?['customerGoal']?.toString().trim();
    goal ??= report?['projectTitle']?.toString().trim();
    if ((goal == null || goal.isEmpty) && report?['customerSummary'] is Map) {
      goal = (report!['customerSummary'] as Map)['projectTitle']
          ?.toString()
          .trim();
    }
    if (goal != null && goal.isNotEmpty && !isTradeOnlyTitle(goal)) {
      return _ensureProjeSuffix(goal);
    }

    if (requestType == RequestType.directService ||
        requestType == RequestType.remotePreDiscovery) {
      final svc = ServiceCatalog.resolveOrFallback(
        serviceId: serviceId,
        serviceName: serviceName,
        categoryId: categoryId,
        categoryName: categoryName,
      );
      if (svc.serviceId == 'moloz_nakliye') {
        return 'Moloz Toplama ve Tahliye';
      }
      if (svc.serviceId == 'temizlik' ||
          CategoryMarketplaceRules.normalizeTr(categoryId ?? '') ==
              'temizlik') {
        return svc.serviceName;
      }
      if (!isTradeOnlyTitle(existingTitle)) {
        return existingTitle!.trim();
      }
      return svc.serviceName;
    }

    final rooms = _roomsFrom(answers, report);
    final trades = _tradesFrom(answers, requiredTrades, report);
    final flat = _flatText(answers, report);

    if (_has(flat, answers, ['komple_mutfak', 'mutfak_tadilati']) ||
        (trades.contains('mutfak') && rooms.any((r) => r.contains('mutfak')))) {
      return 'Mutfak Yenileme Projesi';
    }
    if (_has(flat, answers, ['komple_banyo', 'banyo_tadilati']) ||
        (trades.length > 1 && rooms.any((r) => r.contains('banyo')))) {
      return 'Banyo Yenileme Projesi';
    }
    if (_has(flat, answers, [
          'komple_tadilat',
          'tam_tadilat',
          'full_renovation',
        ]) ||
        trades.length >= 3) {
      return 'Komple Daire Tadilatı';
    }
    if (_has(flat, answers, ['ofis', 'office'])) {
      return 'Ofis Yenileme Projesi';
    }
    // Serbest metin/etiket substring taraması burada KULLANILMAZ: "cephe" gibi
    // anahtarlar Boya/Badana'daki "Cephe" yüzey seçeneği veya benzer alakasız
    // cevaplarla eşleşip yanlış kategoriye "Çatı ve Teras" başlığı üretiyordu.
    // Bu tetikleyici yalnızca yapısal bir boolean cevap bayrağıyla tetiklenir.
    if (_hasStructuredFlag(answers, ['cati', 'teras', 'roof'])) {
      return 'Çatı ve Teras Yenileme Projesi';
    }

    final master = MasterCategoryCatalog.resolve(
      categoryId: categoryId,
      categoryName: categoryName,
      serviceId: serviceId,
    );
    if (master != null && master.alwaysProject) {
      return '${master.displayNameTr} Projesi';
    }

    if (rooms.length == 1) {
      final room = rooms.first;
      if (room.contains('mutfak')) return 'Mutfak Yenileme Projesi';
      if (room.contains('banyo')) return 'Banyo Yenileme Projesi';
      return '${_capitalize(room)} Yenileme Projesi';
    }

    if (existingTitle != null &&
        existingTitle.trim().isNotEmpty &&
        !isTradeOnlyTitle(existingTitle)) {
      return _ensureProjeSuffix(existingTitle.trim());
    }

    return 'Yenileme Projesi';
  }

  static String workPackageTitle({
    required String tradeOrCategory,
    Map<String, dynamic>? discoveryReport,
    List<String>? locations,
    String? scopeSummary,
  }) {
    final locs = locations ?? const [];
    final where = locs.isEmpty ? '' : ' — ${locs.join(', ')}';
    final n = CategoryMarketplaceRules.normalizeTr(tradeOrCategory);
    if (n.contains('moloz') ||
        n.contains('nakliye') ||
        n.contains('hafriyat')) {
      return 'Söküm sonrası molozun toplanması, taşınması ve bertaraf edilmesi$where';
    }
    if (n.contains('elektrik')) {
      return 'Elektrik altyapısının yenilenmesi$where';
    }
    if (n.contains('su') || n.contains('tesisat')) {
      return 'Su tesisatı hatlarının düzenlenmesi$where';
    }
    if (n.contains('fayans') || n.contains('seramik')) {
      return 'Duvar ve zemin seramik uygulamaları$where';
    }
    if (n.contains('temizlik') || n.contains('insaat sonrasi')) {
      return 'İnşaat sonrası detaylı temizlik$where';
    }
    if (n.contains('kirim') || n.contains('sokum') || n.contains('söküm')) {
      return 'Kırım ve söküm çalışmaları$where';
    }
    if (scopeSummary != null && scopeSummary.trim().length > 12) {
      return scopeSummary.trim();
    }
    final nice = tradeOrCategory.trim();
    if (nice.isEmpty) return 'İş paketi$where';
    return '$nice kapsamındaki uygulama$where';
  }

  static bool _has(
    String flat,
    Map<String, dynamic>? answers,
    List<String> keys,
  ) {
    for (final k in keys) {
      final nk = CategoryMarketplaceRules.normalizeTr(k);
      if (flat.contains(nk)) return true;
      if (answers != null && (answers[k] == true || answers[nk] == true)) {
        return true;
      }
    }
    return false;
  }

  /// [_has] gibi ama serbest metin taraması yapmaz — yalnızca yapısal boolean
  /// cevap bayraklarını kontrol eder. Kategori genelinde henüz karşılığı
  /// olmayan (örn. çatı/teras) tetikleyiciler için, alakasız metinlerle yanlış
  /// eşleşmeyi önlemek amacıyla kullanılır.
  static bool _hasStructuredFlag(
    Map<String, dynamic>? answers,
    List<String> keys,
  ) {
    if (answers == null) return false;
    for (final k in keys) {
      final nk = CategoryMarketplaceRules.normalizeTr(k);
      if (answers[k] == true || answers[nk] == true) return true;
    }
    return false;
  }

  static String _flatText(
    Map<String, dynamic>? answers,
    Map<String, dynamic>? report,
  ) {
    final buf = StringBuffer();
    void add(dynamic v) {
      if (v == null) return;
      if (v is Map) {
        v.forEach((_, val) => add(val));
      } else if (v is List) {
        for (final e in v) {
          add(e);
        }
      } else {
        buf.write(' ${CategoryMarketplaceRules.normalizeTr(v.toString())}');
      }
    }

    add(answers);
    add(report);
    return buf.toString();
  }

  static List<String> _roomsFrom(
    Map<String, dynamic>? answers,
    Map<String, dynamic>? report,
  ) {
    final out = <String>[];
    void collect(dynamic raw) {
      if (raw is List) {
        for (final e in raw) {
          if (e is Map) {
            final n = e['name']?.toString() ?? e['label']?.toString();
            if (n != null && n.trim().isNotEmpty) {
              out.add(CategoryMarketplaceRules.normalizeTr(n));
            }
          } else if (e != null) {
            out.add(CategoryMarketplaceRules.normalizeTr(e.toString()));
          }
        }
      }
    }

    collect(answers?['rooms'] ?? answers?['locations']);
    collect(report?['rooms'] ?? report?['areas'] ?? report?['locations']);
    return out;
  }

  static List<String> _tradesFrom(
    Map<String, dynamic>? answers,
    List<String>? requiredTrades,
    Map<String, dynamic>? report,
  ) {
    final out = <String>[];
    if (requiredTrades != null) {
      out.addAll(requiredTrades.map(CategoryMarketplaceRules.normalizeTr));
    }
    final listed = answers?['requiredTrades'] ?? report?['selectedTrades'];
    if (listed is List) {
      for (final e in listed) {
        if (e is Map) {
          out.add(
            CategoryMarketplaceRules.normalizeTr(
              e['tradeKey']?.toString() ?? e['label']?.toString(),
            ),
          );
        } else {
          out.add(CategoryMarketplaceRules.normalizeTr(e.toString()));
        }
      }
    }
    for (final key in DiscoveryFlowConstants.tradeOptions.keys) {
      if (answers?[key] == true) {
        out.add(CategoryMarketplaceRules.normalizeTr(key));
      }
    }
    return out.where((e) => e.isNotEmpty).toList();
  }

  static String _ensureProjeSuffix(String title) {
    final n = CategoryMarketplaceRules.normalizeTr(title);
    if (n.contains('proje')) return title;
    return '$title Projesi';
  }

  static String _capitalize(String s) {
    if (s.isEmpty) return s;
    return s[0].toUpperCase() + s.substring(1);
  }
}

/// Moloz miktarı — birimsiz geçersiz.
class DebrisQuantity {
  const DebrisQuantity({required this.value, required this.unit});

  final double value;
  final String unit;

  static const allowedUnits = {'çuval', 'cuval', 'm3', 'm³', 'kg', 'ton'};

  static DebrisQuantity? tryParse({
    num? value,
    String? unit,
    Map<String, dynamic>? fields,
  }) {
    final v =
        value?.toDouble() ??
        (fields?['estimatedBagCount'] as num?)?.toDouble() ??
        (fields?['estimatedVolumeM3'] as num?)?.toDouble() ??
        (fields?['estimatedWeightKg'] as num?)?.toDouble();
    var u = (unit ?? fields?['quantityUnit']?.toString() ?? '').trim();
    if (v == null || v <= 0) return null;
    if (u.isEmpty) {
      if (fields?['estimatedBagCount'] != null) u = 'çuval';
      if (fields?['estimatedVolumeM3'] != null) u = 'm³';
      if (fields?['estimatedWeightKg'] != null) u = 'kg';
    }
    if (u.isEmpty) return null;
    final nu = CategoryMarketplaceRules.normalizeTr(u);
    if (!allowedUnits.contains(nu) && !allowedUnits.contains(u.toLowerCase())) {
      return null;
    }
    return DebrisQuantity(value: v, unit: u);
  }

  static bool isValid({
    num? value,
    String? unit,
    Map<String, dynamic>? fields,
  }) => tryParse(value: value, unit: unit, fields: fields) != null;

  String get displayTr {
    final u = unit.toLowerCase();
    if (u.contains('çuval') || u.contains('cuval')) {
      return 'Yaklaşık ${value == value.roundToDouble() ? value.toInt() : value} çuval';
    }
    if (u.contains('m')) {
      return 'Yaklaşık ${value.toString().replaceAll('.', ',')} m³';
    }
    if (u.contains('kg')) {
      return 'Yaklaşık ${_formatKg(value)} kg';
    }
    if (u.contains('ton')) {
      return 'Yaklaşık ${value.toString().replaceAll('.', ',')} ton';
    }
    return 'Yaklaşık $value $unit';
  }

  static String _formatKg(double v) {
    final i = v.round();
    final s = i.toString();
    final buf = StringBuffer();
    for (var i = 0; i < s.length; i++) {
      final fromEnd = s.length - i;
      if (i > 0 && fromEnd % 3 == 0) buf.write('.');
      buf.write(s[i]);
    }
    return buf.toString();
  }
}

/// Güçlü proje tetikleyicileri — başlık string’ine güvenmez.
class ProjectTriggerEngine {
  ProjectTriggerEngine._();

  static const mandatoryCodes = {
    DiscoveryFlowConstants.reasonMultiTrade,
    DiscoveryFlowConstants.reasonKompleTadilat,
    DiscoveryFlowConstants.reasonBathroomRenovation,
    DiscoveryFlowConstants.reasonKitchenRenovation,
    DiscoveryFlowConstants.reasonDemolition,
    'sequential_work',
    'waterproofing_required',
    'gas_heating',
    'full_rewiring',
    'structural_work',
    'staged_payment',
    'team_scale_job',
    'multiple_dependent_tasks',
  };

  static bool requiresProject({
    required JobFlowDecision decision,
    MasterCategory? master,
    List<String>? requiredTrades,
    Map<String, dynamic>? answers,
  }) {
    if (master?.alwaysProject == true) return true;
    final reasons = decision.reasonCodes.toSet();
    if (reasons.intersection(mandatoryCodes).isNotEmpty) return true;
    if (decision.requiresMultipleTrades) return true;
    if (decision.requiresSequentialWork && decision.requiresDiscovery) {
      return true;
    }
    final trades = requiredTrades ?? const [];
    if (trades.length >= 2) return true;

    // Komple mutfak / banyo alt kategori
    final flat =
        answers?.entries
            .where((e) => e.value == true)
            .map((e) => CategoryMarketplaceRules.normalizeTr(e.key))
            .join(' ') ??
        '';
    if (flat.contains('komple_mutfak') || flat.contains('komple_banyo')) {
      return true;
    }
    return false;
  }
}
