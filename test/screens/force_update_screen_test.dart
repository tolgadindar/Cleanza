import 'package:cleanza/screens/force_update_screen.dart';
import 'package:cleanza/services/app_version_gate_service.dart';
import 'package:flutter_test/flutter_test.dart';

class _Play implements PlayUpdateClient {
  _Play(this.current, this.flow);

  final PlayUpdateState current;
  final PlayUpdateFlowResult flow;
  int flowRuns = 0;

  @override
  Future<PlayUpdateState> state() async => current;

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    flowRuns++;
    return flow;
  }
}

void main() {
  Future<List<Uri>> pump(WidgetTester tester, PlayUpdateClient? play) async {
    final opened = <Uri>[];
    await tester.pumpWidget(
      ForceUpdateScreen(
        message: kDefaultForceUpdateMessage,
        playStoreUrl: kDefaultPlayStoreUrl,
        playClient: play,
        openPlayPage: (url) async => opened.add(url),
      ),
    );
    return opened;
  }

  testWidgets('metinler aynı: başlık, mesaj ve düğme', (tester) async {
    await pump(tester, null);
    expect(find.text('Güncelleme Gerekli'), findsOneWidget);
    expect(find.text(kDefaultForceUpdateMessage), findsOneWidget);
    expect(find.text('Google Play\'de Güncelle'), findsOneWidget);
  });

  testWidgets('düğme önce uygulama içi güncellemeyi dener', (tester) async {
    final play = _Play(
      PlayUpdateState.available,
      PlayUpdateFlowResult.cancelled,
    );
    final opened = await pump(tester, play);
    await tester.tap(find.text('Google Play\'de Güncelle'));
    await tester.pumpAndSettle();
    expect(play.flowRuns, 1);
    expect(opened, isEmpty);
  });

  testWidgets('uygulama içi güncelleme olmazsa Play sayfası açılır', (
    tester,
  ) async {
    final failing = _Play(
      PlayUpdateState.available,
      PlayUpdateFlowResult.failed,
    );
    final opened = await pump(tester, failing);
    await tester.tap(find.text('Google Play\'de Güncelle'));
    await tester.pumpAndSettle();
    expect(failing.flowRuns, 1);
    expect(opened, [Uri.parse(kDefaultPlayStoreUrl)]);
  });

  testWidgets('Play sorulamıyorsa düğme doğrudan Play sayfasını açar', (
    tester,
  ) async {
    final opened = await pump(tester, null);
    await tester.tap(find.text('Google Play\'de Güncelle'));
    await tester.pumpAndSettle();
    expect(opened, [Uri.parse(kDefaultPlayStoreUrl)]);
  });
}
