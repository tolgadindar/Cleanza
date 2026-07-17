import 'provider_auth_models.dart';
import '../services/pest_control_catalog.dart';
import '../services/periodic_maintenance_catalog.dart';

/// Merkezi usta yetkilendirme motoru — ekranlar bağımsız karar vermez.
class ProviderAuthorizationService {
  ProviderAuthorizationService._();

  static const _riskRank = {
    'low': 1,
    'standard': 2,
    'medium': 2,
    'high': 3,
    'critical': 4,
  };

  static const _levelRank = {
    CapabilityLevel.basic: 1,
    CapabilityLevel.standard: 2,
    CapabilityLevel.advanced: 3,
    CapabilityLevel.specialist: 4,
  };

  static ProviderAuthorizationDecision evaluate({
    required ProviderAuthorizationRequest request,
    required ProviderAuthContext context,
  }) {
    final reasons = <String>[];
    var roleOk = true;
    var capabilityOk = true;
    var locationOk = true;
    var availabilityOk = true;
    var documentOk = true;
    var trainingOk = true;
    var riskOk = true;
    var conflictOk = true;
    var activeJobOk = true;

    if (context.accountSuspended) {
      reasons.add(ProviderAuthReason.accountSuspended);
      roleOk = false;
    }
    if (!context.accountActive || !context.accountApproved) {
      reasons.add(ProviderAuthReason.roleNotApproved);
      roleOk = false;
    }

    // Team-only packages hidden from normal providers.
    if (request.requestedRole == ProviderRoleType.approvedProvider &&
        !request.visibleToNormalProviders &&
        request.visibleToTeams) {
      reasons.add(ProviderAuthReason.teamOnlyPackage);
      roleOk = false;
    }

    if (!request.customerApprovedForPublishing &&
        request.requestedRole == ProviderRoleType.approvedProvider &&
        !request.isDiscovery) {
      reasons.add(ProviderAuthReason.notPublished);
      roleOk = false;
    }

    if (!request.dependenciesSatisfied) {
      reasons.add(ProviderAuthReason.workPackageDependencyBlocked);
      conflictOk = false;
    }

    // Discovery role
    if (request.isDiscovery ||
        request.requestedRole == ProviderRoleType.discoveryOperator) {
      if (!context.isDiscoveryOperator) {
        reasons.add(ProviderAuthReason.discoveryPermissionMissing);
        roleOk = false;
      }
    }

    // Emergency role
    if (request.isEmergency ||
        request.requestedRole == ProviderRoleType.emergencyProvider) {
      if (!context.hasEmergencyPermission) {
        reasons.add(ProviderAuthReason.emergencyPermissionMissing);
        roleOk = false;
      } else if (request.serviceId != null &&
          request.serviceId!.trim().isNotEmpty &&
          context.emergencyServiceIds.isNotEmpty) {
        if (!_listContainsNormalized(
          context.emergencyServiceIds,
          request.serviceId!,
        )) {
          reasons.add(ProviderAuthReason.emergencyPermissionMissing);
          roleOk = false;
        }
      }
    }

    // Discovery conflict of interest
    if (request.discoveryOperatorId != null &&
        request.discoveryOperatorId == context.userId) {
      reasons.add(ProviderAuthReason.discoveryConflictOfInterest);
      conflictOk = false;
    }
    if (context.discoveryConflictUserIds.contains(context.userId) ||
        (request.discoveryOperatorId != null &&
            context.isFinancialTeamBeneficiaryOfDiscovery &&
            request.discoveryOperatorId == context.userId)) {
      if (!reasons.contains(ProviderAuthReason.discoveryConflictOfInterest)) {
        reasons.add(ProviderAuthReason.discoveryConflictOfInterest);
      }
      conflictOk = false;
    }

    // Active job lock
    if (context.lockedByActiveJob &&
        context.activeJobId != null &&
        context.activeJobId != request.workPackageId &&
        context.activeJobId != request.projectId) {
      reasons.add(ProviderAuthReason.activeAssignmentConflict);
      activeJobOk = false;
    }

    // Capability / service
    final cap = _resolveCapability(context, request);
    if (request.isDiscovery) {
      // discovery uses operator profile, not work capability
    } else if (cap == null || !cap.isApproved) {
      // Fallback: legacy user.serviceIds / categoryIds
      final legacyOk = _legacyServiceMatch(context, request);
      if (!legacyOk) {
        reasons.add(ProviderAuthReason.capabilityNotApproved);
        capabilityOk = false;
      }
    } else {
      if (_levelRank[cap.level]! <
          _levelRank[request.requiredCapabilityLevel]!) {
        reasons.add(ProviderAuthReason.riskLevelTooHigh);
        riskOk = false;
      }
      final reqRisk = _riskRank[request.riskLevel.toLowerCase()] ?? 2;
      final maxRisk = _riskRank[cap.maxRiskLevel.toLowerCase()] ?? 3;
      if (reqRisk > maxRisk) {
        reasons.add(ProviderAuthReason.riskLevelTooHigh);
        riskOk = false;
      }
      if (request.isEmergency && !cap.emergencyEligible) {
        // emergencyEligible on capability optional; permission flag already checked
      }
      for (final doc in request.requiredDocuments) {
        if (!cap.approvedDocumentIds.contains(doc) &&
            !context.documentsApproved) {
          reasons.add(ProviderAuthReason.documentExpired);
          documentOk = false;
          break;
        }
        final expiry = context.documentExpiryById[doc];
        if (expiry != null && !expiry.isAfter(DateTime.now())) {
          reasons.add(ProviderAuthReason.documentExpired);
          documentOk = false;
          break;
        }
      }
      for (final t in request.requiredTraining) {
        if (!cap.completedTrainingIds.contains(t)) {
          reasons.add(ProviderAuthReason.trainingIncomplete);
          trainingOk = false;
          break;
        }
      }
    }

    // Regulated pest-control — normal providers cannot bypass.
    if (PestControlCatalog.isPestControlService(
      request.serviceId,
      categoryId: request.categoryId,
    )) {
      final verification = context.pestControlVerification;
      if (verification == null) {
        reasons.add(ProviderAuthReason.pestLicenseRequired);
        documentOk = false;
        capabilityOk = false;
      } else {
        final decision = PestControlEligibility.evaluate(
          verification: verification,
          subserviceId: request.subcategoryId ?? request.serviceId,
        );
        if (!decision.isEligible) {
          if (decision.reasons.contains('permit_missing_or_expired')) {
            reasons.add(ProviderAuthReason.pestPermitExpired);
            documentOk = false;
          }
          if (decision.reasons.contains('service_scope_denied')) {
            reasons.add(ProviderAuthReason.pestScopeDenied);
            capabilityOk = false;
          }
          if (decision.reasons.contains('pest_license_required') ||
              decision.reasons.contains('required_documents_missing') ||
              decision.reasons.contains('responsible_parties_incomplete') ||
              decision.reasons.contains('product_authorization_missing')) {
            reasons.add(ProviderAuthReason.pestLicenseRequired);
            documentOk = false;
            capabilityOk = false;
          }
        }
      }
    }

    // Official periodic inspection packages require specialist capability.
    if (request.categoryId == PeriodicMaintenanceCatalog.categoryId ||
        request.serviceId == PeriodicMaintenanceCatalog.categoryId) {
      final needsSpecialist =
          request.subcategoryId ==
              PeriodicMaintenanceKind.authorizedPeriodicInspection.storageKey ||
          (request.requiredDocuments.contains(
            PeriodicMaintenanceCatalog.specialistCapabilityId,
          ));
      if (needsSpecialist &&
          !context.specialistCapabilityIds.contains(
            PeriodicMaintenanceCatalog.specialistCapabilityId,
          ) &&
          !context.capabilities.any(
            (c) =>
                c.capabilityId ==
                    PeriodicMaintenanceCatalog.specialistCapabilityId &&
                c.isApproved,
          )) {
        reasons.add(ProviderAuthReason.specialistAuthorizationRequired);
        capabilityOk = false;
      }
    }

    if (!context.documentsApproved &&
        request.requestedRole != ProviderRoleType.discoveryOperator) {
      if (!reasons.contains(ProviderAuthReason.documentExpired)) {
        // Prefer generic role when docs missing at account level
        if (!documentOk) {
          // already flagged
        } else if (!context.documentsApproved) {
          reasons.add(ProviderAuthReason.roleNotApproved);
          documentOk = false;
        }
      }
    }

    // Location — production restrictions preserved; Super Test test-jobs only.
    final skipLocationForSuperTest =
        context.allowGlobalTestCoverage && request.isTestData;
    if (!skipLocationForSuperTest) {
      if (request.city != null &&
          request.city!.trim().isNotEmpty &&
          context.city != null &&
          context.city!.trim().isNotEmpty) {
        if (normalize(context.city!) != normalize(request.city!)) {
          reasons.add(ProviderAuthReason.outsideServiceArea);
          locationOk = false;
        }
      }
      if (request.district != null &&
          request.district!.trim().isNotEmpty &&
          context.districts.isNotEmpty) {
        if (!context.districts.any(
          (d) => normalize(d) == normalize(request.district!),
        )) {
          reasons.add(ProviderAuthReason.outsideServiceArea);
          locationOk = false;
        }
      }
    }

    // Availability / reservations
    if (request.scheduledStart != null && request.scheduledEnd != null) {
      final conflict = AssignmentConflictService.findConflict(
        context: context,
        start: request.scheduledStart!,
        end: request.scheduledEnd!,
        city: request.city,
        district: request.district,
        ignoreWorkPackageId: request.workPackageId,
      );
      if (conflict != null) {
        reasons.add(conflict);
        availabilityOk = false;
      }
    }

    // Team membership when acting for a team
    if (request.teamId != null && request.teamId!.trim().isNotEmpty) {
      final m = context.teamMemberships.where(
        (t) => t.teamId == request.teamId && t.isActive,
      );
      if (m.isEmpty) {
        reasons.add(ProviderAuthReason.teamMembershipInactive);
        roleOk = false;
      }
    }

    // Badge scope: badge helps ranking but does not grant unrelated service
    if (request.requestedRole == ProviderRoleType.badgedProvider) {
      final hasBadge = context.badges.any((b) {
        if (!b.isActive) return false;
        if (request.serviceId != null &&
            b.serviceId != null &&
            normalize(b.serviceId!) == normalize(request.serviceId!)) {
          return true;
        }
        if (request.categoryId != null &&
            normalize(b.categoryId) == normalize(request.categoryId!)) {
          return true;
        }
        return false;
      });
      if (!hasBadge) {
        reasons.add(ProviderAuthReason.badgeScopeMismatch);
        roleOk = false;
      }
    }

    final uniqueReasons = reasons.toSet().toList();
    final authorized =
        uniqueReasons.isEmpty &&
        roleOk &&
        capabilityOk &&
        locationOk &&
        availabilityOk &&
        documentOk &&
        trainingOk &&
        riskOk &&
        conflictOk &&
        activeJobOk;

    final explanation = authorized
        ? 'Yetkilendirme başarılı.'
        : ProviderAuthReason.turkish(uniqueReasons.first);

    return ProviderAuthorizationDecision(
      isAuthorized: authorized,
      roleAuthorized: roleOk,
      capabilityAuthorized: capabilityOk,
      locationAuthorized: locationOk,
      availabilityAuthorized: availabilityOk,
      documentAuthorized: documentOk,
      trainingAuthorized: trainingOk,
      riskAuthorized: riskOk,
      conflictAuthorized: conflictOk,
      activeJobAuthorized: activeJobOk,
      reasonCodes: uniqueReasons,
      providerExplanation: explanation,
      customerSafeExplanation: authorized
          ? 'Usta bu iş için uygun.'
          : 'Bu usta şu an bu iş için uygun değil.',
      adminExplanation: uniqueReasons.join(','),
      evaluatedAt: DateTime.now(),
    );
  }

