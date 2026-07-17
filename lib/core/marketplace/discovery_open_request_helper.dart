import '../../models/job_card.dart';
import 'discovery_flow_constants.dart';
import 'job_status_mapper.dart';

/// Merkezi açık keşif talebi görünürlük / durum normalizasyonu.
class DiscoveryOpenRequestHelper {
  DiscoveryOpenRequestHelper._();

  static const canonicalStatus =
      DiscoveryFlowConstants.statusDiscoveryRequestOpen;
  static const canonicalDiscoveryStatus =
      DiscoveryFlowConstants.discoveryStatusWaitingOperatorRequests;

  /// Parent `status` değerleri (kanonik + eski test kayıtları).
  static const openParentStatuses = {
    DiscoveryFlowConstants.statusDiscoveryRequestOpen,
    'waiting_operator_requests',
    'operator_requests_received',
    DiscoveryFlowConstants.statusDiscoveryAssignmentPending,
    DiscoveryFlowConstants.statusDiscoveryRequired,
    'discovery_offer_pending',
  };

  /// `discoveryStatus` değerleri (kanonik + eski test kayıtları).
  static const openDiscoveryStatuses = {
    DiscoveryFlowConstants.discoveryStatusWaitingOperatorRequests,
    DiscoveryFlowConstants.discoveryStatusOperatorRequestsReceived,
    'request_open',
    DiscoveryFlowConstants.discoveryStatusPending,
  };

  static const _closedStatuses = {
    'completed',
    'project_completed',
    'cancelled',
    'customer_cancelled',
    'canceled',
  };

  static String normalizeParentStatus(String? raw) {
    final s = JobStatusMapper.normalize(raw);
    switch (s) {
      case 'waiting_operator_requests':
      case 'request_open':
      case DiscoveryFlowConstants.statusDiscoveryRequired:
      case 'discovery_offer_pending':
        return canonicalStatus;
      default:
        return s;
    }
  }

  /// Açık keşif talebi mi? (yalnızca durum; görünürlük bayrakları ayrı).
  static bool isOpenStatus({
    required String? parentStatus,
    required String? discoveryStatus,
  }) {
    final status = JobStatusMapper.normalize(parentStatus);
    if (openParentStatuses.contains(status)) return true;
    final raw = (parentStatus ?? '').trim().toLowerCase();
    if (openParentStatuses.contains(raw)) return true;

    final ds = (discoveryStatus ?? '').trim().toLowerCase();
    return openDiscoveryStatuses.contains(ds);
  }

  static bool isClosedStatus(String? parentStatus) {
    final raw = (parentStatus ?? '').trim().toLowerCase();
    if (_closedStatuses.contains(raw)) return true;
    return JobStatusMapper.isTerminal(parentStatus);
  }

  /// Kanonik açık keşif talebi sınıflandırıcı.
  ///
  /// `requiresDiscovery` / kategori adı / fulfillmentModel eksik olsa bile
  /// görünürlük + açık durum yeterli sayılır.
  static bool isOpenDiscoveryRequest(JobCard job) {
    if (job.visibleToDiscoveryProviders != true) return false;
    if (isClosedStatus(job.firestoreStatus)) return false;
    return isOpenStatus(
      parentStatus: job.firestoreStatus,
      discoveryStatus: job.discoveryStatus,
    );
  }

  /// Operatör açık keşif talebi mi?
  static bool isOpenForOperatorRequests(JobCard job) {
    return isOpenDiscoveryRequest(job);
  }

  /// Alias — dış çağrılar için tek kanonik isim.
  static bool isOpenDiscoveryRequestJob(JobCard job) =>
      isOpenDiscoveryRequest(job);

  static Map<String, dynamic> canonicalOpenFields() => {
    'status': canonicalStatus,
    'discoveryStatus': canonicalDiscoveryStatus,
    'visibleToDiscoveryOperators': true,
    'visibleToDiscoveryProviders': true,
    'visibleToNormalProviders': false,
    'requiresDiscovery': true,
    'discoveryRequired': true,
    'fulfillmentModel': 'discovery_project',
    'isProjectParent': true,
  };
}
