import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/models/notification_settings.dart';

void main() {
  group('NotificationSettings', () {
    test('defaults match product spec', () {
      const settings = NotificationSettings();
      expect(settings.jobCreated.email, isTrue);
      expect(settings.jobCreated.sms, isFalse);
      expect(settings.jobCreated.inApp, isTrue);
      expect(settings.messageReceived.email, isFalse);
      expect(settings.messageReceived.sms, isFalse);
      expect(settings.messageReceived.inApp, isTrue);
      expect(settings.marketing.email, isFalse);
      expect(settings.marketing.sms, isFalse);
      expect(settings.marketing.inApp, isFalse);
    });

    test('fromMap tolerates missing legacy users', () {
      final settings = NotificationSettings.fromMap(null);
      expect(settings.jobCreated, NotificationSettings.defaults().jobCreated);
    });

    test('fromMap merges partial event maps', () {
      final settings = NotificationSettings.fromMap({
        'jobCreated': {'email': false, 'inApp': true},
      });
      expect(settings.jobCreated.email, isFalse);
      expect(settings.jobCreated.sms, isFalse);
      expect(settings.jobCreated.inApp, isTrue);
      expect(settings.offerReceived.email, isTrue);
    });

    test('fromMap migrates legacy boolean event values', () {
      final settings = NotificationSettings.fromMap({
        'jobCreated': false,
      });
      expect(settings.jobCreated.inApp, isFalse);
      expect(settings.jobCreated.email, isTrue);
    });

    test('needsDefaultsMerge detects incomplete maps', () {
      const settings = NotificationSettings();
      expect(settings.needsDefaultsMerge(null), isTrue);
      expect(settings.needsDefaultsMerge({'jobCreated': true}), isTrue);
      expect(settings.needsDefaultsMerge(settings.toMap()), isFalse);
    });

    test('updateChannel changes only targeted channel', () {
      const settings = NotificationSettings();
      final next = settings.updateChannel(
        NotificationEventKeys.offerReceived,
        NotificationChannelKeys.sms,
        false,
      );
      expect(next.offerReceived.sms, isFalse);
      expect(next.offerReceived.email, isTrue);
      expect(next.jobCreated.sms, isFalse);
    });

    test('toMap round trip preserves nested values', () {
      const settings = NotificationSettings(
        marketing: NotificationChannelPreference(
          email: true,
          sms: false,
          inApp: true,
        ),
      );
      final restored = NotificationSettings.fromMap(settings.toMap());
      expect(restored.marketing.email, isTrue);
      expect(restored.marketing.inApp, isTrue);
    });
  });
}