  static ProviderCapabilitySnapshot? _resolveCapability(
    ProviderAuthContext context,
    ProviderAuthorizationRequest request,
  ) {
    if (context.capabilities.isEmpty) return null;
    ProviderCapabilitySnapshot? best;
    for (final c in context.capabilities) {
      if (!c.isApproved) continue;
      final serviceMatch =
          request.serviceId == null ||
          request.serviceId!.isEmpty ||
          (c.serviceId != null &&
              normalize(c.serviceId!) == normalize(request.serviceId!));
      final categoryMatch =
          request.categoryId == null ||
          request.categoryId!.isEmpty ||
          normalize(c.categoryId) == normalize(request.categoryId!);
      if (serviceMatch && categoryMatch) {
        if (best == null || _levelRank[c.level]! > _levelRank[best.level]!) {
          best = c;
        }
      }
    }
    return best;
  }

  static bool _legacyServiceMatch(
    ProviderAuthContext context,
    ProviderAuthorizationRequest request,
  ) {
    final sid = request.serviceId?.trim() ?? '';
    final cid = request.categoryId?.trim() ?? '';
    if (sid.isNotEmpty &&
        context.serviceIds.any((s) => normalize(s) == normalize(sid))) {
      return true;
    }
    if (cid.isNotEmpty &&
        context.categoryIds.any((c) => normalize(c) == normalize(cid))) {
      return true;
    }
    // Pest subservice (e.g. cockroach_and_ant) matches pest_control capability.
    if (PestControlCatalog.isPestControlService(sid, categoryId: cid)) {
      final hasPest =
          context.serviceIds.any(
            (s) =>
                normalize(s) == PestControlCatalog.categoryId ||
                PestControlCatalog.isPestControlService(s),
          ) ||
          context.categoryIds.any(
            (c) =>
                normalize(c) == PestControlCatalog.categoryId ||
                normalize(c) == normalize(PestControlCatalog.categoryNameTr) ||
                normalize(c) == PestControlCatalog.legacyServiceId,
          );
      if (hasPest) return true;
    }
    // If no service requested, account-level approval is enough for legacy.
    if (sid.isEmpty && cid.isEmpty) return true;
    // Broad contains match for Turkish display names
    if (sid.isNotEmpty) {
      for (final s in context.serviceIds) {
        if (normalize(s).contains(normalize(sid)) ||
            normalize(sid).contains(normalize(s))) {
          return true;
        }
      }
    }
    if (cid.isNotEmpty) {
      for (final c in context.categoryIds) {
        if (normalize(c).contains(normalize(cid)) ||
            normalize(cid).contains(normalize(c))) {
          return true;
        }
      }
    }
    return false;
  }

