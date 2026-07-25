import 'package:cloud_functions/cloud_functions.dart';

import '../../models/job_card.dart';
import 'mock_payment_completion_policy.dart';

class MockPaymentCompletionService {
  MockPaymentCompletionService({FirebaseFunctions? functions})
    : _functions = functions ?? FirebaseFunctions.instance;

  final FirebaseFunctions _functions;

  Future<void> completeMockJob(JobCard job) async {
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_RELEASE_PAYMENT_STARTED jobId=${job.id}',
    );
    MockPaymentCompletionPolicy.log(
      'JOB_COMPLETE_PAYMENT_STATUS=${job.paymentStatus.name} '
      'provider=${job.paymentProvider} mock=${job.isMockPayment}',
    );

    if (MockPaymentCompletionPolicy.isAlreadyMockReleased(job)) {
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_RELEASE_PAYMENT_SKIPPED_MOCK jobId=${job.id} already_released',
      );
      return;
    }

    try {
      await _functions.httpsCallable('completeMockJobPayment').call({
        'jobId': job.id,
      });
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_SUCCESS jobId=${job.id} mock=true',
      );
    } on FirebaseFunctionsException catch (error) {
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_RELEASE_PAYMENT_FAILED jobId=${job.id} '
        'code=${error.code} message=${error.message}',
      );
      rethrow;
    } catch (error) {
      MockPaymentCompletionPolicy.log(
        'JOB_COMPLETE_RELEASE_PAYMENT_FAILED jobId=${job.id} error=$error',
      );
      rethrow;
    }
  }
}
