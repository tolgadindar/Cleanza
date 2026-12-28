import 'package:cleanza/core/marketplace/customer_job_matcher.dart';
import 'package:cleanza/core/marketplace/customer_open_jobs.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:flutter_test/flutter_test.dart';

final _now = DateTime(2026, 12, 28, 12);

JobCard _job(
  String id,
  String status, {
  int ageDays = 0,
  int offers = 0,
  bool managed = false,
  String? jobKind,
  String? parent,
  Map<String, dynamic>? report,
  PaymentStatus payment = PaymentStatus.pending,
}) => JobCard(
  id: id,
  customerId: 'c1',
  title: 'İş $id',
  description: '',
  category: 'Montaj',
  location: 'Konak, İzmir',
  createdAt: _now.subtract(Duration(days: ageDays)),
  firestoreStatus: status,
  paymentStatus: payment,
  offerCount: offers,
  cleanzaManaged: managed,
  jobKind: jobKind,
  parentDiscoveryJobId: parent,
  discoveryReport: report,
);

List<CustomerOpenJob> _open(List<JobCard> jobs, {String? pointer}) =>
    CustomerOpenJobs.from(jobs, activeJobId: pointer, now: _now);

void main() {
  test('a paid or priced job older than 7 days stays open', () {
    for (final job in [
      _job('a', 'payment_pending', ageDays: 9),
      _job('b', 'work_started', ageDays: 20, payment: PaymentStatus.odemeAlindi),
      _job('c', 'offer_received', ageDays: 9, offers: 1),
      _job('d', 'waiting_offers', ageDays: 9, managed: true),
    ]) {
      expect(_open([job]), hasLength(1), reason: job.id);
      expect(CustomerJobMatcher.isHistoryJob(job, now: _now), isFalse);
    }
  });

  test('an unanswered old listing is history unless the server still holds it', () {
    final old = _job('a', 'waiting_offers', ageDays: 9);
    expect(_open([old]), isEmpty);
    expect(_open([old], pointer: 'a'), hasLength(1));
  });

  test('finished and cancelled jobs are never open, even with the pointer', () {
    for (final status in ['completed', 'cancelled', 'expired']) {
      expect(_open([_job('a', status)], pointer: 'a'), isEmpty);
    }
  });

  test('jobs waiting for the customer come first and are counted', () {
    final open = _open([
      _job('new', 'waiting_offers'),
      _job('pay', 'payment_pending', ageDays: 2),
      _job('offer', 'offer_received', ageDays: 1, offers: 3),
    ]);
    expect(open.map((o) => o.job.id), ['offer', 'pay', 'new']);
    expect(open.where((o) => o.needsAction), hasLength(2));
    expect(open[0].statusLine, '3 teklif geldi');
    expect(open[0].buttonLabel, 'Teklifleri Gör');
    expect(open[1].statusLine, 'Ödeme bekleniyor');
    expect(open[1].buttonLabel, 'Ödeme Yap');
    expect(open[2].buttonLabel, 'İşimi Aç');
  });

  test('a job already paid does not ask for payment again', () {
    final open = _open([
      _job('a', 'payment_pending', payment: PaymentStatus.odemeAlindi),
    ]);
    expect(open.single.needsAction, isFalse);
  });

  test('a managed job does not claim that ustas are bidding', () {
    final open = _open([_job('a', 'waiting_offers', managed: true)]);
    expect(open.single.statusLine, 'Cleanza ekibi sizin için usta ayarlıyor');
    expect(open.single.needsAction, isFalse);
  });

  test('a project counts once and carries the step of its work package', () {
    final open = _open([
      _job('p', 'implementation_workplan_active', ageDays: 30, report: {'x': 1}),
      _job('k1', 'offer_received', offers: 2, parent: 'p'),
      _job('k2', 'waiting_dependency', parent: 'p'),
    ]);
    expect(open.single.job.id, 'p');
    expect(open.single.statusLine, '2 teklif geldi');
    expect(CustomerOpenJobs.isProject(open.single.job), isTrue);
  });

  test('product orders are listed with the other open jobs', () {
    final open = _open([
      _job('a', 'payment_pending', jobKind: 'product_install'),
    ]);
    expect(open.single.buttonLabel, 'Ödeme Yap');
  });
}
