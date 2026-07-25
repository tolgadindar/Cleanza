import 'dart:io';

import 'package:cleanza/core/payment/checkout_identity.dart';
import 'package:cleanza/core/payment/iyzico_sandbox_payment_policy.dart';
import 'package:cleanza/core/payment/mock_payment_completion_policy.dart';
import 'package:cleanza/core/payment/mock_payment_policy.dart';
import 'package:cleanza/core/payment/payment_messages.dart';
import 'package:cleanza/core/payment/payment_repository.dart';
import 'package:cleanza/core/payment/payment_status_poller.dart';
import 'package:cleanza/core/test_accounts/test_account_constants.dart';
import 'package:cleanza/models/job_card.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/services/payment_reversal_service.dart';
import 'package:flutter_test/flutter_test.dart';

JobCard _paymentPendingJob({
  String id = 'job-1',
  String offerId = 'offer-1',
  bool testData = true,
  String testRunId = 'run-1',
}) {
  return JobCard(
    id: id,
    customerId: 'customer-1',
    title: 'Test iş',
    description: 'Açıklama yeterince uzun',
    category: 'Elektrik',
    location: 'İzmir',
    city: 'İzmir',
    createdAt: DateTime.now(),
    firestoreStatus: 'payment_pending',
    paymentStatus: PaymentStatus.pending,
    acceptedOfferId: offerId,
    acceptedProviderId: 'provider-1',
    isTestData: testData,
    testRunId: testRunId,
  );
}

UserModel _superTestCustomer({String testRunId = 'run-1'}) {
  return UserModel(
    uid: 'customer-1',
    email: TestAccountConstants.superTestEmail,
    displayName: 'Super Test Customer',
    userType: 'customer',
    isCustomer: true,
    isTestAccount: true,
    isSuperTestAccount: true,
    isTestData: true,
    activeSuperTestRunId: testRunId,
    createdAt: DateTime.now(),
  );
}

