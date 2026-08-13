import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/marketplace/customer_job_lifecycle.dart';
import 'package:cleanza/core/marketplace/job_status_mapper.dart';

void main() {
  group('CustomerJobLifecycle', () {
    test('open and waiting offers are active', () {
      expect(CustomerJobLifecycle.isActive('open'), isTrue);
      expect(CustomerJobLifecycle.isActive('waiting_offers'), isTrue);
      expect(CustomerJobLifecycle.isActive('offer_received'), isTrue);
    });

    test('cancelled variants are terminal', () {
      for (final status in [
        'cancelled',
        'canceled',
        'customer_cancelled',
        'completed',
        'closed',
        'rejected',
      ]) {
        expect(CustomerJobLifecycle.isTerminal(status), isTrue);
        expect(CustomerJobLifecycle.isActive(status), isFalse);
      }
    });

    test('canceled normalizes to cancelled', () {
      expect(
        CustomerJobLifecycle.normalize('canceled'),
        JobStatusValue.cancelled,
      );
    });
  });
}
