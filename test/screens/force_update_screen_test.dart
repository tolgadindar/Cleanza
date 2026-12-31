import 'dart:async';

import 'package:cleanza/screens/force_update_screen.dart';
import 'package:cleanza/services/app_version_gate_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

class _Play implements PlayUpdateClient {
  _Play({
    this.answer = const PlayUpdateInfo(
      PlayUpdateState.available,
      buildNumber: 62,
      canDownloadInApp: true,
    ),
    this.fullScreen = PlayUpdateFlowResult.cancelled,
  });

  PlayUpdateInfo answer;
  final PlayUpdateFlowResult fullScreen;
  final news = StreamController<PlayUpdateProgress>.broadcast();
  Completer<PlayUpdateFlowResult> consent = Completer();
  int downloads = 0;
  int installs = 0;
  int fullScreens = 0;

  @override
  Future<PlayUpdateInfo> info() async => answer;

  @override
  Future<PlayUpdateFlowResult> download() {
    downloads++;
    return consent.future;
  }

  @override
  Stream<PlayUpdateProgress> progress() => news.stream;

  @override
  Future<void> install() {
    installs++;
    return Completer<void>().future; // Play restarts the app.
  }

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    fullScreens++;
    return fullScreen;
  }
}

const _release = AppReleaseInfo(
  buildNumber: 62,
  versionName: '1.0.19',
  notes: 'Ustalar artık 81 ilden kayıt olabiliyor.',
);

