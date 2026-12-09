import 'package:cleanza/widgets/common/linkified_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('LinkifiedText.splitLinks', () {
    test('bare domain/path from a CRM Toplu Mesaj body becomes an https link, sentence dot trimmed', () {
      final parts = LinkifiedText.splitLinks(
        "Usta uygulaması → Ürünlerim. Eğitim: instagram.com/reel/DgshhTAiUkk.",
      );
      final links = parts.where((p) => p.url != null).toList();
      expect(links, hasLength(1));
      expect(links.single.text, 'instagram.com/reel/DgshhTAiUkk');
      expect(links.single.url.toString(), 'https://instagram.com/reel/DgshhTAiUkk');
      expect(parts.last.text, '.');
      expect(parts.map((p) => p.text).join(), endsWith('DgshhTAiUkk.'));
    });

    test('explicit https and www links keep their scheme/host', () {
      final links = LinkifiedText.splitLinks(
        'Bak: https://cleanza.com.tr/go/usta ve www.cleanza.com.tr',
      ).where((p) => p.url != null).toList();
      expect(links.map((l) => l.url.toString()), [
        'https://cleanza.com.tr/go/usta',
        'https://www.cleanza.com.tr',
      ]);
    });

    test("ordinary Turkish text (apostrophes, arrows, '87 sn'lik') has no links", () {
      const body =
          "Cleanza'da artık ürün satabilirsin. Usta uygulaması → Ürünlerim → Ürün ekle. 87 sn'lik eğitim";
      final parts = LinkifiedText.splitLinks(body);
      expect(parts.where((p) => p.url != null), isEmpty);
      expect(parts.map((p) => p.text).join(), body);
    });
  });

  testWidgets('renders plain Text when there is no link, rich text when there is one', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(
        body: Column(children: [
          LinkifiedText('Sadece metin'),
          LinkifiedText('Eğitim: instagram.com/reel/X'),
        ]),
      ),
    ));
    expect(find.text('Sadece metin'), findsOneWidget);
    expect(find.textContaining('instagram.com/reel/X', findRichText: true), findsOneWidget);
  });
}
