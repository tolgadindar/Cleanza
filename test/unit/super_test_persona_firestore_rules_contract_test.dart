import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

const _allowedNotificationEvents = <String>{
  'jobCreated',
  'offerReceived',
  'offerAccepted',
  'jobStatusChanged',
  'messageReceived',
  'providerApplicationStatus',
  'paymentStatus',
  'marketing',
};

const _allowedChannels = <String>{'email', 'sms', 'inApp'};
const _allowedConsentFields = <String>{
  'transactionalEmail',
  'transactionalSms',
  'marketingEmail',
  'marketingSms',
  'consentUpdatedAt',
};

bool _validChannelPreference(Object? value) {
  if (value is! Map<String, Object?> ||
      !value.keys.toSet().difference(_allowedChannels).isEmpty) {
    return false;
  }
  return value['email'] is bool &&
      value['sms'] is bool &&
      value['inApp'] is bool;
}

bool _validNotificationSettings(Object? value) {
  if (value is! Map<String, Object?> ||
      !value.keys.toSet().difference(_allowedNotificationEvents).isEmpty ||
      !_allowedNotificationEvents.every(value.containsKey)) {
    return false;
  }
  return _allowedNotificationEvents.every(
    (event) => _validChannelPreference(value[event]),
  );
}

bool _validCommunicationConsent(Object? value) {
  if (value is! Map<String, Object?> ||
      !value.keys.toSet().difference(_allowedConsentFields).isEmpty) {
    return false;
  }
  return value['transactionalEmail'] is bool &&
      value['transactionalSms'] is bool &&
      value['marketingEmail'] is bool &&
      value['marketingSms'] is bool;
}

bool _mapChanged(
  Map<String, Object?> before,
  Map<String, Object?> after,
  String field,
) {
  if (before.containsKey(field) != after.containsKey(field)) return true;
  return before[field] != after[field];
}

bool _providerFieldsUnchanged(
  Map<String, Object?> before,
  Map<String, Object?> after,
) {
  final approved =
      before['isProvider'] == true &&
      before['providerStatus'] == 'approved' &&
      before['isProviderApproved'] == true;
  if (!approved) return true;
  const protected = <String>{
    'serviceCategories',
    'serviceCity',
    'serviceDistricts',
    'serviceNeighborhoods',
    'serviceAreas',
    'primaryCategory',
  };
  return protected.every((field) => before[field] == after[field]);
}

bool _ownerUpdateAllowed({
  required String authUid,
  required String documentUid,
  required Map<String, Object?> before,
  required Map<String, Object?> after,
}) {
  if (authUid != documentUid) return false;

  final notificationChanged = _mapChanged(
    before,
    after,
    'notificationSettings',
  );
  if (notificationChanged &&
      after.containsKey('notificationSettings') &&
      !_validNotificationSettings(after['notificationSettings'])) {
    return false;
  }

  final consentChanged = _mapChanged(before, after, 'communicationConsent');
  if (consentChanged &&
      after.containsKey('communicationConsent') &&
      !_validCommunicationConsent(after['communicationConsent'])) {
    return false;
  }

  return _providerFieldsUnchanged(before, after);
}

Map<String, Object?> _validNotificationMap() => {
  for (final event in _allowedNotificationEvents)
    event: <String, Object?>{'email': true, 'sms': false, 'inApp': true},
};

Map<String, Object?> _validConsentMap() => <String, Object?>{
  'transactionalEmail': true,
  'transactionalSms': false,
  'marketingEmail': false,
  'marketingSms': false,
  'consentUpdatedAt': 'unchanged-test-value',
};

Map<String, Object?> _approvedProvider({required bool isTestData}) =>
    <String, Object?>{
      'isProvider': true,
      'isProviderApproved': true,
      'providerStatus': 'approved',
      'serviceCategories': const <String>['Elektrik'],
      'serviceCity': 'İzmir',
      'serviceDistricts': const <String>['Konak'],
      'serviceNeighborhoods': const <String>['Akıncı'],
      'serviceAreas': const <String>['İzmir/Konak/Akıncı'],
      'primaryCategory': 'elektrik',
      'activeTestPersona': 'customer',
      'activeWorkspace': 'customer',
      'activeSuperTestRunId': 'test-run-1',
      'isTestAccount': isTestData,
      'isSuperTestAccount': isTestData,
      'isTestData': isTestData,
      'notificationSettings': <String, Object?>{
        ..._validNotificationMap(),
        'customerCancelRequested': <String, Object?>{
          'email': true,
          'sms': false,
          'inApp': true,
        },
        'discoveryOperatorRequest': <String, Object?>{
          'email': true,
          'sms': true,
          'inApp': true,
        },
      },
      'communicationConsent': _validConsentMap(),
    };

