import 'dart:async';

import 'package:cleanza/services/app_version_gate_service.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

/// Google Play, scripted: a `Future` answer may hang, an `Exception` answer is
/// thrown. The flow answer works the same way.
class FakePlay implements PlayUpdateClient {
  FakePlay({required this.answer, this.flow = PlayUpdateFlowResult.cancelled});

  final Object answer;
  final Object flow;
  int started = 0;

  @override
  Future<PlayUpdateInfo> info() async {
    final given = answer;
    if (given is Exception) throw given;
    if (given is Future<PlayUpdateInfo>) return given;
    return given as PlayUpdateInfo;
  }

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    started++;
    final given = flow;
    if (given is Exception) throw given;
    if (given is Future<PlayUpdateFlowResult>) return given;
    return given as PlayUpdateFlowResult;
  }

  @override
  Future<PlayUpdateFlowResult> download() async {
    started++;
    return PlayUpdateFlowResult.accepted;
  }

  @override
  Future<void> install() async => started++;

  @override
  Stream<PlayUpdateProgress> progress() => const Stream.empty();
}

const _available = PlayUpdateInfo(PlayUpdateState.available, buildNumber: 62);

const _open = AppVersionGateResult(status: AppVersionGateStatus.upToDate);
final _never = Completer<PlayUpdateFlowResult>();

Future<AppVersionGateResult> _decide(
  PlayUpdateClient? play, {
  AppVersionGateResult manual = _open,
}) {
  return AppVersionGateService.decide(
    manualGate: () async => manual,
    play: play,
    timeout: const Duration(milliseconds: 50),
  );
}

