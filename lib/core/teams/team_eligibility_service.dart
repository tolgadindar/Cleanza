import '../services/service_catalog_id_resolver.dart';
import '../../models/team_member_model.dart';
import '../../models/team_model.dart';
import '../../models/team_project_package_model.dart';
import 'team_constants.dart';

class TeamEligibilityResult {
  const TeamEligibilityResult({
    required this.eligible,
    this.reasons = const [],
    this.missingTrades = const [],
    this.coveredTrades = const [],
    this.canonicalRequiredServiceIds = const [],
    this.teamPotentialServiceIds = const [],
    this.legacyAliases = const [],
    this.normalizedAliases = const [],
    this.diagnostics = const {},
  });

  final bool eligible;
  final List<String> reasons;
  /// Missing canonical service IDs (not raw aliases).
  final List<String> missingTrades;
  final List<String> coveredTrades;
  final List<String> canonicalRequiredServiceIds;
  final List<String> teamPotentialServiceIds;
  final List<String> legacyAliases;
  final List<String> normalizedAliases;
  final Map<String, dynamic> diagnostics;

  String get primaryReason =>
      reasons.isEmpty ? 'Ekip bu proje için uygun değil.' : reasons.first;
}

/// Merkezi ekip yeterlilik motoru — kanonik serviceId eşleşmesi.
class TeamEligibilityService {
  TeamEligibilityService._();

  static TeamEligibilityResult evaluate({
    required TeamModel team,
    required List<TeamMemberModel> members,
    required TeamProjectPackageModel package,
    bool hasActiveOfferFromTeam = false,
    String? activeSuperTestRunId,
  }) {
    final reasons = <String>[];
    final missing = <String>[];
    final covered = <String>[];

    if (team.status != TeamStatus.approved) {
      reasons.add('Ekip henüz onaylı değil.');
    }
    if (!team.isActive) {
      reasons.add('Ekip aktif değil.');
    }
    if (!team.documentsApproved) {
      reasons.add('Ekip belgeleri onaylı değil.');
    }
    if (team.status == TeamStatus.suspended) {
      reasons.add('Ekip askıya alınmış.');
    }
    if (!package.isOpenForOffers) {
      reasons.add('Proje paketi ekip tekliflerine açık değil.');
    }
    if (hasActiveOfferFromTeam) {
      reasons.add('Bu paket için zaten aktif bir ekip teklifiniz var.');
    }
    if (team.activeProjectCount >= team.capacity) {
      reasons.add('Ekip kapasitesi bu proje için yetersiz.');
    }

    final pkgCity = package.city?.trim().toLowerCase() ?? '';
    final teamCity = team.city?.trim().toLowerCase() ?? '';
    if (pkgCity.isNotEmpty && teamCity.isNotEmpty && pkgCity != teamCity) {
      reasons.add('Ekip hizmet şehri proje ile eşleşmiyor.');
    }
    final pkgDistrict = package.district?.trim().toLowerCase() ?? '';
    if (pkgDistrict.isNotEmpty && team.districts.isNotEmpty) {
      final hit = team.districts.any(
        (d) => d.trim().toLowerCase() == pkgDistrict,
      );
      if (!hit) {
        reasons.add('Ekip hizmet ilçesi proje ile eşleşmiyor.');
      }
    }

    final legacyRaw = _collectLegacyRequirements(package);
    final fromCanonicalFields = <String>[
      ...package.requiredServiceIds,
      ...package.requiredCategoryIds,
    ];
    final requiredCanonical = <String>{
      ...ServiceCatalogIdResolver.normalizeRequirementList(legacyRaw),
      ...ServiceCatalogIdResolver.normalizeRequirementList(fromCanonicalFields),
    }.toList();

    final teamCaps = _teamPotentialServiceIds(
      team: team,
      members: members,
      package: package,
      activeSuperTestRunId: activeSuperTestRunId,
    );

    for (final serviceId in requiredCanonical) {
      if (teamCaps.contains(serviceId)) {
        covered.add(serviceId);
      } else {
        missing.add(serviceId);
        final label = ServiceCatalogIdResolver.displayNameTr(serviceId);
        reasons.add('Bu proje için onaylı $label uzmanı eksik.');
      }
    }

    final eligible = reasons.isEmpty && missing.isEmpty;
    final normalizedPairs = legacyRaw
        .map(
          (a) =>
              '$a→${ServiceCatalogIdResolver.resolveServiceId(a) ?? 'unresolved'}',
        )
        .toList();

    return TeamEligibilityResult(
      eligible: eligible,
      reasons: reasons,
      missingTrades: missing,
      coveredTrades: covered,
      canonicalRequiredServiceIds: requiredCanonical,
      teamPotentialServiceIds: teamCaps.toList(),
      legacyAliases: legacyRaw,
      normalizedAliases: normalizedPairs,
      diagnostics: {
        'packageId': package.packageId,
        'teamId': team.teamId,
        'packageTestRunId': package.testRunId,
        'activeSuperTestRunId': activeSuperTestRunId,
        'testRunIdMatch': _testRunMatches(package, activeSuperTestRunId),
        'isReusableSuperTestTeam': team.isReusableSuperTestTeam,
        'packageIsTestData': package.isTestData,
        'superTestCapabilityExceptionApplied': _useSuperTestCoverage(
          team: team,
          package: package,
          activeSuperTestRunId: activeSuperTestRunId,
        ),
        'canonicalRequiredServiceIds': requiredCanonical,
        'legacyAliases': legacyRaw,
        'normalizedAliases': normalizedPairs,
        'teamPotentialCapabilities': teamCaps.toList(),
        'missingCanonicalCapabilityIds': missing,
        'turkishMissingNames': missing
            .map(ServiceCatalogIdResolver.displayNameTr)
            .toList(),
        'eligible': eligible,
      },
    );
  }

