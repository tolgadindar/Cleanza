import 'package:cleanza/core/payment/mock_payment_policy.dart';
import 'package:cleanza/core/test_accounts/test_account_constants.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _order({
  String customerId = 'buyer-1',
  String? jobKind = 'product_install',
  bool? testData = true,
}) {
  return JobCard(
    id: 'order-1',
    customerId: customerId,
    title: 'Takılı TEST Avize',
    description: 'Ürün ve montaj siparişi',
    category: 'Elektrik',
    location: 'İzmir',
    city: 'İzmir',
    createdAt: DateTime(2026, 12, 13),
    firestoreStatus: 'payment_pending',
    paymentStatus: PaymentStatus.pending,
    acceptedOfferId: 'product_order-1',
    acceptedProviderId: 'seller-1',
    jobKind: jobKind,
    isTestData: testData,
    testRunId: testData == true ? 'manual_flow_role_testing' : null,
  );
}

UserModel _buyer({
  String uid = 'buyer-1',
  String email = TestAccountConstants.customerEmail,
  bool? isTestAccount = true,
}) {
  return UserModel(
    uid: uid,
    email: email,
    displayName: 'Test Müşteri',
    userType: 'customer',
    isCustomer: true,
    isTestAccount: isTestAccount,
    createdAt: DateTime(2026, 12, 1),
  );
}

bool _visible(JobCard job, UserModel customer, {bool isOwner = true}) {
  return MockPaymentPolicy.evaluateMockPaymentButton(
    job: job,
    customer: customer,
    staff: null,
    isOwner: isOwner,
  ).visible;
}

void main() {
  group('test alıcısı kendi test ürün siparişini test ödemesiyle öder', () {
    test('test müşterisi kendi test ürün siparişinde düğmeyi görür', () {
      final job = _order();
      final buyer = _buyer();
      expect(_visible(job, buyer), isTrue);
      expect(
        MockPaymentPolicy.canUseMockPayment(customer: buyer, job: job),
        isTrue,
      );
    });

    test('aynı müşteri normal (ürün olmayan) test işinde görmez', () {
      final job = _order(jobKind: null);
      final buyer = _buyer();
      final result = MockPaymentPolicy.evaluateMockPaymentButton(
        job: job,
        customer: buyer,
        staff: null,
        isOwner: true,
      );
      expect(result.visible, isFalse);
      expect(result.hiddenReason, 'not_super_test_account');
      expect(
        MockPaymentPolicy.canUseMockPayment(customer: buyer, job: job),
        isFalse,
      );
    });

    test('gerçek (test olmayan) ürün siparişinde görmez', () {
      expect(_visible(_order(testData: false), _buyer()), isFalse);
      expect(_visible(_order(testData: null), _buyer()), isFalse);
    });

    test('başkasının siparişinde görmez', () {
      final job = _order(customerId: 'someone-else');
      final buyer = _buyer();
      expect(_visible(job, buyer, isOwner: false), isFalse);
      expect(
        MockPaymentPolicy.canUseMockPayment(customer: buyer, job: job),
        isFalse,
      );
    });

    test('test hesabı olmayan müşteri görmez', () {
      final real = _buyer(email: 'gercek@example.com', isTestAccount: null);
      expect(_visible(_order(), real), isFalse);
    });

    test('kendini test hesabı işaretleyen gerçek e-posta görmez', () {
      final selfFlagged = _buyer(email: 'gercek@example.com');
      expect(_visible(_order(), selfFlagged), isFalse);
      expect(
        MockPaymentPolicy.canUseMockPayment(
          customer: selfFlagged,
          job: _order(),
        ),
        isFalse,
      );
    });
  });
}
