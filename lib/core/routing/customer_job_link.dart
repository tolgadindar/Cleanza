import 'package:flutter/foundation.dart';

import 'app_routes_browser.dart';

/// The job of the "new offer" SMS link (`#/customer-home?is=<jobId>`, written
/// by functions/src/notifications/offer_received_copy.ts). It waits here until
/// the customer who owns the job is signed in and the home screen opens it.
class CustomerJobLink {
  CustomerJobLink._();

  static const _param = 'is';
  static final _validId = RegExp(r'^[A-Za-z0-9_-]{1,64}$');

  static String? _testJobId;

  /// Tests run off the web, where there is no start address to read.
  @visibleForTesting
  static set testJobId(String? jobId) => _testJobId = jobId;

  static String? get pending =>
      _clean(_testJobId ?? peekStartupQueryParam(_param));

  /// Gives the job once and forgets it.
  static String? take() {
    final jobId = pending;
    _testJobId = null;
    takeStartupQueryParam(_param);
    return jobId;
  }

  static String? _clean(String? raw) {
    final jobId = raw?.trim() ?? '';
    return _validId.hasMatch(jobId) ? jobId : null;
  }
}
