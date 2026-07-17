import '../../models/job_card.dart';
import '../../models/team_project_offer_model.dart';
import '../../models/team_project_package_model.dart';
import '../../models/user_model.dart';
import '../super_test/super_test_constants.dart';
import 'team_constants.dart';

/// Canonical customer-facing team-offer discovery (never mixes provider offers).
class CustomerTeamOfferQuery {
  CustomerTeamOfferQuery._();

  static const actionableStatuses = <String>{
    TeamOfferStatus.submitted,
    TeamOfferStatus.accepted,
    'selected',
    'roster_confirmation_pending',
    'payment_pending',
    'active',
    'completed',
  };

  /// Only freshly submitted offers may be selected via "Bu Ekibi Seç".
  /// Already-accepted offers advance to payment; re-accept is CF-idempotent.
  static bool canSelectOffer(TeamProjectOfferModel offer) {
    return offer.status.trim() == TeamOfferStatus.submitted;
  }

  static bool isAlreadySelectedOffer(TeamProjectOfferModel offer) {
    final st = offer.status.trim();
    return st == TeamOfferStatus.accepted ||
        st == 'selected' ||
        st == 'payment_pending' ||
        st == 'roster_confirmation_pending';
  }

  static const discoverableStatuses = <String>{
    TeamOfferStatus.submitted,
    TeamOfferStatus.accepted,
    TeamOfferStatus.rejected,
    TeamOfferStatus.withdrawn,
    TeamOfferStatus.expired,
    'selected',
    'roster_confirmation_pending',
    'payment_pending',
    'active',
    'completed',
    'closed_due_to_execution_model_change',
  };

  /// Prefer explicit package id, then activeTeamPackageId, then teamProjectPackageId.
  static String? resolvePackageId({
    required JobCard project,
    String? explicitPackageId,
  }) {
    final explicit = explicitPackageId?.trim();
    if (explicit != null && explicit.isNotEmpty) return explicit;
    final active = project.activeTeamPackageId?.trim();
    if (active != null && active.isNotEmpty) return active;
    final fromJob = project.teamProjectPackageId?.trim();
    if (fromJob != null && fromJob.isNotEmpty) return fromJob;
    return null;
  }

  static bool isTeamExecutionProject(JobCard project) {
    if (project.customerExecutionModel == 'team') return true;
    if (project.executionOwnerType == 'team') return true;
    final pkg = resolvePackageId(project: project);
    return pkg != null && pkg.isNotEmpty;
  }

  static bool shouldShowTeamOfferReview(JobCard project) {
    if (!isTeamExecutionProject(project)) return false;
    // After offer accept, payment (not offer review) is the canonical action.
    if (shouldShowTeamPaymentAction(project)) return false;
    final st = project.firestoreStatus.toLowerCase();
    final action = (project.customerActionType ?? '').trim();
    if (action == 'review_team_offers') return true;
    if (st == 'team_offer_waiting' ||
        st == 'team_offers_received' ||
        st == 'offers_received') {
      return true;
    }
    if ((project.teamDelegationStatus ?? '') == 'offers_received') return true;
    // Waiting / open for offers with a package still uses team UX.
    if (project.teamProjectPackageId?.trim().isNotEmpty == true) return true;
    return false;
  }

  /// True when Aktif İşim / Projem should show team payment (not offer review).
  ///
  /// Canonical payment / post-accept states always win over stale review
  /// pointers (`review_team_offers`, `offers_received`, etc.).
  static bool shouldShowTeamPaymentAction(JobCard project) {
    final st = project.firestoreStatus.toLowerCase();
    final action = (project.customerActionType ?? '').trim();
    final paymentCanonical =
        st == 'team_offer_accepted_payment_pending' ||
        st == 'team_payment_pending' ||
        st == 'team_project_planning' ||
        action == 'team_project_payment' ||
        action == 'team_milestone_approval' ||
        action == 'team_final_approval';
    if (paymentCanonical) return true;

    final reviewing =
        action == 'review_team_offers' ||
        st == 'team_offers_received' ||
        st == 'team_offer_waiting' ||
        st == 'offers_received' ||
        (project.teamDelegationStatus ?? '') == 'offers_received';
    if (reviewing) return false;
    return false;
  }

