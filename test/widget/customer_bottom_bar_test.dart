import 'dart:io';

import 'package:cleanza/core/shell/adaptive_workspace_shell.dart';
import 'package:cleanza/core/shell/workspace_destinations.dart';
import 'package:cleanza/widgets/customer/customer_jobs_tab.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Real glyph widths: the default test font makes every letter a square, which
/// says nothing about what fits on a phone.
Future<void> _loadRoboto() async {
  final root = Platform.environment['FLUTTER_ROOT'];
  expect(root, isNotNull);
  final loader = FontLoader('Roboto');
  for (final name in ['Roboto-Medium.ttf', 'Roboto-Bold.ttf']) {
    final bytes = File(
      '$root/bin/cache/artifacts/material_fonts/$name',
    ).readAsBytesSync();
    loader.addFont(Future.value(ByteData.sublistView(bytes)));
  }
  await loader.load();
}

void main() {
  setUpAll(_loadRoboto);

  for (final textScale in [1.0, 1.3]) {
    testWidgets('customer bar at 360x640, text scale $textScale', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1;
      tester.platformDispatcher.textScaleFactorTestValue = textScale;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

      final destinations = [
        for (final d in WorkspaceDestinationCatalog.forKind(
          WorkspaceKind.customer,
        ))
          d.id == 'cart' ? d.withBadge(3) : d,
      ];
      expect(destinations.map((d) => d.id), [
        'home',
        'active_job',
        'messages',
        'categories',
        'products',
        'cart',
        'account',
      ]);

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: AdaptiveWorkspaceShell(
              workspace: WorkspaceKind.customer,
              destinations: destinations,
              selectedIndex: 0,
              onDestinationSelected: (_) {},
              title: 'Ana Sayfa',
              showAppBar: false,
              body: const SizedBox.shrink(),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);

      final bar = find.byType(NavigationBar);
      final shown = tester
          .widget<NavigationBar>(bar)
          .destinations
          .cast<NavigationDestination>()
          .map((d) => d.label)
          .toList();
      expect(shown.length, 7);
      final slot = 360 / 7;
      for (final label in shown) {
        final text = find.descendant(of: bar, matching: find.text(label));
        expect(text, findsOneWidget);
        final size = tester.getSize(text);
        expect(size.width, lessThanOrEqualTo(slot), reason: label);
        // One line of 9-9.5px text; a wrapped name would be twice as tall.
        expect(size.height, lessThan(16), reason: label);
      }
      // The cart count sits on the Sepet icon.
      expect(find.descendant(of: bar, matching: find.text('3')), findsWidgets);
    });
  }

  for (final showBack in [false, true]) {
    for (final width in [320.0, 360.0]) {
      testWidgets('guest top bar fits $width wide, back arrow $showBack', (
        tester,
      ) async {
        tester.view.physicalSize = Size(width, 640);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              home: AdaptiveWorkspaceShell(
                workspace: WorkspaceKind.customer,
                destinations: WorkspaceDestinationCatalog.forKind(
                  WorkspaceKind.customer,
                ),
                selectedIndex: showBack ? 1 : 0,
                onDestinationSelected: (_) {},
                title: showBack ? 'İşlerim' : 'Ana Sayfa',
                showBack: showBack,
                // Same two buttons the customer home puts in the bar.
                actions: [
                  IconButton(
                    onPressed: () {},
                    icon: const Icon(Icons.emoji_events_outlined),
                  ),
                  IconButton(
                    onPressed: () {},
                    icon: const Icon(Icons.notifications_outlined),
                  ),
                ],
                body: const SizedBox.shrink(),
              ),
            ),
          ),
        );
        expect(tester.takeException(), isNull);
        expect(find.text('Üye Ol /\nÜye Girişi'), findsOneWidget);
        expect(find.byTooltip('Hesap menüsü'), findsNothing);
        expect(
          find.byKey(const Key('cleanza_home_logo')),
          showBack ? findsNothing : findsOneWidget,
        );
      });
    }
  }

  testWidgets('İşlerim selector switches between active job and project', (
    tester,
  ) async {
    var showProject = false;
    var hide = false;
    late StateSetter rebuild;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) {
              rebuild = setState;
              return CustomerJobsTab(
                showProject: showProject,
                onChanged: (v) => setState(() => showProject = v),
                hideSelector: hide,
                activeJob: Navigator(
                  onGenerateRoute: (_) => MaterialPageRoute<void>(
                    builder: (context) => TextButton(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => const Text('iş detayı'),
                        ),
                      ),
                      child: const Text('aktif iş ekranı'),
                    ),
                  ),
                ),
                project: const Text('proje ekranı'),
              );
            },
          ),
        ),
      ),
    );
    expect(find.text('aktif iş ekranı'), findsOneWidget);
    expect(find.text('proje ekranı'), findsNothing);

    await tester.tap(find.text('Proje'));
    await tester.pumpAndSettle();
    expect(find.text('proje ekranı'), findsOneWidget);

    await tester.tap(find.text('Aktif iş'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('aktif iş ekranı'));
    await tester.pumpAndSettle();

    // Hiding the selector must not drop the screen pushed inside the tab.
    rebuild(() => hide = true);
    await tester.pumpAndSettle();
    expect(find.byType(SegmentedButton<bool>), findsNothing);
    expect(find.text('iş detayı'), findsOneWidget);
  });
}