void main() {
  const ownerUid = 'super-test-owner';

  group('users owner-update Firestore rules contract', () {
    test('rules source gates strict map validation on affected keys', () {
      final rules = File('firestore.rules').readAsStringSync();
      expect(
        rules,
        contains('request.resource.data.diff(resource.data).affectedKeys()'),
      );
      expect(rules, contains("!affected.hasAny(['notificationSettings'])"));
      expect(rules, contains("!affected.hasAny(['communicationConsent'])"));
      expect(rules, isNot(contains("'customerCancelRequested'\n")));
      expect(rules, isNot(contains("'discoveryOperatorRequest'\n")));
    });

    test(
      'unrelated Super Test persona update accepts unchanged legacy map',
      () {
        final before = _approvedProvider(isTestData: true);
        final after = <String, Object?>{
          ...before,
          'activeTestPersona': 'discovery_operator',
          'activeWorkspace': 'discovery_operator',
          'updatedAt': 'server-timestamp',
        };

        expect(
          _ownerUpdateAllowed(
            authUid: ownerUid,
            documentUid: ownerUid,
            before: before,
            after: after,
          ),
          isTrue,
        );
        expect(after['activeSuperTestRunId'], before['activeSuperTestRunId']);
      },
    );

    test('invalid notificationSettings mutation is denied', () {
      final before = _approvedProvider(isTestData: true);
      final after = <String, Object?>{
        ...before,
        'notificationSettings': <String, Object?>{
          ..._validNotificationMap(),
          'unexpectedEvent': const <String, Object?>{
            'email': true,
            'sms': false,
            'inApp': true,
          },
        },
      };

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isFalse,
      );
    });

    test('invalid communicationConsent mutation is denied', () {
      final before = _approvedProvider(isTestData: true);
      final after = <String, Object?>{
        ...before,
        'communicationConsent': <String, Object?>{
          ..._validConsentMap(),
          'marketingSms': 'yes',
        },
      };

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isFalse,
      );
    });

    test('valid notificationSettings mutation is allowed', () {
      final before = _approvedProvider(isTestData: true);
      final valid = _validNotificationMap();
      valid['marketing'] = const <String, Object?>{
        'email': false,
        'sms': false,
        'inApp': false,
      };
      final after = <String, Object?>{...before, 'notificationSettings': valid};

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isTrue,
      );
    });

    test('valid communicationConsent mutation is allowed', () {
      final before = _approvedProvider(isTestData: true);
      final after = <String, Object?>{
        ...before,
        'communicationConsent': <String, Object?>{
          ..._validConsentMap(),
          'marketingEmail': true,
        },
      };

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isTrue,
      );
    });

    test('non-owner cannot perform the persona update', () {
      final before = _approvedProvider(isTestData: true);
      final after = <String, Object?>{
        ...before,
        'activeTestPersona': 'discovery_operator',
      };

      expect(
        _ownerUpdateAllowed(
          authUid: 'different-user',
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isFalse,
      );
    });

    test('approved-provider protected fields remain immutable', () {
      final before = _approvedProvider(isTestData: true);
      final after = <String, Object?>{...before, 'primaryCategory': 'tadilat'};

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: after,
        ),
        isFalse,
      );
    });

    test('production and non-test behavior receives no isolation bypass', () {
      final before = _approvedProvider(isTestData: false);
      final protectedChange = <String, Object?>{
        ...before,
        'serviceCity': 'Ankara',
      };
      final nonOwnerChange = <String, Object?>{
        ...before,
        'activeWorkspace': 'provider',
      };

      expect(
        _ownerUpdateAllowed(
          authUid: ownerUid,
          documentUid: ownerUid,
          before: before,
          after: protectedChange,
        ),
        isFalse,
      );
      expect(
        _ownerUpdateAllowed(
          authUid: 'different-user',
          documentUid: ownerUid,
          before: before,
          after: nonOwnerChange,
        ),
        isFalse,
      );
    });
  });
}
