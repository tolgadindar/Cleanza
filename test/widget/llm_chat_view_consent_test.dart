import 'package:cleanza/widgets/assistant/ai_chat_consent.dart';
import 'package:cleanza/widgets/assistant/llm_chat_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late List<String> sent;

  Future<void> pumpChat(
    WidgetTester tester, {
    required bool requires,
    bool embedded = false,
  }) async {
    sent = [];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: LlmChatView(
            key: UniqueKey(),
            embedded: embedded,
            greeting: 'Merhaba',
            requiresAiConsent: requires,
            onHumanSupport: () {},
            sendMessage: ({required message, conversationId}) async {
              sent.add(message);
              return {'conversationId': 'c1', 'reply': 'Tamam'};
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('no message box before the visitor agrees', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await pumpChat(tester, requires: true);

    expect(find.byType(AiChatConsentCard), findsOneWidget);
    expect(find.textContaining('Anthropic'), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('İnsan Destek'), findsOneWidget);
    expect(sent, isEmpty);
  });

  testWidgets('agreeing opens the chat and is remembered', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await pumpChat(tester, requires: true);

    await tester.tap(find.text(AiChatConsentCard.acceptLabel));
    await tester.pumpAndSettle();
    expect(find.byType(AiChatConsentCard), findsNothing);

    await tester.enterText(find.byType(TextField), 'priz bozuk');
    await tester.pump();
    await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
    await tester.pumpAndSettle();
    expect(sent, ['priz bozuk']);
    expect(find.text('Tamam'), findsOneWidget);

    await pumpChat(tester, requires: true);
    expect(find.byType(AiChatConsentCard), findsNothing);
    expect(find.byType(TextField), findsOneWidget);
  });

  testWidgets('staff chat is not asked', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await pumpChat(tester, requires: false);

    expect(find.byType(AiChatConsentCard), findsNothing);
    expect(find.byType(TextField), findsOneWidget);
  });

  testWidgets('the consent card fits the sheet on a small phone', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({});
    await pumpChat(tester, requires: true, embedded: true);
    expect(tester.takeException(), isNull);
    expect(find.byType(AiChatConsentCard), findsOneWidget);
  });
}
