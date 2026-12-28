import 'dart:async';

import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/routing/app_routes.dart';
import 'package:cleanza/core/routing/staff_routing.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/features/notifications/notification_providers.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/auth_wrapper.dart';
import 'package:cleanza/screens/crm/crm_dashboard_screen.dart';
import 'package:cleanza/widgets/shell/workspace_switcher_sheet.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _User extends Fake implements User {
  @override
  String get uid => 'personel';

  @override
  String? get email => 'personel@example.com';
}

StaffRouteResolution _staff({required bool canAccessCrm}) =>
    StaffRouteResolution(
      uid: 'personel',
      staffDocPath: 'staff/personel',
      staffDocExists: canAccessCrm,
      isStaff: canAccessCrm,
      canAccessCrm: canAccessCrm,
      finalRoute: canAccessCrm ? AppRoutes.crmDashboardRoute : 'customer',
    );

/// Which side the app opens at '/' (tests run as a phone, not as the web).
Future<bool> _opensCrm(WidgetTester tester, AppUserMode? picked) async {
  late Widget built;
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        currentUserProvider.overrideWith((ref) => Stream.value(_User())),
        currentUserModelProvider.overrideWith(
          (ref) => StreamController<UserModel?>().stream,
        ),
        userNotificationSettingsBootstrapProvider.overrideWith((ref) {}),
        staffRouteResolutionProvider.overrideWith(
          (ref) async => _staff(canAccessCrm: true),
        ),
        selectedAppModeProvider.overrideWith((ref) => picked),
      ],
      child: MaterialApp(
        home: Consumer(
          builder: (context, ref, _) {
            built = const AuthWrapper().build(context, ref);
            // Building the CRM itself needs Firebase; its type is enough.
            return const SizedBox();
          },
        ),
      ),
    ),
  );
  await tester.pump();
  await tester.pump();
  return built is CrmDashboardScreen;
}

void main() {
  testWidgets('staff starts in the CRM, but can leave it for another side', (
    tester,
  ) async {
    expect(await _opensCrm(tester, null), isTrue);
    await tester.pumpWidget(const SizedBox());
    expect(await _opensCrm(tester, AppUserMode.customer), isFalse);
  });

  for (final isStaff in [true, false]) {
    testWidgets('the switcher offers the CRM to staff only ($isStaff)', (
      tester,
    ) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            currentUserModelProvider.overrideWith(
              (ref) => Stream.value(
                UserModel.fromMap({'uid': 'personel', 'role': 'customer'}),
              ),
            ),
            staffRouteResolutionProvider.overrideWith(
              (ref) async => _staff(canAccessCrm: isStaff),
            ),
          ],
          child: MaterialApp(
            onGenerateRoute: (settings) => MaterialPageRoute(
              builder: (_) => settings.name == AppRoutes.crmDashboardRoute
                  ? const Text('CRM')
                  : Consumer(
                      builder: (context, ref, _) {
                        ref.watch(currentUserModelProvider);
                        return TextButton(
                          onPressed: () =>
                              showWorkspaceSwitcherSheet(context, ref),
                          child: const Text('aç'),
                        );
                      },
                    ),
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.tap(find.text('aç'));
      await tester.pumpAndSettle();
      expect(find.text('Müşteri'), findsOneWidget);
      expect(
        find.text('Yönetim Paneli'),
        isStaff ? findsOneWidget : findsNothing,
      );
      if (!isStaff) return;
      await tester.tap(find.text('Yönetim Paneli'));
      await tester.pumpAndSettle();
      expect(find.text('CRM'), findsOneWidget);
    });
  }
}
