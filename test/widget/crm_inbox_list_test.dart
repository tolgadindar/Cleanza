import 'package:cleanza/screens/crm/crm_inbox.dart';
import 'package:cleanza/screens/crm/crm_inbox_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

final _now = DateTime(2026, 12, 21, 12);

final _items = crmInboxSorted([
  CrmInboxItem(
    kind: CrmInboxKind.customerLead,
    id: 'lead',
    title: 'Ayşe Yılmaz',
    detail: 'Avize montajı',
    phone: '0500 000 00 00',
    createdAt: _now.subtract(const Duration(minutes: 5)),
  ),
  CrmInboxItem(
    kind: CrmInboxKind.providerLead,
    id: 'usta',
    title: 'Mehmet Usta',
    detail: 'Elektrik',
    createdAt: _now.subtract(const Duration(hours: 3)),
  ),
  CrmInboxItem(
    kind: CrmInboxKind.phoneCall,
    id: 'call',
    title: 'Usta Başvurusu',
    detail: 'Yeni',
    createdAt: _now.subtract(const Duration(days: 2)),
  ),
]);

Widget _host({
  List<CrmInboxItem>? items,
  ValueChanged<CrmInboxItem>? onOpen,
  List<String> failed = const [],
}) => MaterialApp(
  home: Scaffold(
    body: CrmInboxList(
      items: items ?? _items,
      onOpen: onOpen ?? (_) {},
      failedSources: failed,
      now: _now,
    ),
  ),
);

void main() {
  testWidgets('lists every record newest first with who, what and when', (
    tester,
  ) async {
    await tester.pumpWidget(_host());
    expect(find.text('Tümü (3)'), findsOneWidget);
    expect(find.text('Müşteri (1)'), findsOneWidget);
    expect(find.text('Usta ve Satıcı (1)'), findsOneWidget);
    expect(find.text('Telefon (1)'), findsOneWidget);
    expect(find.text('Destek (0)'), findsOneWidget);
    expect(find.text('Müşteri talebi · Avize montajı'), findsOneWidget);
    expect(find.text('0500 000 00 00'), findsOneWidget);
    expect(find.text('5 dk önce'), findsOneWidget);
    expect(find.text('3 saat önce'), findsOneWidget);
    expect(find.text('2 gün önce'), findsOneWidget);
    final first = tester.getTopLeft(find.text('Ayşe Yılmaz')).dy;
    final second = tester.getTopLeft(find.text('Mehmet Usta')).dy;
    final third = tester.getTopLeft(find.text('Usta Başvurusu')).dy;
    expect(first, lessThan(second));
    expect(second, lessThan(third));
  });

  testWidgets('a chip narrows the list; a row reports the tap', (tester) async {
    CrmInboxItem? opened;
    await tester.pumpWidget(_host(onOpen: (item) => opened = item));
    await tester.tap(find.text('Telefon (1)'));
    await tester.pumpAndSettle();
    expect(find.text('Ayşe Yılmaz'), findsNothing);
    expect(find.text('Usta Başvurusu'), findsOneWidget);
    await tester.tap(find.text('Usta Başvurusu'));
    expect(opened?.id, 'call');
  });

  testWidgets('an empty inbox says so, and a failed source is named', (
    tester,
  ) async {
    await tester.pumpWidget(
      _host(items: const [], failed: const ['Destek kayıtları']),
    );
    expect(find.text('Bekleyen yeni kayıt yok.'), findsOneWidget);
    expect(find.byKey(const ValueKey('crm-inbox-failed')), findsOneWidget);
    expect(find.textContaining('Destek kayıtları'), findsOneWidget);
  });
}
