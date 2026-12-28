import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/screens/crm/crm_dashboard_data.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _job(Map<String, dynamic> extra) => JobCard.fromMap({
      'id': 'job1',
      'title': 'Raf montajı',
      'customerId': 'c1',
      'status': 'open',
      ...extra,
    });

void main() {
  test('a customer job without a test marker is shown to staff', () {
    // createCustomerJobRequest writes no isTestData on a real job.
    final job = _job({'cleanzaManaged': true, 'paymentStatus': 'not_paid'});
    expect(isTestJob(job), isFalse);
    expect(filterJobs([job], const CrmDashboardFilters()), [job]);
  });

  test('marked test jobs and mock payments stay hidden until asked for', () {
    for (final extra in [
      {'isTestData': true},
      {'isMockPayment': true},
      {'isTestData': false, 'paymentStatus': 'mock_paid'},
    ]) {
      final job = _job(extra);
      expect(filterJobs([job], const CrmDashboardFilters()), isEmpty, reason: '$extra');
      expect(filterJobs([job], const CrmDashboardFilters(showTestData: true)), [job]);
    }
  });

  test('only approved Cleanza Ekibi accounts can be picked for a job', () {
    expect(canReceiveTeamJob({'isCleanzaInternalTeam': true, 'providerStatus': 'approved'}), isTrue);
    expect(canReceiveTeamJob({'isCleanzaInternalTeam': true}), isFalse);
    expect(canReceiveTeamJob({'providerStatus': 'approved'}), isFalse);
  });
}
