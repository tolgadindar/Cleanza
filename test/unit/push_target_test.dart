import 'dart:io';

import 'package:cleanza/core/marketplace/job_action_policy.dart';
import 'package:cleanza/core/notifications/push_target.dart';
import 'package:cleanza/models/message_model.dart';
import 'package:flutter_test/flutter_test.dart';

String _src(String path) => File(path).readAsStringSync();

void main() {
  group('a tapped notification opens the page of the person who tapped', () {
    test('job: the owner gets the customer page, an usta the usta page', () {
      String route(String uid, String? owner, String? type) => jobRouteForViewer(
        viewerUid: uid,
        jobCustomerId: owner,
        viewerUserType: type,
      );
      expect(route('c1', 'c1', 'customer'), '/job_detail');
      // An usta's own request as a customer is still the customer's page.
      expect(route('u1', 'u1', 'provider'), '/job_detail');
      expect(route('u1', 'c1', 'provider'), '/provider_job_detail');
      expect(route('u1', null, 'provider'), '/provider_job_detail');
      expect(route('s1', 'c1', 'admin'), '/job_detail');
      expect(route('x', null, null), '/job_detail');
    });

    test('job, chat and broadcast data are read, unknown routes are not', () {
      expect(pushTargetOf({'jobId': 'j1', 'type': 'job_status'}), const PushTarget('/job_detail', 'j1'));
      expect(pushTargetOf({'chatId': 'a_b'}), const PushTarget('/chat_detail', 'a_b'));
      expect(pushTargetOf({'route': '/products'}), const PushTarget('/products'));
      expect(pushTargetOf({'route': '/crm/dashboard'}), isNull);
      expect(pushTargetOf({'jobId': ' '}), isNull);
      expect(pushTargetOf(const {}), isNull);
    });

    test('"Yeni Üye Kaydı" opens the new usta, nothing for a customer', () {
      Map<String, dynamic> signup(String type, [String uid = 'u1']) => {
        'type': 'new_signup',
        'userId': uid,
        'userType': type,
      };
      expect(pushTargetOf(signup('provider')), const PushTarget('/crm/provider', 'u1'));
      expect(pushTargetOf(signup('customer')), isNull);
      expect(pushTargetOf(signup('provider', ' ')), isNull);
      expect(pushTargetOf({'type': 'welcome', 'userId': 'u1', 'userType': 'provider'}), isNull);
      expect(
        pushTargetOf({'type': 'provider_area_request', 'userId': 'u1'}),
        const PushTarget('/crm/provider', 'u1'),
      );
      final main = _src('lib/main.dart');
      final route = main.indexOf('case AppRoutes.crmProviderRoute:');
      expect(route, greaterThan(0));
      // Only staff get past this gate.
      expect(main.substring(route, route + 600), contains('CrmAccessGate('));
    });
  });

  test('a chat id becomes the other person, also when a user id has "_"', () {
    expect(MessageModel.otherUserOf('a_b', 'a'), 'b');
    expect(MessageModel.otherUserOf('a_b', 'b'), 'a');
    expect(MessageModel.otherUserOf('sb_1_zed', 'sb_1'), 'zed');
    expect(MessageModel.otherUserOf('abc_sb_1', 'abc'), 'sb_1');
    expect(MessageModel.otherUserOf('plainUid', 'me'), 'plainUid');
    expect(MessageModel.otherUserOf('a_b', null), 'a_b');
  });

  test('signing out detaches this phone first, on every way out', () {
    for (final path in [
      'lib/core/auth/auth_session_service.dart',
      'lib/services/auth_service.dart',
      'lib/screens/account_settings_screen.dart',
    ]) {
      final source = _src(path);
      final detach = source.indexOf('PushNotificationService.instance.detachFromUser()');
      expect(detach, greaterThan(0), reason: path);
      expect(source.indexOf('.signOut();', detach), greaterThan(detach), reason: path);
    }
    expect(_src('lib/services/push_notification_service.dart'), isNot(contains(r'Token: $')));
  });

  test('the closing texts say who types the code', () {
    expect(JobActionPolicy.awaitingProviderOtpBody, contains('ustanıza söyleyin'));
    final review = _src('lib/screens/customer_quality_review_screen.dart');
    expect(review, isNot(contains('OTP')));
    expect(review, contains('Kodu ustanıza söyleyin'));
    expect(
      _src('lib/widgets/customer/customer_job_actions_bar.dart'),
      contains('customer_resend_job_code'),
    );
    expect(_src('lib/screens/payment_pending_screen.dart'), isNot(contains("_infoTile('Ödeme durumu'")));
  });

  test('the iPhone app is declared Turkish and counted as an iPhone', () {
    expect(_src('ios/Runner/Info.plist'), contains('<key>CFBundleLocalizations</key>'));
    expect(_src('ios/Runner.xcodeproj/project.pbxproj'), contains('developmentRegion = tr;'));
    expect(_src('lib/services/site_presence_service.dart'), contains("'ios'"));
    expect(_src('firestore.rules'), contains("platform in ['web', 'android', 'ios']"));
  });

  test('"Şikayet Oluştur" and the support card open the request form', () {
    for (final path in [
      'lib/widgets/customer/customer_job_actions_bar.dart',
      'lib/widgets/customer/customer_universal_cancel_section.dart',
      'lib/widgets/customer/customer_appointment_card.dart',
      'lib/screens/job_detail_screen.dart',
    ]) {
      expect(_src(path), contains('CustomerSupportRequestScreen('), reason: path);
      expect(_src(path), contains('relatedJobId:'), reason: path);
      expect(_src(path), isNot(contains('onPressed: () {},')), reason: path);
      expect(_src(path), isNot(contains('entegrasyonu yakında')), reason: path);
    }
  });
}