void main() {
  group('CheckoutIdentityResolver', () {
    test('requires accepted offer and never invents one', () {
      final job = _paymentPendingJob();
      final identity = CheckoutIdentityResolver.resolve(job: job);
      expect(identity.jobId, 'job-1');
      expect(identity.offerId, 'offer-1');
    });

    test('fails closed when accepted offer is missing', () {
      final job = _paymentPendingJob(offerId: '');
      expect(
        () => CheckoutIdentityResolver.resolve(job: job),
        throwsA(
          isA<PaymentServiceException>().having(
            (e) => e.message,
            'message',
            PaymentMessages.missingAcceptedOffer,
          ),
        ),
      );
    });

    test('rejects explicit offer mismatch', () {
      final job = _paymentPendingJob(offerId: 'offer-accepted');
      expect(
        () =>
            CheckoutIdentityResolver.resolve(job: job, offerId: 'offer-other'),
        throwsA(
          isA<PaymentServiceException>().having(
            (e) => e.message,
            'message',
            PaymentMessages.offerMismatch,
          ),
        ),
      );
    });

    test('uses discovery offer for physical discovery purpose', () {
      final job = JobCard(
        id: 'job-discovery',
        customerId: 'customer-1',
        title: 'Keşif',
        description: 'Açıklama yeterince uzun',
        category: 'Elektrik',
        location: 'İzmir',
        city: 'İzmir',
        createdAt: DateTime.now(),
        firestoreStatus: 'payment_pending',
        paymentStatus: PaymentStatus.pending,
        acceptedDiscoveryOfferId: 'discovery-offer-1',
        acceptedDiscoveryProviderId: 'provider-discovery',
      );
      final identity = CheckoutIdentityResolver.resolve(
        job: job,
        purpose: CheckoutIdentityResolver.physicalDiscoveryPurpose,
      );
      expect(identity.offerId, 'discovery-offer-1');
      expect(identity.providerId, 'provider-discovery');
    });
  });

  group('MockPaymentPolicy', () {
    test('mock payment remains super test only', () {
      final job = _paymentPendingJob();
      final superCustomer = _superTestCustomer();
      expect(
        MockPaymentPolicy.canUseMockPayment(customer: superCustomer, job: job),
        isTrue,
      );
      expect(
        MockPaymentPolicy.evaluateMockPaymentButton(
          job: job,
          customer: superCustomer,
          staff: null,
          isOwner: true,
        ).visible,
        isTrue,
      );

      final regularCustomer = UserModel(
        uid: 'customer-2',
        email: TestAccountConstants.customerEmail,
        displayName: 'Regular Customer',
        userType: 'customer',
        isCustomer: true,
        isTestAccount: true,
        createdAt: DateTime.now(),
      );
      expect(
        MockPaymentPolicy.canUseMockPayment(
          customer: regularCustomer,
          job: job,
        ),
        isFalse,
      );
    });
  });

  group('IyzicoSandboxPaymentPolicy', () {
    test('sandbox checkout visible only for isolated super test owner', () {
      final job = _paymentPendingJob();
      final customer = _superTestCustomer();
      expect(
        IyzicoSandboxPaymentPolicy.evaluateSandboxCheckoutButton(
          job: job,
          customer: customer,
          isOwner: true,
        ).visible,
        isTrue,
      );
      expect(
        IyzicoSandboxPaymentPolicy.evaluateSandboxCheckoutButton(
          job: job,
          customer: customer,
          isOwner: false,
        ).visible,
        isFalse,
      );
    });
  });

  group('MockPaymentCompletionPolicy', () {
    test('hasRealPaymentRecord requires consistent iyzico linkage', () {
      final linked = _paymentPendingJob().copyWith(
        paymentProvider: 'iyzico',
        paymentIntentId: 'iyz_job-1_offer-1',
        paymentState: 'paid_held',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      expect(MockPaymentCompletionPolicy.hasRealPaymentRecord(linked), isTrue);

      final conflicting = linked.copyWith(
        paymentIntentId: 'iyz_other_job_offer',
      );
      expect(
        MockPaymentCompletionPolicy.hasRealPaymentRecord(conflicting),
        isFalse,
      );

      final mockJob = linked.copyWith(
        isMockPayment: true,
        paymentProvider: 'mock',
      );
      expect(
        MockPaymentCompletionPolicy.hasRealPaymentRecord(mockJob),
        isFalse,
      );
    });
  });

  group('PaymentStatusPoller', () {
    test(
      'terminal states include paid_held fraud_review cancelled refunded failed',
      () {
        expect(
          PaymentStatusPoller.terminalStates,
          containsAll([
            'paid_held',
            'failed',
            'fraud_review',
            'cancelled',
            'refunded',
          ]),
        );
      },
    );
  });

  group('Active release flow', () {
    test(
      'firestore service uses approveIyzicoProviderRelease not approvePayment',
      () {
        final firestoreSource = File(
          'lib/services/firestore_service.dart',
        ).readAsStringSync();
        final repositorySource = File(
          'lib/core/payment/payment_repository.dart',
        ).readAsStringSync();
        expect(firestoreSource, isNot(contains("'approvePayment'")));
        expect(firestoreSource, contains('paymentIntentId'));
        expect(firestoreSource, contains('PaymentRepository'));
        expect(repositorySource, contains('approveIyzicoProviderRelease'));
      },
    );

    test('payment repository requires offerId for checkout', () {
      final source = File(
        'lib/core/payment/payment_repository.dart',
      ).readAsStringSync();
      expect(source, contains("required String offerId"));
      expect(source, contains("'offerId': normalizedOfferId"));
    });

    test('legacy payment_functions is not exported from functions index', () {
      final index = File('functions/src/index.ts').readAsStringSync();
      expect(index, isNot(contains('payment_functions')));
      expect(index, isNot(contains('approvePayment')));
      expect(index, contains('approveIyzicoProviderRelease'));
      expect(index, contains('reverseIyzicoPayment'));
    });
  });

  group('PaymentReversalService', () {
    test('service layer calls reverseIyzicoPayment without customer UI exposure', () {
      final source = File(
        'lib/services/payment_reversal_service.dart',
      ).readAsStringSync();
      expect(source, contains('reverseIyzicoPayment'));
      expect(source, contains('paymentIntentId'));
      expect(source, isNot(contains('Scaffold')));
    });
  });
}