  static List<String> _collectLegacyRequirements(
    TeamProjectPackageModel package,
  ) {
    final out = <String>[];
    out.addAll(package.requiredTrades);
    final req = package.teamEligibilityRequirements;
    if (req != null && req['requiredTrades'] is List) {
      out.addAll(
        (req['requiredTrades'] as List)
            .map((e) => e.toString())
            .where((e) => e.isNotEmpty),
      );
    }
    for (final row in package.workPackageSnapshot) {
      for (final key in [
        'requiredTrade',
        'requiredTradeName',
        'categoryId',
        'serviceId',
        'tradeId',
      ]) {
        final v = row[key]?.toString().trim();
        if (v != null && v.isNotEmpty) out.add(v);
      }
    }
    return out.where((e) => e.trim().isNotEmpty).toSet().toList();
  }

  static bool _testRunMatches(
    TeamProjectPackageModel package,
    String? activeSuperTestRunId,
  ) {
    final run = activeSuperTestRunId?.trim() ?? '';
    final pkgRun = package.testRunId?.trim() ?? '';
    return run.isNotEmpty && pkgRun.isNotEmpty && run == pkgRun;
  }

  static bool _useSuperTestCoverage({
    required TeamModel team,
    required TeamProjectPackageModel package,
    String? activeSuperTestRunId,
  }) {
    return team.isTestData &&
        team.isReusableSuperTestTeam &&
        package.isTestData &&
        _testRunMatches(package, activeSuperTestRunId);
  }

  static Set<String> _teamPotentialServiceIds({
    required TeamModel team,
    required List<TeamMemberModel> members,
    required TeamProjectPackageModel package,
    String? activeSuperTestRunId,
  }) {
    if (_useSuperTestCoverage(
      team: team,
      package: package,
      activeSuperTestRunId: activeSuperTestRunId,
    )) {
      return ServiceCatalogIdResolver.allTeamEligibleServiceIds().toSet();
    }

    final raw = <String>{};
    final activeMembers = members.where(
      (m) => m.isActiveApproved || team.isTestData,
    );
    for (final m in activeMembers) {
      raw.addAll(m.specialtyCategoryIds);
      raw.addAll(m.specialtyServiceIds);
    }
    raw.addAll(team.categoryIds);
    raw.addAll(team.serviceIds);
    raw.addAll(team.categoryNames);
    raw.addAll(team.serviceNames);

    return ServiceCatalogIdResolver.normalizeRequirementList(raw).toSet();
  }

  /// Onaylı aktif üyelerden kategori/servis birleşimi.
  static ({List<String> categoryIds, List<String> serviceIds, List<String> names})
      deriveCapabilities(List<TeamMemberModel> members) {
    final cats = <String>{};
    final services = <String>{};
    final names = <String>{};
    for (final m in members.where((m) => m.isActiveApproved)) {
      cats.addAll(m.specialtyCategoryIds);
      services.addAll(m.specialtyServiceIds);
    }
    final canonical = ServiceCatalogIdResolver.normalizeRequirementList([
      ...cats,
      ...services,
    ]);
    return (
      categoryIds: canonical,
      serviceIds: canonical,
      names: names.toList(),
    );
  }
}