void main() {
  group('Açılış kararı: Google Play', () {
    test('güncelleme yoksa uygulama açılır', () async {
      final result = await _decide(FakePlay(answer: PlayUpdateInfo.none));
      expect(result.status, AppVersionGateStatus.upToDate);
    });

    test('güncelleme bekliyor ya da yarıda kalmış: uygulama açılmaz, indirme '
        'kullanıcı dokunmadan başlamaz', () async {
      for (final state in [
        PlayUpdateState.available,
        PlayUpdateState.inProgress,
      ]) {
        final play = FakePlay(answer: PlayUpdateInfo(state));
        final result = await _decide(play);
        expect(result.status, AppVersionGateStatus.forceUpdate);
        expect(result.message, kDefaultForceUpdateMessage);
        expect(result.playStoreUrl, kDefaultPlayStoreUrl);
        expect(play.started, 0);
      }
    });
  });

  group('Sürüm adı ve notları', () {
    AppVersionGateResult gate(Object build) =>
        AppVersionGateService.manualGateFrom({
          'releaseBuildNumber': build,
          'releaseVersionName': ' 1.0.19 ',
          'releaseNotes': 'Yenilikler',
        }, 61);

    test('Play\'deki derlemeyi anlatıyorsa gösterilir', () async {
      final result = await _decide(
        FakePlay(answer: _available),
        manual: gate('62'),
      );
      expect(result.release?.versionName, '1.0.19');
      expect(result.release?.notes, 'Yenilikler');
    });

    test('başka bir derlemeyi anlatıyorsa gösterilmez', () async {
      final result = await _decide(
        FakePlay(answer: _available),
        manual: gate(63),
      );
      expect(result.status, AppVersionGateStatus.forceUpdate);
      expect(result.release, isNull);
    });

    test('telefondaki sürümün notları yeni sürüm diye çıkmaz', () {
      expect(gate(61).release, isNull);
      expect(gate(61).status, AppVersionGateStatus.upToDate);
    });
  });

  test('Google\'ın durum numaraları ve yüzde', () {
    expect([0, 1, 2, 11, 3, 5, 6].map(InAppUpdatePlayClient.stageOf), [
      PlayUpdateStage.idle,
      PlayUpdateStage.waiting,
      PlayUpdateStage.downloading,
      PlayUpdateStage.downloaded,
      PlayUpdateStage.installing,
      PlayUpdateStage.failed,
      PlayUpdateStage.failed,
    ]);
    const stage = PlayUpdateStage.downloading;
    expect(const PlayUpdateProgress(stage).fraction, isNull);
    expect(
      const PlayUpdateProgress(stage, downloaded: 34, total: 100).fraction,
      0.34,
    );
  });

  group('Açılış kararı: bilinemeyen her durumda uygulama açılır', () {
    test(
      'Play hata verdi (Play\'den kurulmamış, Play hizmeti yok, internet yok)',
      () async {
        final play = FakePlay(answer: Exception('ERROR_APP_NOT_OWNED'));
        final result = await _decide(play);
        expect(result.status, AppVersionGateStatus.upToDate);
        expect(play.started, 0);
      },
    );

    test('Play zamanında yanıt vermedi', () async {
      final never = Completer<PlayUpdateInfo>();
      final play = FakePlay(answer: never.future);
      final result = await _decide(play);
      expect(result.status, AppVersionGateStatus.upToDate);
      expect(play.started, 0);
    });

    test('Play sorulamıyor (web, debug derleme, Android dışı)', () async {
      expect((await _decide(null)).status, AppVersionGateStatus.upToDate);
    });

    test('elle kilit okunamadı, Play de güncelleme göstermiyor', () async {
      final result = await AppVersionGateService.decide(
        manualGate: () async => throw Exception('offline'),
        play: FakePlay(answer: PlayUpdateInfo.none),
      );
      expect(result.status, AppVersionGateStatus.upToDate);
    });
  });

  group('Açılış kararı: elle kilit aynen durur', () {
    final manualForce = AppVersionGateService.manualGateFrom({
      'minBuildNumber': 60,
      'updateMessage': 'Özel mesaj',
    }, 51);

    test('Play bir şey demese de minBuildNumber altı açılmaz', () async {
      final play = FakePlay(answer: Exception('not from Play'));
      final result = await _decide(play, manual: manualForce);
      expect(result.status, AppVersionGateStatus.forceUpdate);
      expect(result.message, 'Özel mesaj');
      expect(play.started, 0);
    });

    test('ikisi de güncelle diyorsa belgedeki mesaj kalır', () async {
      final result = await _decide(
        FakePlay(answer: _available),
        manual: manualForce,
      );
      expect(result.status, AppVersionGateStatus.forceUpdate);
      expect(result.message, 'Özel mesaj');
    });

    test('Play kapattığında belgedeki mesaj ve bağlantı kullanılır', () async {
      final manual = AppVersionGateService.manualGateFrom({
        'minBuildNumber': 35,
        'updateMessage': ' Özel mesaj ',
        'playStoreUrl': 'https://example.com/play',
      }, 51);
      expect(manual.status, AppVersionGateStatus.upToDate);
      final result = await _decide(
        FakePlay(answer: _available),
        manual: manual,
      );
      expect(result.status, AppVersionGateStatus.forceUpdate);
      expect(result.message, 'Özel mesaj');
      expect(result.playStoreUrl, 'https://example.com/play');
    });

    test(
      'hatırlatma (latestBuildNumber) Play güncelleme göstermezse geçer',
      () async {
        final soft = AppVersionGateService.manualGateFrom({
          'latestBuildNumber': '52',
        }, 51);
        final result = await _decide(
          FakePlay(answer: PlayUpdateInfo.none),
          manual: soft,
        );
        expect(result.status, AppVersionGateStatus.softUpdate);
        expect(result.message, 'Yeni bir Cleanza güncellemesi mevcut.');
      },
    );

    test('kural: sayı ya da metin, eşik altı kapalı, eşik ve üstü açık', () {
      AppVersionGateStatus at(Map<String, dynamic>? data, int build) =>
          AppVersionGateService.manualGateFrom(data, build).status;
      expect(at(null, 1), AppVersionGateStatus.upToDate);
      expect(at({'minBuildNumber': 35}, 34), AppVersionGateStatus.forceUpdate);
      expect(
        at({'minBuildNumber': ' 35 '}, 34),
        AppVersionGateStatus.forceUpdate,
      );
      expect(at({'minBuildNumber': 35}, 35), AppVersionGateStatus.upToDate);
      expect(at({'minBuildNumber': 'x'}, 1), AppVersionGateStatus.upToDate);
      final forced = AppVersionGateService.manualGateFrom({
        'minBuildNumber': 35,
      }, 34);
      expect(forced.message, kDefaultForceUpdateMessage);
      expect(forced.playStoreUrl, kDefaultPlayStoreUrl);
    });
  });

  group('Öne gelince yeniden bakma', () {
    final now = DateTime(2026, 12, 11, 18);
    bool due({Duration? sinceCheck, Duration? away}) =>
        AppVersionGateService.resumeCheckDue(
          now: now,
          lastCheckAt: sinceCheck == null ? null : now.subtract(sinceCheck),
          pausedAt: away == null ? null : now.subtract(away),
        );

    test('son kontrolden 6 saat geçmeden bakılmaz', () {
      expect(
        due(
          sinceCheck: const Duration(hours: 5, minutes: 59),
          away: const Duration(hours: 5),
        ),
        isFalse,
      );
    });

    test('6 saat geçti ve uygulama gerçekten bırakıldıysa bakılır', () {
      expect(
        due(
          sinceCheck: const Duration(hours: 6),
          away: const Duration(minutes: 10),
        ),
        isTrue,
      );
    });

    test('ödeme, banka ya da SMS için kısa çıkışta bakılmaz', () {
      expect(
        due(
          sinceCheck: const Duration(hours: 30),
          away: const Duration(minutes: 9),
        ),
        isFalse,
      );
    });

    test(
      'açılış kontrolü yapılmadıysa ya da arka plana geçilmediyse bakılmaz',
      () {
        expect(due(away: const Duration(hours: 1)), isFalse);
        expect(due(sinceCheck: const Duration(hours: 7)), isFalse);
      },
    );
  });

  group('Play\'in kendi tam ekranı', () {
    Future<PlayUpdateFlowResult> run(Object flow, {bool inFront = false}) =>
        AppVersionGateService.runFullScreenUpdate(
          FakePlay(answer: _available, flow: flow),
          showGrace: const Duration(milliseconds: 500),
          appInFront: () => inFront,
        );

    test('sonucu olduğu gibi döner, hata başarısız sayılır', () async {
      expect(
        await run(PlayUpdateFlowResult.cancelled),
        PlayUpdateFlowResult.cancelled,
      );
      expect(await run(Exception('boom')), PlayUpdateFlowResult.failed);
    });

    test('hiç açılmazsa beklemez, öndeyse bekler', () async {
      expect(
        await run(_never.future, inFront: true),
        PlayUpdateFlowResult.failed,
      );
      var done = false;
      unawaited(run(_never.future).then((_) => done = true));
      await Future<void>.delayed(const Duration(milliseconds: 1300));
      expect(done, isFalse);
    });
  });

  test(
    'iPhone: Android derleme numarasına bağlı elle kilit uygulanmaz',
    () async {
      debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      final result = await AppVersionGateService.readManualGate();
      expect(result.status, AppVersionGateStatus.upToDate);
    },
  );
}
