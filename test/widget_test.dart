import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/main.dart'; // CleanzaApp sınıfını buradan alıyoruz

void main() {
  testWidgets('Uygulama baslatma testi', (WidgetTester tester) async {
    // Hatayı çözen kısım burası: const MyApp() yerine const CleanzaApp() yazdık.
    await tester.pumpWidget(const CleanzaApp());

    // Uygulamanın başarıyla render edildiğini doğrulamak için basit bir kontrol:
    // Ekranda CleanzaApp widget'ının var olduğunu teyit ediyoruz.
    expect(find.byType(CleanzaApp), findsOneWidget);
  });
}