import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/job_card.dart';
import '../../models/team_project_offer_model.dart';
import '../../models/team_project_package_model.dart';
import '../../models/user_model.dart';
import '../super_test/super_test_constants.dart';
import '../super_test/super_test_persona_service.dart';
import 'customer_team_offer_query.dart';
import 'team_constants.dart';

final customerTeamOfferServiceProvider = Provider<CustomerTeamOfferService>(
  (ref) => CustomerTeamOfferService(),
);

/// Canonical customer team-offer discovery for team-mode projects.
///
/// Never mixes normal provider `offers` collection results.
class CustomerTeamOfferService {
  CustomerTeamOfferService({FirebaseFirestore? firestore})
    : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  String? resolvePackageId(JobCard project, {String? explicitPackageId}) {
    return CustomerTeamOfferQuery.resolvePackageId(
      project: project,
      explicitPackageId: explicitPackageId,
    );
  }

  /// Builds the Firestore query customers may run under security rules.
  ///
  /// Rules allow list reads only when the query constrains
  /// `customerId == auth.uid`. Queries filtered only by `packageId` or
  /// `projectId` return permission-denied (403) because they could include
  /// other customers' offers.
  ///
  /// Prefer `customerId` + `packageId` when packageId is known (verified live).
  @visibleForTesting
  static Query<Map<String, dynamic>> customerReadableOffersQuery({
    required FirebaseFirestore db,
    required String customerId,
    String? packageId,
  }) {
    final cid = customerId.trim();
    final pkg = packageId?.trim() ?? '';
    Query<Map<String, dynamic>> q = db
        .collection('teamProjectOffers')
        .where('customerId', isEqualTo: cid);
    if (pkg.isNotEmpty) {
      q = q.where('packageId', isEqualTo: pkg);
    }
    return q;
  }

  /// Stream raw + filtered actionable offers for diagnostics and UI.
  Stream<CustomerTeamOfferQueryResult> watchOffersResult({
    required String projectId,
    required String packageId,
    required String customerId,
    String? preferOfferId,
  }) {
    final pid = projectId.trim();
    final pkg = packageId.trim();
    final cid = customerId.trim();

    if (cid.isEmpty) {
      return Stream.value(
        CustomerTeamOfferQueryResult.empty(
          reason:
              'customerId boş — Firestore kuralları müşteri listesini '
              'yalnızca customerId == auth.uid sorgusu ile açar.',
          projectId: pid,
          packageId: pkg,
          customerId: cid,
        ),
      );
    }

    if (pkg.isEmpty && pid.isEmpty) {
      return Stream.value(
        CustomerTeamOfferQueryResult.empty(
          reason: 'projectId ve packageId boş — ekip teklifi sorgulanamaz.',
          projectId: pid,
          packageId: pkg,
          customerId: cid,
        ),
      );
    }

    final Stream<QuerySnapshot<Map<String, dynamic>>> snaps =
        customerReadableOffersQuery(
          db: _db,
          customerId: cid,
          packageId: pkg,
        ).snapshots();

    return snaps.transform(
      StreamTransformer<
        QuerySnapshot<Map<String, dynamic>>,
        CustomerTeamOfferQueryResult
      >.fromHandlers(
        handleData: (snap, sink) {
          final raw = snap.docs
              .map((d) => TeamProjectOfferModel.fromMap(d.data(), id: d.id))
              .toList();
          var filtered = CustomerTeamOfferQuery.filterForCustomer(
            offers: raw,
            projectId: pid,
            packageId: pkg.isNotEmpty
                ? pkg
                : (raw.isNotEmpty ? raw.first.packageId : ''),
            customerId: cid,
            actionableOnly: true,
          );

          if (preferOfferId != null && preferOfferId.trim().isNotEmpty) {
            final pref = preferOfferId.trim();
            final hit = filtered.where((o) => o.offerId == pref).toList();
            if (hit.isNotEmpty) {
              filtered = hit;
            } else if (raw.any((o) => o.offerId == pref)) {
              filtered = raw.where((o) => o.offerId == pref).toList();
            }
          }

          final reason = filtered.isEmpty
              ? CustomerTeamOfferQuery.visibilityFailureReason(
                  rawOffers: raw,
                  projectId: pid,
                  packageId: pkg,
                  customerId: cid,
                )
              : 'visible';

          if (kDebugMode) {
            debugPrint(
              'CUSTOMER_TEAM_OFFER_QUERY '
              'projectId=$pid packageId=$pkg customerId=$cid '
              'serverFilter=customerId+packageId '
              'raw=${raw.length} filtered=${filtered.length} reason=$reason',
            );
          }

          sink.add(
            CustomerTeamOfferQueryResult(
              rawOffers: raw,
              offers: filtered,
              projectId: pid,
              packageId: pkg,
              customerId: cid,
              collectionPath: 'teamProjectOffers',
              filters: {
                'customerId': cid,
                if (pkg.isNotEmpty) 'packageId': pkg,
                if (pkg.isEmpty && pid.isNotEmpty) 'projectId(client)': pid,
                'status in': CustomerTeamOfferQuery.actionableStatuses.join(
                  ',',
                ),
              },
              visibilityReason: reason,
            ),
          );
        },
        handleError: (e, st, sink) {
          debugPrint('CUSTOMER_TEAM_OFFER_QUERY_ERROR $e\n$st');
          sink.add(
            CustomerTeamOfferQueryResult.empty(
              reason: CustomerTeamOfferQuery.visibilityFailureReason(
                rawOffers: const [],
                projectId: pid,
                packageId: pkg,
                customerId: cid,
                streamError: e,
              ),
              projectId: pid,
              packageId: pkg,
              customerId: cid,
              error: e,
            ),
          );
        },
      ),
    );
  }

