import 'dart:convert';

import 'package:crypto/crypto.dart';

import 'legal_action_context.dart';

/// Canonical scope + identity helpers for legal-gated protected actions.
///
/// All create / accept / lookup / mock-payment paths must use these builders so
/// discovery payment cannot diverge on jobId vs discoveryId vs paymentId.
class LegalTransactionScope {
  LegalTransactionScope._();

  /// Normalized non-empty scope map for acceptance matching.
  static Map<String, String?> build({
    String? jobId,
    String? projectId,
    String? paymentId,
    String? discoveryId,
    String? discoveryRequestId,
    String? operatorRequestId,
    String? offerId,
    String? workPackageId,
    String? teamId,
    String? assignmentId,
    String? changeOrderId,
    LegalActionContext? actionContext,
    Map<String, String?> extra = const {},
  }) {
    final resolvedJob =
        _nz(jobId) ??
        _nz(actionContext?.parentJobId) ??
        _nz(actionContext?.childJobId) ??
        _nz(actionContext?.projectId) ??
        _nz(projectId);
    final resolvedProject =
        _nz(projectId) ?? _nz(actionContext?.projectId) ?? resolvedJob;
    final resolvedPayment =
        _nz(paymentId) ?? _nz(actionContext?.paymentId) ?? resolvedJob;
    final resolvedDiscovery =
        _nz(discoveryRequestId) ??
        _nz(discoveryId) ??
        _nz(actionContext?.discoveryId) ??
        resolvedJob;

    final map = <String, String?>{
      if (resolvedJob != null) 'jobId': resolvedJob,
      if (resolvedProject != null) 'projectId': resolvedProject,
      if (resolvedPayment != null) 'paymentId': resolvedPayment,
      if (resolvedDiscovery != null) 'discoveryRequestId': resolvedDiscovery,
      if (_nz(operatorRequestId) != null ||
          _nz(actionContext?.operatorRequestId) != null)
        'operatorRequestId':
            _nz(operatorRequestId) ?? _nz(actionContext?.operatorRequestId),
      if (_nz(offerId) != null || _nz(actionContext?.offerId) != null)
        'offerId': _nz(offerId) ?? _nz(actionContext?.offerId),
      if (_nz(workPackageId) != null ||
          _nz(actionContext?.workPackageId) != null)
        'workPackageId':
            _nz(workPackageId) ?? _nz(actionContext?.workPackageId),
      if (_nz(teamId) != null || _nz(actionContext?.teamId) != null)
        'teamId': _nz(teamId) ?? _nz(actionContext?.teamId),
      if (_nz(assignmentId) != null) 'assignmentId': _nz(assignmentId),
      if (_nz(changeOrderId) != null) 'changeOrderId': _nz(changeOrderId),
      ...extra,
    };
    map.removeWhere((k, v) => v == null || v.trim().isEmpty);
    return map;
  }

  /// Stable material identity for one transaction document instance.
  /// Excludes volatile fields such as wall-clock contractDate.
  static String materialIdentity({
    required String documentType,
    required String templateVersion,
    required String customerId,
    required String? testRunId,
    required Map<String, String?> scope,
    required Map<String, String> materialPlaceholders,
  }) {
    final parts = <String>[
      documentType.trim(),
      templateVersion.trim(),
      customerId.trim(),
      (testRunId ?? '').trim(),
      _nz(scope['projectId']) ?? _nz(scope['jobId']) ?? '',
      _nz(scope['paymentId']) ?? '',
      _nz(scope['discoveryRequestId']) ?? '',
      _nz(scope['offerId']) ?? '',
      _nz(scope['teamId']) ?? '',
      materialPlaceholders['offer.customerTotal']?.trim() ?? '',
      materialPlaceholders['provider.fullName']?.trim() ?? '',
      materialPlaceholders['discovery.package']?.trim() ??
          materialPlaceholders['workPackage.title']?.trim() ??
          '',
    ];
    return sha256.convert(utf8.encode(parts.join('|'))).toString();
  }

  static String deterministicInstanceId(String materialIdentityHex) {
    final hex = materialIdentityHex.trim().toLowerCase();
    final short = hex.length >= 24 ? hex.substring(0, 24) : hex;
    return 'ldi_$short';
  }

  static String? _nz(String? value) {
    final v = value?.trim();
    if (v == null || v.isEmpty) return null;
    return v;
  }
}
