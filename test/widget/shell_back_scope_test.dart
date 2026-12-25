import 'package:cleanza/core/shell/adaptive_workspace_shell.dart';
import 'package:cleanza/core/shell/shell_back_scope.dart';
import 'package:cleanza/core/shell/workspace_destinations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

/// Shell with tabs kept as state, like the real workspaces.
class _Tabs extends StatefulWidget {
  const _Tabs({this.withDrawer = false});
  final bool withDrawer;

  @override
  State<_Tabs> createState() => _TabsState();
}

class _TabsState extends State<_Tabs> {
  final _scaffoldKey = GlobalKey<ScaffoldState>();
  int tab = 0;
  bool inner = false;

  void select(int index) => setState(() => tab = index);

  void showInner() => setState(() => inner = true);

  @override
  Widget build(BuildContext context) {
    return ShellBackScope<int>(
      current: tab,
      home: 0,
      onSelect: select,
      hasInner: inner,
      onInnerBack: () => setState(() => inner = false),
      interceptBack: () {
        final scaffold = _scaffoldKey.currentState;
        if (scaffold == null || !scaffold.isDrawerOpen) return false;
        scaffold.closeDrawer();
        return true;
      },
      child: Scaffold(
        key: _scaffoldKey,
        drawer: widget.withDrawer ? const Drawer(child: Text('menu')) : null,
        body: Text(inner ? 'inner of $tab' : 'tab $tab'),
      ),
    );
  }
}

void main() {
  // What Android's back button and the browser's back arrow both send.
  Future<void> systemBack(WidgetTester tester) async {
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
  }

  /// Counts the times the framework gave the back press to the platform, which
  /// is where Android closes the app.
  List<MethodCall> watchAppExit(WidgetTester tester) {
    final calls = <MethodCall>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
      SystemChannels.platform,
      (call) async {
        if (call.method == 'SystemNavigator.pop') calls.add(call);
        return null;
      },
    );
    addTearDown(
      () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        null,
      ),
    );
    return calls;
  }

  _TabsState tabs(WidgetTester tester) => tester.state(find.byType(_Tabs));

  testWidgets('back returns to the tab opened before, then home, then exits', (
    tester,
  ) async {
    final exits = watchAppExit(tester);
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));

    tabs(tester).select(1);
    await tester.pump();
    tabs(tester).select(2);
    await tester.pump();
    expect(find.text('tab 2'), findsOneWidget);

    await systemBack(tester);
    expect(find.text('tab 1'), findsOneWidget);
    await systemBack(tester);
    expect(find.text('tab 0'), findsOneWidget);
    expect(exits, isEmpty);

    await systemBack(tester);
    expect(exits, hasLength(1));
  });

  testWidgets('a tab opened directly goes back to home, not out of the app', (
    tester,
  ) async {
    final exits = watchAppExit(tester);
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));
    tabs(tester).select(3);
    await tester.pump();

    await systemBack(tester);

    expect(find.text('tab 0'), findsOneWidget);
    expect(exits, isEmpty);
  });

  testWidgets('reaching home starts over: the next back exits', (tester) async {
    final exits = watchAppExit(tester);
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));
    for (final index in [1, 2, 0]) {
      tabs(tester).select(index);
      await tester.pump();
    }

    await systemBack(tester);

    expect(find.text('tab 0'), findsOneWidget);
    expect(exits, hasLength(1));
  });

  testWidgets('a nested page closes before the tab changes', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));
    tabs(tester).select(2);
    await tester.pump();
    tabs(tester).showInner();
    await tester.pump();
    expect(find.text('inner of 2'), findsOneWidget);

    await systemBack(tester);
    expect(find.text('tab 2'), findsOneWidget);

    await systemBack(tester);
    expect(find.text('tab 0'), findsOneWidget);
  });

  testWidgets('a nested page on the home tab still closes on back', (
    tester,
  ) async {
    final exits = watchAppExit(tester);
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));
    tabs(tester).showInner();
    await tester.pump();

    await systemBack(tester);

    expect(find.text('tab 0'), findsOneWidget);
    expect(exits, isEmpty);
  });

  testWidgets('an open menu closes on back and the section stays', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: _Tabs(withDrawer: true)));
    tabs(tester).select(2);
    await tester.pump();
    tester.state<ScaffoldState>(find.byType(Scaffold)).openDrawer();
    await tester.pumpAndSettle();
    expect(find.text('menu'), findsOneWidget);

    await systemBack(tester);

    expect(find.text('menu'), findsNothing);
    expect(find.text('tab 2'), findsOneWidget);
  });

  testWidgets('a screen pushed over the shell pops first', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: _Tabs()));
    tabs(tester).select(2);
    await tester.pump();
    Navigator.of(
      tester.element(find.byType(_Tabs)),
    ).push(MaterialPageRoute<void>(builder: (_) => const Text('detail')));
    await tester.pumpAndSettle();

    await systemBack(tester);

    expect(find.text('detail'), findsNothing);
    expect(find.text('tab 2'), findsOneWidget);
  });

  testWidgets('workspace shell: back walks tabs and uses the shell arrow', (
    tester,
  ) async {
    const destinations = [
      WorkspaceDestination(
        id: 'home',
        label: 'Ana Sayfa',
        icon: Icons.home_outlined,
      ),
      WorkspaceDestination(
        id: 'messages',
        label: 'Mesajlar',
        icon: Icons.chat_bubble_outline,
      ),
      WorkspaceDestination(
        id: 'account',
        label: 'Hesap',
        icon: Icons.person_outline,
      ),
    ];
    final exits = watchAppExit(tester);
    var index = 0;
    var nested = false;
    late StateSetter setShell;

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: StatefulBuilder(
            builder: (context, setState) {
              setShell = setState;
              return AdaptiveWorkspaceShell(
                workspace: WorkspaceKind.customer,
                destinations: destinations,
                selectedIndex: index,
                onDestinationSelected: (i) => setState(() => index = i),
                title: 'Test',
                showBack: nested,
                canPopNested: nested,
                onBack: () => setState(() => nested = false),
                body: const SizedBox.shrink(),
              );
            },
          ),
        ),
      ),
    );

    setShell(() => index = 1);
    await tester.pump();
    setShell(() => index = 2);
    await tester.pump();
    setShell(() => nested = true);
    await tester.pump();

    await systemBack(tester);
    expect(nested, isFalse);
    expect(index, 2);

    await systemBack(tester);
    expect(index, 1);
    await systemBack(tester);
    expect(index, 0);
    expect(exits, isEmpty);

    await systemBack(tester);
    expect(exits, hasLength(1));
  });
}