void main() {
  Future<List<Uri>> pump(
    WidgetTester tester,
    PlayUpdateClient? play, {
    AppReleaseInfo? release = _release,
  }) async {
    final opened = <Uri>[];
    await tester.pumpWidget(
      ForceUpdateScreen(
        message: kDefaultForceUpdateMessage,
        playStoreUrl: kDefaultPlayStoreUrl,
        playClient: play,
        release: release,
        installedVersion: () async => '1.0.18',
        openPlayPage: (url) async => opened.add(url),
      ),
    );
    await tester.pump();
    await tester.pump();
    return opened;
  }

  Future<void> say(
    WidgetTester tester,
    _Play play,
    PlayUpdateStage stage, [
    int downloaded = 0,
  ]) async {
    play.news.add(
      PlayUpdateProgress(stage, downloaded: downloaded, total: 100),
    );
    await tester.pump();
    await tester.pump();
  }

  Future<void> tapUpdate(WidgetTester tester) async {
    await tester.ensureVisible(find.byType(FilledButton));
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    await tester.pump();
  }

  bool buttonEnabled(WidgetTester tester) =>
      tester.widget<FilledButton>(find.byType(FilledButton)).onPressed != null;

  testWidgets('kart: mevcut ve yeni sürüm, notlar, düğme', (tester) async {
    await pump(tester, _Play());
    expect(find.text('Yeni güncelleme hazır'), findsOneWidget);
    expect(find.text(kDefaultForceUpdateMessage), findsOneWidget);
    expect(find.text('1.0.18'), findsOneWidget);
    expect(find.text('1.0.19'), findsOneWidget);
    expect(find.text('Sürüm notları'), findsOneWidget);
    expect(find.text(_release.notes!), findsOneWidget);
    expect(find.text('Güncelle'), findsOneWidget);
  });

  testWidgets('sürüm bilgisi yazılmamışsa not kutusu hiç çıkmaz', (
    tester,
  ) async {
    await pump(tester, _Play(), release: null);
    expect(find.text('Son sürüm'), findsOneWidget);
    expect(find.text('Sürüm notları'), findsNothing);
  });

  testWidgets('indirme yüzdesi, sonra kendiliğinden tek kurulum', (
    tester,
  ) async {
    final play = _Play();
    final opened = await pump(tester, play);
    await tapUpdate(tester);
    expect(play.downloads, 1);
    expect(find.text('Güncelleniyor'), findsOneWidget);
    expect(buttonEnabled(tester), isFalse);

    await say(tester, play, PlayUpdateStage.waiting);
    expect(find.text('Güncelleme indiriliyor'), findsOneWidget);
    expect(find.text('İndirme başlıyor'), findsOneWidget);

    await say(tester, play, PlayUpdateStage.downloading, 34);
    expect(find.text('%34 indirildi'), findsOneWidget);
    // Geç gelen eski bilgi çubuğu geri almaz.
    await say(tester, play, PlayUpdateStage.downloading, 20);
    expect(find.text('%34 indirildi'), findsOneWidget);

    await say(tester, play, PlayUpdateStage.downloaded);
    play.consent.complete(PlayUpdateFlowResult.accepted);
    await tester.pump();
    await tester.pump();
    expect(find.text('Güncelleme kuruluyor'), findsOneWidget);
    expect(play.installs, 1);
    expect(opened, isEmpty);
  });

  testWidgets('kullanıcı Google onayında vazgeçti: kart başa döner', (
    tester,
  ) async {
    final play = _Play();
    final opened = await pump(tester, play);
    await tapUpdate(tester);
    play.consent.complete(PlayUpdateFlowResult.cancelled);
    await tester.pump();
    await tester.pump();
    expect(find.text('Güncelle'), findsOneWidget);
    expect(buttonEnabled(tester), isTrue);
    expect(opened, isEmpty);
  });

  testWidgets('indirme koptu: tekrar denenir, Play sayfası da açılabilir', (
    tester,
  ) async {
    final play = _Play();
    final opened = await pump(tester, play);
    await tapUpdate(tester);
    await say(tester, play, PlayUpdateStage.downloading, 60);
    await say(tester, play, PlayUpdateStage.failed);
    play.consent.completeError(Exception('Error during installation'));
    await tester.pump();
    await tester.pump();
    expect(find.text('Güncelleme tamamlanamadı'), findsOneWidget);
    await tester.tap(find.text('Google Play\'de aç'));
    expect(opened, [Uri.parse(kDefaultPlayStoreUrl)]);

    play.consent = Completer();
    expect(find.text('Tekrar dene'), findsOneWidget);
    await tapUpdate(tester);
    expect(play.downloads, 2);
    await say(tester, play, PlayUpdateStage.downloading, 10);
    expect(find.text('%10 indirildi'), findsOneWidget);
  });

  testWidgets('uygulama kapanıp açıldı, indirme sürüyor: yüzde devam eder', (
    tester,
  ) async {
    final play = _Play(
      answer: const PlayUpdateInfo(
        PlayUpdateState.inProgress,
        stage: PlayUpdateStage.downloading,
      ),
    );
    await pump(tester, play);
    await say(tester, play, PlayUpdateStage.downloading, 71);
    expect(find.text('%71 indirildi'), findsOneWidget);
    expect(play.downloads, 0);
    await say(tester, play, PlayUpdateStage.downloaded);
    expect(play.installs, 1);
  });

  testWidgets('önceden inmiş güncelleme dokununca kurulur', (tester) async {
    final play = _Play(
      answer: const PlayUpdateInfo(
        PlayUpdateState.inProgress,
        stage: PlayUpdateStage.downloaded,
      ),
    );
    await pump(tester, play);
    expect(find.text('Güncelleme indirildi'), findsOneWidget);
    expect(play.installs, 0);
    await tapUpdate(tester);
    expect(play.installs, 1);
    expect(play.downloads, 0);
  });

  testWidgets('indirmeden 30 saniye haber yoksa Play sayfası önerilir', (
    tester,
  ) async {
    final play = _Play();
    await pump(tester, play);
    await tapUpdate(tester);
    await say(tester, play, PlayUpdateStage.downloading, 5);
    await tester.pump(const Duration(seconds: 29));
    expect(find.text('Google Play\'de aç'), findsNothing);
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('Google Play\'de aç'), findsOneWidget);
    await say(tester, play, PlayUpdateStage.downloading, 9);
    expect(find.text('Google Play\'de aç'), findsNothing);
  });

  testWidgets('kart içinde indirilemiyorsa Play\'in tam ekranı çalışır', (
    tester,
  ) async {
    final play = _Play(answer: const PlayUpdateInfo(PlayUpdateState.available));
    final opened = await pump(tester, play);
    await tapUpdate(tester);
    await tester.pump();
    expect(play.downloads, 0);
    expect(play.fullScreens, 1);
    expect(opened, isEmpty);
  });

  testWidgets('hiçbir uygulama içi yol yoksa Play sayfası açılır', (
    tester,
  ) async {
    final play = _Play(
      answer: const PlayUpdateInfo(PlayUpdateState.available),
      fullScreen: PlayUpdateFlowResult.failed,
    );
    final opened = await pump(tester, play);
    await tapUpdate(tester);
    await tester.pump();
    expect(play.fullScreens, 1);
    expect(opened, [Uri.parse(kDefaultPlayStoreUrl)]);
  });

  testWidgets('Play sorulamıyorsa düğme doğrudan Play sayfasını açar', (
    tester,
  ) async {
    final opened = await pump(tester, null);
    await tester.tap(find.text('Google Play\'de Güncelle'));
    await tester.pump();
    await tester.pump();
    expect(opened, [Uri.parse(kDefaultPlayStoreUrl)]);
  });

  testWidgets('küçük ekran ve büyük yazıda taşma yok', (tester) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    final play = _Play();
    await pump(tester, play);
    await tapUpdate(tester);
    await say(tester, play, PlayUpdateStage.downloading, 34);
    expect(tester.takeException(), isNull);
  });
}