  static bool _listContainsNormalized(List<String> list, String value) {
    final n = normalize(value);
    return list.any((e) => normalize(e) == n);
  }

  static String normalize(String v) => v
      .trim()
      .toLowerCase()
      .replaceAll('ı', 'i')
      .replaceAll('ş', 's')
      .replaceAll('ğ', 'g')
      .replaceAll('ü', 'u')
      .replaceAll('ö', 'o')
      .replaceAll('ç', 'c');
}

/// Çapraz ekip / rezervasyon çakışması.
class AssignmentConflictService {
  AssignmentConflictService._();

  /// Returns a [ProviderAuthReason] code or null.
  static String? findConflict({
    required ProviderAuthContext context,
    required DateTime start,
    required DateTime end,
    String? city,
    String? district,
    String? ignoreWorkPackageId,
    int defaultTravelBufferMinutes = 45,
  }) {
    for (final u in context.unavailableRanges) {
      if (_overlaps(start, end, u.start, u.end)) {
        return ProviderAuthReason.providerUnavailable;
      }
    }

    var overlappingHours = 0.0;
    for (final r in context.reservations) {
      if (!r.isBlocking) continue;
      if (ignoreWorkPackageId != null &&
          r.workPackageId == ignoreWorkPackageId) {
        continue;
      }
      final bufBefore = Duration(minutes: r.travelBufferBeforeMinutes);
      final bufAfter = Duration(minutes: r.travelBufferAfterMinutes);
      final blockStart = r.startAt.subtract(bufBefore);
      final blockEnd = r.endAt.add(bufAfter);
      if (_overlaps(start, end, blockStart, blockEnd)) {
        // Travel-distance heuristic: different district → travel buffer conflict
        if (district != null &&
            r.district != null &&
            district.trim().isNotEmpty &&
            r.district!.trim().isNotEmpty &&
            ProviderAuthorizationService.normalize(district) !=
                ProviderAuthorizationService.normalize(r.district!)) {
          return ProviderAuthReason.travelBufferConflict;
        }
        return ProviderAuthReason.activeAssignmentConflict;
      }
      // Capacity: sum hours of same-day reservations
      if (_sameDay(r.startAt, start)) {
        overlappingHours += r.endAt.difference(r.startAt).inMinutes / 60.0;
      }
    }

    final requestedHours = end.difference(start).inMinutes / 60.0;
    if (overlappingHours + requestedHours > context.dailyCapacityHours) {
      return ProviderAuthReason.dailyCapacityFull;
    }

    final activeCount = context.reservations
        .where((r) => r.isBlocking && _overlaps(start, end, r.startAt, r.endAt))
        .length;
    if (activeCount >= context.maxParallelAssignments) {
      return ProviderAuthReason.activeAssignmentConflict;
    }

    return null;
  }