  Stream<List<TeamProjectOfferModel>> watchActionableOffers({
    required String projectId,
    required String packageId,
    required String customerId,
    String? preferOfferId,
  }) {
    return watchOffersResult(
      projectId: projectId,
      packageId: packageId,
      customerId: customerId,
      preferOfferId: preferOfferId,
    ).map((r) => r.offers);
  }

  Future<TeamProjectOfferModel?> getOffer(String offerId) async {
    final id = offerId.trim();
    if (id.isEmpty) return null;
    final doc = await _db.collection('teamProjectOffers').doc(id).get();
    if (!doc.exists) return null;
    return TeamProjectOfferModel.fromMap(doc.data()!, id: doc.id);
  }

  bool isVisibleDespiteSameUid({
    required TeamProjectOfferModel offer,
    required String viewerUid,
    required UserModel? user,
    required JobCard project,
    required TeamProjectPackageModel? package,
  }) {
    return CustomerTeamOfferQuery.isVisibleToCustomer(
      offer: offer,
      viewerUid: viewerUid,
      user: user,
      project: project,
      package: package,
      activeSuperTestRunId: SuperTestSession.activeSuperTestRunId,
    );
  }

  static const actorCustomer = SuperTestConstants.actorCustomer;
  static const actorTeamOwner = TeamConstants.actorTeamOwner;
}

class CustomerTeamOfferQueryResult {
  const CustomerTeamOfferQueryResult({
    required this.rawOffers,
    required this.offers,
    required this.projectId,
    required this.packageId,
    required this.customerId,
    required this.collectionPath,
    required this.filters,
    required this.visibilityReason,
    this.error,
  });

  factory CustomerTeamOfferQueryResult.empty({
    required String reason,
    String projectId = '',
    String packageId = '',
    String customerId = '',
    Object? error,
  }) {
    return CustomerTeamOfferQueryResult(
      rawOffers: const [],
      offers: const [],
      projectId: projectId,
      packageId: packageId,
      customerId: customerId,
      collectionPath: 'teamProjectOffers',
      filters: const {},
      visibilityReason: reason,
      error: error,
    );
  }

  final List<TeamProjectOfferModel> rawOffers;
  final List<TeamProjectOfferModel> offers;
  final String projectId;
  final String packageId;
  final String customerId;
  final String collectionPath;
  final Map<String, String> filters;
  final String visibilityReason;
  final Object? error;
}
