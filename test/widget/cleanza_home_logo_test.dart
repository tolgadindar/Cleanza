import 'package:cleanza/core/shell/adaptive_workspace_shell.dart';
import 'package:cleanza/core/shell/workspace_destinations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('workspace logo returns the actor to the home destination', (
    tester,
  ) async {
    int? selectedIndex;
    const destinations = [
      WorkspaceDestination(
        id: 'home',
        label: 'Ana Sayfa',
        icon: Icons.home_outlined,
      ),
      WorkspaceDestination(
        id: 'account',
        label: 'Hesap',
        icon: Icons.person_outline,
      ),
    ];

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: AdaptiveWorkspaceShell(
            workspace: WorkspaceKind.customer,
            destinations: destinations,
            selectedIndex: 1,
            onDestinationSelected: (index) => selectedIndex = index,
            title: 'Hesap',
            body: const SizedBox.shrink(),
          ),
        ),
      ),
    );

    expect(find.byKey(const Key('cleanza_home_logo')), findsOneWidget);
    expect(find.bySemanticsLabel('Cleanza ana sayfasına git'), findsOneWidget);

    await tester.tap(find.byKey(const Key('cleanza_home_logo')));
    await tester.pump();

    expect(selectedIndex, 0);
  });
}
