import 'package:cleanza/screens/crm/widgets/crm_name_cleanup_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('shows the preview, applies without the unticked, can undo', (
    tester,
  ) async {
    final calls = <String>[];
    Future<Map<String, dynamic>> call(
      String action, {
      String? token,
      String? runId,
      List<String> skip = const [],
    }) async {
      calls.add('$action ${token ?? runId ?? ''} ${skip.join(',')}'.trim());
      if (action == 'apply') return {'changed': 1};
      if (action == 'undo') return {'undone': 1};
      return {
        'token': 't1',
        'undoRunId': calls.length > 1 ? 'r1' : null,
        'changes': [
          for (final id in ['a', 'b'])
            {
              'key': 'users/$id',
              'kind': 'provider',
              'before': {'displayName': 'usta $id', 'fullName': 'usta $id'},
              'after': {'displayName': 'Usta $id', 'fullName': 'Usta $id'},
              'guessed': false,
            },
        ],
        'doubtful': [
          {
            'uid': 'p',
            'kind': 'provider',
            'name': 'P P',
            'problem': 'not_a_name',
            'phone': '',
          },
        ],
      };
    }

    await tester.pumpWidget(MaterialApp(home: NameCleanupDialog(call: call)));
    await tester.pumpAndSettle();
    expect(find.text('Usta a'), findsOneWidget);
    expect(find.text('P P'), findsOneWidget);
    expect(find.text('Son düzeltmeyi geri al'), findsNothing);

    await tester.tap(find.byKey(const ValueKey('name_change_users/b')));
    await tester.pump();
    await tester.tap(find.text('1 kaydı düzelt'));
    await tester.pumpAndSettle();
    expect(calls, contains('apply t1 users/b'));
    expect(find.text('1 kayıt düzeltildi.'), findsOneWidget);

    await tester.tap(find.text('Son düzeltmeyi geri al'));
    await tester.pumpAndSettle();
    expect(calls, contains('undo r1'));
  });
}