  static bool _overlaps(DateTime a0, DateTime a1, DateTime b0, DateTime b1) {
    return a0.isBefore(b1) && b0.isBefore(a1);
  }

  static bool _sameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;
}

/// Keşif çıkar çatışması.
class DiscoveryConflictService {
  DiscoveryConflictService._();

  /// Operator who discovered the project cannot execute or financially benefit.
  static bool hasConflict({
    required String? discoveryOperatorId,
    required String candidateUserId,
    required bool candidateIsFinancialBeneficiaryOfOperatorTeam,
    required bool candidateIsDiscoveryOperator,
  }) {
    if (discoveryOperatorId == null || discoveryOperatorId.isEmpty) {
      return false;
    }
    if (discoveryOperatorId == candidateUserId) return true;
    if (candidateIsDiscoveryOperator &&
        discoveryOperatorId == candidateUserId) {
      return true;
    }
    if (candidateIsFinancialBeneficiaryOfOperatorTeam &&
        discoveryOperatorId == candidateUserId) {
      return true;
    }
    return false;
  }

  /// Team offer blocked when operator owns/manages the offering team.
  static bool teamOfferBlockedByDiscoveryOperator({
    required String? discoveryOperatorId,
    required String teamOwnerId,
    required List<String> teamManagerIds,
    required bool operatorIsOwnerOrManager,
  }) {
    if (discoveryOperatorId == null || discoveryOperatorId.isEmpty) {
      return false;
    }
    if (!operatorIsOwnerOrManager) return false;
    return discoveryOperatorId == teamOwnerId ||
        teamManagerIds.contains(discoveryOperatorId);
  }
}

