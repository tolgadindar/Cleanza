import 'package:cleanza/core/shell/adaptive_workspace_shell.dart';
import 'package:cleanza/core/shell/workspace_destinations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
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

  testWidgets('workspace logo returns the actor to the home destination', (
    tester,
  ) async {
    int? selectedIndex;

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
    await tester.tap(find.byKey(const Key('cleanza_home_logo')));
    await tester.pump();

    expect(selectedIndex, 0);
  });

  testWidgets('1067px customer viewport keeps navigation at the bottom', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1067, 912);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: AdaptiveWorkspaceShell(
            workspace: WorkspaceKind.customer,
            destinations: destinations,
            selectedIndex: 0,
            onDestinationSelected: (_) {},
            title: 'Ana Sayfa',
            body: const SizedBox.shrink(),
          ),
        ),
      ),
    );

    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.byType(NavigationRail), findsNothing);
    expect(find.byKey(const Key('cleanza_home_logo')), findsOneWidget);
  });

  testWidgets('six mobile destinations keep every label visible', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    const mobileDestinations = [
      WorkspaceDestination(
        id: 'home',
        label: 'Ana Sayfa',
        icon: Icons.home_outlined,
      ),
      WorkspaceDestination(
        id: 'active',
        label: 'Aktif İşim',
        icon: Icons.work_outline,
      ),
      WorkspaceDestination(
        id: 'project',
        label: 'Projem',
        icon: Icons.folder_outlined,
      ),
      WorkspaceDestination(
        id: 'messages',
        label: 'Mesajlar',
        icon: Icons.chat_bubble_outline,
      ),
      WorkspaceDestination(
        id: 'categories',
        label: 'Kategoriler',
        icon: Icons.grid_view_outlined,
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
            destinations: mobileDestinations,
            selectedIndex: 0,
            onDestinationSelected: (_) {},
            title: 'Ana Sayfa',
            body: const SizedBox.shrink(),
          ),
        ),
      ),
    );

    final navigationBar = tester.widget<NavigationBar>(
      find.byType(NavigationBar),
    );
    expect(
      navigationBar.labelBehavior,
      NavigationDestinationLabelBehavior.alwaysShow,
    );
    for (final destination in mobileDestinations) {
      expect(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text(destination.label),
        ),
        findsOneWidget,
      );
    }
    expect(tester.takeException(), isNull);
  });
}
