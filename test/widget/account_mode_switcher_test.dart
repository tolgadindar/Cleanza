import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/auth/app_mode.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/auth_provider.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/widgets/account/account_mode_switcher.dart';

UserModel _dualModeUser() {
  return UserModel(
    uid: 'user-1',
    email: 'user@test.com',
    userType: 'customer',
    createdAt: DateTime(2024),
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
  );
}

UserModel _customerOnlyUser() {
  return UserModel(
    uid: 'user-2',
    email: 'customer@test.com',
    userType: 'customer',
    createdAt: DateTime(2024),
  );
}

Widget _wrap({
  required UserModel user,
  AppUserMode mode = AppUserMode.customer,
}) {
  return ProviderScope(
    overrides: [
      currentUserModelProvider.overrideWith((ref) => Stream.value(user)),
      selectedAppModeProvider.overrideWith((ref) => mode),
    ],
    child: MaterialApp(
      theme: AppTheme.lightTheme,
      home: const Scaffold(body: AccountModeSwitcher()),
    ),
  );
}

void main() {
  testWidgets('shows role switch when both roles exist', (tester) async {
    await tester.pumpWidget(_wrap(user: _dualModeUser()));
    await tester.pumpAndSettle();

    expect(find.text('Hesap Modu'), findsOneWidget);
    expect(find.text('Müşteri Moduna Geç'), findsNothing);
    expect(find.text('Usta Moduna Geç'), findsOneWidget);
  });

  testWidgets('shows inactive message when other mode unavailable', (tester) async {
    await tester.pumpWidget(_wrap(user: _customerOnlyUser()));
    await tester.pumpAndSettle();

    expect(find.text('Bu hesapta diğer mod aktif değil.'), findsOneWidget);
  });
}