  static List<TeamProjectOfferModel> filterForCustomer({
    required List<TeamProjectOfferModel> offers,
    required String projectId,
    required String packageId,
    required String customerId,
    bool actionableOnly = true,
  }) {
    final pkg = packageId.trim();
    final cid = customerId.trim();
    final statusSet = actionableOnly
        ? actionableStatuses
        : discoverableStatuses;

    return offers.where((o) {
      // Ignore projectId mismatch when packageId matches (primary key).
      // packageId is the primary relationship — never drop a matching package
      // solely for a stale/mismatched projectId (repair should sync, UI must show).
      if (pkg.isNotEmpty && o.packageId.trim() != pkg) return false;
      // Empty offer.customerId is kept until repair (do not zero the list).
      if (cid.isNotEmpty &&
          o.customerId.trim().isNotEmpty &&
          o.customerId.trim() != cid) {
        return false;
      }
      if (!statusSet.contains(o.status)) return false;
      return true;
    }).toList()..sort((a, b) {
      final aAt = a.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      final bAt = b.createdAt ?? DateTime.fromMillisecondsSinceEpoch(0);
      return bAt.compareTo(aAt);
    });
  }

  /// Super Test same-UID exception — never apply to real production data.
  static bool allowsSameUidTeamOfferVisibility({
    required UserModel? user,
    required JobCard project,
    required TeamProjectPackageModel? package,
    required TeamProjectOfferModel offer,
    required String? activeSuperTestRunId,
  }) {
    if (user == null) return false;
    if (user.isTestAccount != true || user.isSuperTestAccount != true) {
      return false;
    }
    if (project.isTestData != true) return false;
    if (package?.isTestData != true) return false;
    if (offer.isTestData != true) return false;

    final runId = (activeSuperTestRunId ?? '').trim();
    if (runId.isEmpty) return false;
    if ((project.testRunId ?? '').trim() != runId) return false;
    if ((package?.testRunId ?? '').trim() != runId) return false;
    if ((offer.testRunId ?? '').trim() != runId) return false;

    final customerKey =
        (offer.customerActorKey ??
                project.customerActorKey ??
                package?.customerActorKey ??
                '')
            .trim();
    final teamKey = (offer.teamActorKey ?? offer.testActorKey ?? '').trim();

    final customerOk =
        customerKey == SuperTestConstants.actorCustomer ||
        customerKey == TeamConstants.actorCustomer;
    final teamOk =
        teamKey == SuperTestConstants.actorTeamOwner ||
        teamKey == TeamConstants.actorTeamOwner ||
        teamKey == SuperTestConstants.actorTeam ||
        teamKey == TeamConstants.actorTeam;

    return customerOk && teamOk;
  }

  /// Real data: hide self-submitted offer. Super Test may keep it visible.
  static bool isVisibleToCustomer({
    required TeamProjectOfferModel offer,
    required String viewerUid,
    required UserModel? user,
    required JobCard project,
    required TeamProjectPackageModel? package,
    required String? activeSuperTestRunId,
  }) {
    final creator = (offer.createdByUserId ?? '').trim();
    if (creator.isEmpty || creator != viewerUid.trim()) return true;

    return allowsSameUidTeamOfferVisibility(
      user: user,
      project: project,
      package: package,
      offer: offer,
      activeSuperTestRunId: activeSuperTestRunId,
    );
  }

  /// Diagnostic reason when customer list is empty despite a known submit.
  static String visibilityFailureReason({
    required List<TeamProjectOfferModel> rawOffers,
    required String projectId,
    required String packageId,
    required String customerId,
    Object? streamError,
  }) {
    if (streamError != null) {
      final s = streamError.toString().toLowerCase();
      if (s.contains('permission') || s.contains('permission-denied')) {
        return 'Firestore müşteri okumasını engelliyor.';
      }
      return 'Teklif sorgusu hata verdi: $streamError';
    }
    if (packageId.trim().isEmpty) {
      return 'Müşteri ekranı ekip paketi ID’si olmadan sorguluyor.';
    }
    if (rawOffers.isEmpty) {
      return 'teamProjectOffers sorgusu customerId için sıfır kayıt döndü '
          '(yanlış customerId, packageId süzümü veya okuma izni).';
    }
    final statusMismatch = rawOffers
        .where((o) => !actionableStatuses.contains(o.status))
        .length;
    if (statusMismatch == rawOffers.length) {
      return 'submitted durumu sorguya dahil edilmemiş veya '
          'teklif durumu görünür değil.';
    }
    final pkgMismatch = rawOffers
        .where((o) => o.packageId.trim() != packageId.trim())
        .length;
    if (pkgMismatch == rawOffers.length) {
      return 'Teklif yanlış packageId ile kaydedilmiş.';
    }
    final cid = customerId.trim();
    if (cid.isNotEmpty) {
      final custMismatch = rawOffers
          .where(
            (o) => o.customerId.trim().isNotEmpty && o.customerId.trim() != cid,
          )
          .length;
      if (custMismatch == rawOffers.length) {
        return 'Teklif customerId müşteri ile eşleşmiyor.';
      }
    }
    return 'Aynı UID filtresi veya alan eşleşmesi Süper Test teklifini gizliyor.';
  }
}
