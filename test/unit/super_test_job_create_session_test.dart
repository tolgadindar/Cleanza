import 'package:cleanza/core/marketplace/customer_job_create_failure.dart';
import 'package:cleanza/core/super_test/super_test_job_create_session.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('SuperTestJobCreateSessionResolver', () {
    test('production user is not a super-test request', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: false,
        isSuperTestAccount: false,
        userActiveSuperTestRunId: null,
        sessionActiveSuperTestRunId: 'stale-run',
      );
      expect(r.isSuperTestRequest, isFalse);
      expect(r.isDenied, isFalse);
      expect(r.testRunId, isNull);
    });

    test('non-test account cannot invent testRunId path', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: false,
        userActiveSuperTestRunId: 'run-a',
        sessionActiveSuperTestRunId: 'run-a',
      );
      expect(r.isSuperTestRequest, isFalse);
    });

    test('uses user-document run as authoritative over stale session', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: true,
        userActiveSuperTestRunId: 'authoritative-run-2222',
        sessionActiveSuperTestRunId: 'stale-run-1111',
      );
      expect(r.isDenied, isFalse);
      expect(r.testRunId, 'authoritative-run-2222');
      expect(r.sessionWasStale, isTrue);
      expect(r.actorKey, SuperTestJobCreateSessionResolver.customerActorKey);
    });

    test('never invents a run when user document has none', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: true,
        userActiveSuperTestRunId: null,
        sessionActiveSuperTestRunId: 'session-only-run',
      );
      expect(r.isDenied, isTrue);
      expect(r.denyReasonCode, 'super_test_run_missing');
      expect(
        r.userMessage,
        SuperTestJobCreateSessionResolver.missingRunMessage,
      );
      expect(r.testRunId, isNull);
    });

    test('denies non-customer actor spoof for job create', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: true,
        userActiveSuperTestRunId: 'run-ok',
        sessionActiveSuperTestRunId: 'run-ok',
        activePersonaActorKey: 'supertest:team_owner',
      );
      expect(r.isDenied, isTrue);
      expect(r.denyReasonCode, 'super_test_actor_mismatch');
    });

    test('injects current run for matching session', () {
      final r = SuperTestJobCreateSessionResolver.resolve(
        isTestAccount: true,
        isSuperTestAccount: true,
        userActiveSuperTestRunId: 'run-current',
        sessionActiveSuperTestRunId: 'run-current',
      );
      expect(r.isDenied, isFalse);
      expect(r.sessionWasStale, isFalse);
      expect(r.testRunId, 'run-current');
    });
  });

  group('CustomerJobCreateFailure sanitization', () {
    test('userMessage for mismatch never includes UID/email/payload', () {
      final failure = CustomerJobCreateFailure(
        userMessage: CustomerJobCreateFailure.resolveUserMessage(
          code: 'failed-precondition',
          message: 'ignored dump uid=abc email=x@y.com',
          reasonCode: 'super_test_run_mismatch',
        ),
        methodName: 'FirestoreService.createJobWithMedia',
        functionName: 'createCustomerJobRequest',
        region: 'us-central1',
        functionCalled: true,
        reasonCode: 'super_test_run_mismatch',
        authUid: 'VjOazWgiUbXWSvNXZRiLdr8gZIG2',
        authEmail: 'cleanza.supertest@cleanza.com.tr',
        payloadKeys: const ['fullAddress', 'testRunId', 'actorKey'],
        location: const {
          'city': 'İzmir',
          'district': 'Konak',
          'neighborhood': 'Kestelli',
        },
      );

      final ui = failure.displayMessage(includeTechnical: true);
      expect(ui, SuperTestJobCreateSessionResolver.staleRunUpdatedMessage);
      expect(ui.toLowerCase(), isNot(contains('uid')));
      expect(ui.toLowerCase(), isNot(contains('email')));
      expect(ui, isNot(contains('VjOaz')));
      expect(ui, isNot(contains('cleanza.supertest')));
      expect(ui, isNot(contains('fullAddress')));
      expect(ui, isNot(contains('Kestelli')));
      expect(ui, isNot(contains('us-central1')));
      expect(ui, isNot(contains('createCustomerJobRequest')));
      expect(ui, isNot(contains('payloadKeys')));
      expect(ui, isNot(contains('Teknik')));
    });

    test('missing run maps to restart message', () {
      final msg = CustomerJobCreateFailure.resolveUserMessage(
        code: 'failed-precondition',
        message: '',
        reasonCode: 'super_test_run_missing',
      );
      expect(msg, SuperTestJobCreateSessionResolver.missingRunMessage);
    });

    test('general failure stays safe', () {
      final msg = CustomerJobCreateFailure.resolveUserMessage(
        code: 'internal',
        message: 'uid=secret email=a@b.com payload={}',
        reasonCode: null,
      );
      expect(
        msg,
        'İş talebi oluşturulamadı. Bilgileriniz korundu; lütfen tekrar deneyin.',
      );
    });

    test('developerSummary redacts run ids and omits PII', () {
      final failure = CustomerJobCreateFailure(
        userMessage: 'safe',
        methodName: 'FirestoreService.createJobWithMedia',
        functionName: 'createCustomerJobRequest',
        region: 'us-central1',
        functionCalled: true,
        reasonCode: 'super_test_run_mismatch',
        authUid: 'full-uid-value',
        authEmail: 'secret@example.com',
        debugDetails: const {
          'submittedTestRunId': 'abcdefghijklmnop',
          'activeSuperTestRunId': 'qrstuvwxyz123456',
          'email': 'should-strip',
        },
      );
      final summary = failure.developerSummary;
      expect(summary, contains('reasonCode=super_test_run_mismatch'));
      expect(summary, isNot(contains('full-uid-value')));
      expect(summary, isNot(contains('secret@example.com')));
      expect(summary, isNot(contains('abcdefghijklmnop')));
      expect(summary, contains('abcd…mnop'));
    });

    test('toString does not dump technical block', () {
      final failure = CustomerJobCreateFailure(
        userMessage: SuperTestJobCreateSessionResolver.staleRunUpdatedMessage,
        methodName: 'x',
        functionName: 'createCustomerJobRequest',
        region: 'us-central1',
        functionCalled: true,
        reasonCode: 'super_test_run_mismatch',
        authUid: 'uid-leak',
      );
      expect(failure.toString(), isNot(contains('uid-leak')));
      expect(failure.toString(), isNot(contains('Teknik')));
    });
  });
}
