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

    test('live checkout visible only for the real job owner', () {
      final liveJob = _paymentPendingJob().copyWith(
        isTestData: false,
        testRunId: null,
      );
      final liveCustomer = UserModel(
        uid: liveJob.customerId,
        email: 'customer@example.com',
        displayName: 'Gerçek Müşteri',
        userType: 'customer',
        isCustomer: true,
        createdAt: DateTime.now(),
      );
      final visible = IyzicoSandboxPaymentPolicy.evaluateCheckoutButton(
        job: liveJob,
        customer: liveCustomer,
        isOwner: true,
      );
      expect(visible.visible, isTrue);
      expect(visible.environment, 'live');

      final crossed = IyzicoSandboxPaymentPolicy.evaluateCheckoutButton(
        job: liveJob,
        customer: _superTestCustomer(),
        isOwner: true,
      );
      expect(crossed.visible, isFalse);
      expect(crossed.hiddenReason, 'production_isolation_mismatch');
    });
  });

  group('MockPaymentCompletionPolicy', () {
    test('hasPaymentLinkageHints never uses substring payment id matching', () {
      final linked = _paymentPendingJob().copyWith(
        paymentProvider: 'iyzico',
        paymentIntentId: 'iyz_job-1_offer-1',
        paymentState: 'paid_held',
        paymentStatus: PaymentStatus.odemeAlindi,
      );
      expect(
        MockPaymentCompletionPolicy.hasPaymentLinkageHints(linked),
        isTrue,
      );

      final deceptiveId = linked.copyWith(
        paymentIntentId: 'iyz_job-1_other-job-offer',
      );
      expect(
        MockPaymentCompletionPolicy.hasPaymentLinkageHints(deceptiveId),
        isTrue,
        reason: 'Hints are non-authoritative; server verifies exact linkage',
      );
      expect(
        MockPaymentCompletionPolicy.hasRealPaymentRecord(deceptiveId),
        isFalse,
      );

      final mockJob = linked.copyWith(
        isMockPayment: true,
        paymentProvider: 'mock',
      );
      expect(
        MockPaymentCompletionPolicy.hasPaymentLinkageHints(mockJob),
        isFalse,
      );
    });

    test('provider release button only for real iyzico held states', () {
      final eligible = _paymentPendingJob().copyWith(
        paymentProvider: 'iyzico',
        paymentIntentId: 'iyz_job-1_offer-1',
        paymentState: 'paid_held',
        paymentStatus: PaymentStatus.odemeAlindi,
        paymentStage: PaymentStage.releaseable,
      );
      expect(
        MockPaymentCompletionPolicy.canShowProviderReleaseRequest(eligible),
        isTrue,
      );

      final wrongOfferState = eligible.copyWith(paymentState: 'fraud_review');
      expect(
        MockPaymentCompletionPolicy.canShowProviderReleaseRequest(
          wrongOfferState,
        ),
        isFalse,
      );

      final mockJob = eligible.copyWith(
        isMockPayment: true,
        paymentProvider: 'mock',
      );
      expect(
        MockPaymentCompletionPolicy.canShowProviderReleaseRequest(mockJob),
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
    test('customer firestore releasePayment is mock-only', () {
      final firestoreSource = File(
        'lib/services/firestore_service.dart',
      ).readAsStringSync();
      expect(firestoreSource, isNot(contains("'approvePayment'")));
      expect(firestoreSource, isNot(contains('approveProviderRelease')));
      expect(firestoreSource, contains('isMockPaymentJob'));
      expect(firestoreSource, contains('providerReleasePendingMessage'));
    });

    test('provider release service calls approveIyzicoProviderRelease', () {
      final providerSource = File(
        'lib/services/provider_payment_release_service.dart',
      ).readAsStringSync();
      final repositorySource = File(
        'lib/core/payment/payment_repository.dart',
      ).readAsStringSync();
      expect(providerSource, contains('approveProviderRelease'));
      expect(providerSource, contains('verifyForJob'));
      expect(repositorySource, contains('approveIyzicoProviderRelease'));
    });

    test(
      'customer UI does not route completion into provider release callable',
      () {
        final customerBar = File(
          'lib/widgets/customer/customer_job_actions_bar.dart',
        ).readAsStringSync();
        final jobDetail = File(
          'lib/screens/job_detail_screen.dart',
        ).readAsStringSync();
        expect(customerBar, isNot(contains('approveProviderRelease')));
        expect(customerBar, isNot(contains('ProviderPaymentReleaseService')));
        expect(jobDetail, isNot(contains('approveProviderRelease')));
        expect(jobDetail, contains('providerReleasePendingMessage'));
      },
    );

    test(
      'provider job detail exposes release request for assigned provider',
      () {
        final providerDetail = File(
          'lib/screens/provider_job_detail_screen.dart',
        ).readAsStringSync();
        expect(providerDetail, contains('ProviderPaymentReleaseService'));
        expect(providerDetail, contains('Ödeme Aktarımını Talep Et'));
        expect(providerDetail, contains('canShowProviderReleaseRequest'));
      },
    );

    test('payment repository requires offerId for checkout', () {
      final source = File(
        'lib/core/payment/payment_repository.dart',
      ).readAsStringSync();
      expect(source, contains("required String offerId"));
      expect(source, contains("'offerId': normalizedOfferId"));
    });

    test('payment verification callable is exported from functions index', () {
      final index = File('functions/src/index.ts').readAsStringSync();
      expect(index, isNot(contains('payment_functions')));
      expect(index, isNot(contains('approvePayment')));
      expect(index, contains('approveIyzicoProviderRelease'));
      expect(index, contains('verifyIyzicoPaymentForJob'));
      expect(index, contains('reverseIyzicoPayment'));
    });

    test('server payment verification rejects substring-only linkage', () {
      final verificationSource = File(
        'functions/src/payments/payment_verification.ts',
      ).readAsStringSync();
      expect(verificationSource, contains('PAYMENT_JOB_MISMATCH'));
      expect(verificationSource, contains('paymentJobId !== jobId'));
      expect(verificationSource, contains('PAYMENT_INTENT_MISMATCH'));
      expect(verificationSource, contains('jobPaymentIntentId !== paymentId'));
      expect(verificationSource, contains('OFFER_MISMATCH'));
    });
  });

  group('PaymentReversalService', () {
    test(
      'service layer calls reverseIyzicoPayment without customer UI exposure',
      () {
        final source = File(
          'lib/services/payment_reversal_service.dart',
        ).readAsStringSync();
        expect(source, contains('reverseIyzicoPayment'));
        expect(source, contains('paymentIntentId'));
        expect(source, isNot(contains('Scaffold')));
      },
    );
  });
}
