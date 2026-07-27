import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('Phase 20 product integrity contracts', () {
    late String rules;
    late String firestoreService;
    late String academyScreen;
    late String homeScreen;
    late String jobWizard;
    late String createJobRequest;

    setUp(() {
      rules = File('firestore.rules').readAsStringSync();
      firestoreService = File(
        'lib/services/firestore_service.dart',
      ).readAsStringSync();
      academyScreen = File(
        'lib/screens/provider/provider_academy_screen.dart',
      ).readAsStringSync();
      homeScreen = File('lib/screens/home_screen.dart').readAsStringSync();
      jobWizard = File(
        'lib/features/job_create/job_intake_wizard_screen.dart',
      ).readAsStringSync();
      createJobRequest = File(
        'functions/src/marketplace/create_customer_job_request.ts',
      ).readAsStringSync();
    });

    test('direct client message create denied in rules', () {
      final block = RegExp(
        r'match /messages/\{messageId\} \{[\s\S]*?\n    \}',
      ).firstMatch(rules);
      expect(block, isNotNull);
      expect(block!.group(0), contains('allow create: if false'));
    });

    test('read receipt update cannot alter message body', () {
      expect(rules, contains("affectedKeys().hasOnly(['isRead'])"));
      expect(
        rules,
        contains('request.resource.data.text == resource.data.text'),
      );
    });

    test('send path uses trusted callable', () {
      expect(
        firestoreService,
        contains("httpsCallable('sendPlatformMessage')"),
      );
      expect(firestoreService, isNot(contains("collection('messages').add")));
    });

    test('academy shows catalog titles and actions', () {
      expect(academyScreen, contains('catalogCourses'));
      expect(academyScreen, contains("item['title']"));
      expect(academyScreen, contains('Tamamlandı'));
      expect(academyScreen, contains('Sınava Gir'));
      expect(academyScreen, contains('allMandatoryCompleted'));
      expect(academyScreen, isNot(contains("emptyLabel: 'Tüm zorunlu eğitimler tamam'")));
    });

    test('category selection not blocked by single active flow', () {
      expect(homeScreen, isNot(contains('CustomerActiveFlow.hasActiveFlow')));
      expect(jobWizard, isNot(contains('CustomerActiveFlow.hasActiveFlow')));
    });

    test('job create enforces open job limit server-side', () {
      expect(createJobRequest, contains('assertCustomerOpenJobLimit'));
      expect(createJobRequest, isNot(contains('hasActiveCustomerFlow: true')));
    });
  });
}