/// Rozet yeterlilik — eşikler merkezi ve yapılandırılabilir.
class BadgeQualificationService {
  BadgeQualificationService._();

  static const defaultMinCompletedJobs = 5;
  static const defaultMinRating = 4.6;
  static const defaultMaxComplaintRate = 0.08;
  static const defaultMaxCancellationRate = 0.12;
  static const defaultMinEvidenceCompliance = 0.9;
  static const defaultMinOtpCompliance = 0.95;
  static const defaultMinOnTimeRate = 0.85;

  static bool meetsDefaults({
    required int completedJobs,
    required double averageRating,
    required double complaintRate,
    required double cancellationRate,
    required double evidenceCompliance,
    required double otpCompliance,
    required double onTimeRate,
    required bool hasSeriousOffPlatformViolation,
    required bool hasActiveSuspension,
    int minCompletedJobs = defaultMinCompletedJobs,
    double minRating = defaultMinRating,
    double maxComplaintRate = defaultMaxComplaintRate,
    double maxCancellationRate = defaultMaxCancellationRate,
    double minEvidenceCompliance = defaultMinEvidenceCompliance,
    double minOtpCompliance = defaultMinOtpCompliance,
    double minOnTimeRate = defaultMinOnTimeRate,
  }) {
    if (hasSeriousOffPlatformViolation || hasActiveSuspension) return false;
    if (completedJobs < minCompletedJobs) return false;
    if (averageRating < minRating) return false;
    if (complaintRate > maxComplaintRate) return false;
    if (cancellationRate > maxCancellationRate) return false;
    if (evidenceCompliance < minEvidenceCompliance) return false;
    if (otpCompliance < minOtpCompliance) return false;
    if (onTimeRate < minOnTimeRate) return false;
    return true;
  }
}

/// Ekip yeteneği: potansiyel / müsait / onaylı.
class TeamCapabilityAvailability {
  TeamCapabilityAvailability._();

  static bool hasPotentialCoverage({
    required List<String> requiredTrades,
    required List<TeamMembershipSnapshot> members,
    required Map<String, List<String>> memberTradeMap,
  }) {
    for (final trade in requiredTrades) {
      var covered = false;
      for (final m in members) {
        if (!m.isActive || !m.canReceiveAssignments) continue;
        final trades = memberTradeMap[m.userId] ?? const [];
        if (trades.any(
          (t) =>
              ProviderAuthorizationService.normalize(t) ==
              ProviderAuthorizationService.normalize(trade),
        )) {
          covered = true;
          break;
        }
      }
      if (!covered) return false;
    }
    return true;
  }

  static bool hasAvailableCoverage({
    required List<String> requiredTrades,
    required List<TeamMembershipSnapshot> members,
    required Map<String, List<String>> memberTradeMap,
    required Map<String, ProviderAuthContext> memberContexts,
    required DateTime start,
    required DateTime end,
    String? city,
    String? district,
  }) {
    for (final trade in requiredTrades) {
      var covered = false;
      for (final m in members) {
        if (!m.isActive || !m.canReceiveAssignments) continue;
        final trades = memberTradeMap[m.userId] ?? const [];
        if (!trades.any(
          (t) =>
              ProviderAuthorizationService.normalize(t) ==
              ProviderAuthorizationService.normalize(trade),
        )) {
          continue;
        }
        final ctx = memberContexts[m.userId];
        if (ctx == null) continue;
        final conflict = AssignmentConflictService.findConflict(
          context: ctx,
          start: start,
          end: end,
          city: city,
          district: district,
        );
        if (conflict == null) {
          covered = true;
          break;
        }
      }
      if (!covered) return false;
    }
    return true;
  }
}

/// Aday / onaylı kadro kuralları.
class TeamRosterValidation {
  TeamRosterValidation._();

  static bool candidateRosterValid({
    required List<Map<String, dynamic>> candidateRoster,
    required List<String> mandatoryWorkPackageIds,
    required bool hasLeader,
  }) {
    if (!hasLeader) return false;
    if (candidateRoster.isEmpty) return false;
    final covered = <String>{};
    for (final row in candidateRoster) {
      final status = row['availabilityStatus']?.toString() ?? '';
      final conflict = row['conflictStatus']?.toString() ?? '';
      final consent = row['memberConsentStatus']?.toString() ?? '';
      if (status == 'unavailable' || conflict == 'conflict') return false;
      if (consent == 'rejected') return false;
      final wps = row['workPackageIds'];
      if (wps is List) {
        for (final id in wps) {
          covered.add(id.toString());
        }
      }
    }
    for (final id in mandatoryWorkPackageIds) {
      if (!covered.contains(id)) return false;
    }
    return true;
  }

  static bool paymentAllowed({
    required List<Map<String, dynamic>> confirmedRoster,
    required List<String> criticalUserIds,
    required bool leaderConfirmed,
  }) {
    if (!leaderConfirmed) return false;
    for (final uid in criticalUserIds) {
      final row = confirmedRoster.cast<Map<String, dynamic>?>().firstWhere(
        (r) => r?['userId']?.toString() == uid,
        orElse: () => null,
      );
      if (row == null) return false;
      if (row['confirmationStatus']?.toString() != 'accepted') return false;
    }
    return true;
  }
}
