import 'dart:async';

import 'package:cleanza/services/app_version_gate_service.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

/// Google Play, scripted: each `state()` call takes the next answer (the last
/// one repeats); a `Future` answer may hang, an `Exception` answer is thrown.
/// The flow answer works the same way.
class FakePlay implements PlayUpdateClient {
  FakePlay({required List<Object> states, Object? flow})
    : _states = List.of(states),
      _flow = flow ?? PlayUpdateFlowResult.cancelled;

  final List<Object> _states;
  final Object _flow;
  int stateCalls = 0;
  int flowRuns = 0;

  @override
  Future<PlayUpdateState> state() async {
    final answer =
        _states[stateCalls < _states.length ? stateCalls : _states.length - 1];
    stateCalls++;
    if (answer is Exception) throw answer;
    if (answer is Future<PlayUpdateState>) return answer;
    return answer as PlayUpdateState;
  }

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    flowRuns++;
    final flow = _flow;
    if (flow is Exception) throw flow;
    if (flow is Future<PlayUpdateFlowResult>) return flow;
    return flow as PlayUpdateFlowResult;
  }
}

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
    test(
      'güncelleme yoksa uygulama açılır, Play ekranı hiç başlamaz',
      () async {
        final play = FakePlay(states: [PlayUpdateState.none]);
        final result = await _decide(play);
        expect(result.status, AppVersionGateStatus.upToDate);
        expect(play.flowRuns, 0);
      },
    );

    test(
      'güncelleme var, kullanıcı Play ekranını kapattı: uygulama açılmaz',
      () async {
        final play = FakePlay(
          states: [PlayUpdateState.available],
          flow: PlayUpdateFlowResult.cancelled,
        );
        final result = await _decide(play);
        expect(play.flowRuns, 1);
        expect(result.status, AppVersionGateStatus.forceUpdate);
        expect(result.message, kDefaultForceUpdateMessage);
        expect(result.playStoreUrl, kDefaultPlayStoreUrl);
      },
    );

    test(
      'indirme başarısız oldu ya da akış hata verdi: uygulama açılmaz',
      () async {
        for (final flow in <Object>[
          PlayUpdateFlowResult.failed,
          Exception('IN_APP_UPDATE_FAILED'),
        ]) {
          final play = FakePlay(
            states: [PlayUpdateState.available],
            flow: flow,
          );
          final result = await _decide(play);
          expect(result.status, AppVersionGateStatus.forceUpdate);
        }
      },
    );

    test('yarıda kalmış güncelleme kaldığı yerden sürer', () async {
      final play = FakePlay(
        states: [PlayUpdateState.inProgress],
        flow: PlayUpdateFlowResult.cancelled,
      );
      final result = await _decide(play);
      expect(play.flowRuns, 1);
      expect(result.status, AppVersionGateStatus.forceUpdate);
    });

    test(
      'kabul edildi ve Play artık güncelleme göstermiyor: uygulama açılır',
      () async {
        final play = FakePlay(
          states: [PlayUpdateState.available, PlayUpdateState.none],
          flow: PlayUpdateFlowResult.accepted,
        );
        final result = await _decide(play);
        expect(result.status, AppVersionGateStatus.upToDate);
        expect(play.stateCalls, 2);
      },
    );

    test(
      'kabul edildi ama güncelleme hâlâ bekliyor: uygulama açılmaz',
      () async {
        final play = FakePlay(
          states: [PlayUpdateState.available],
          flow: PlayUpdateFlowResult.accepted,
        );
        expect((await _decide(play)).status, AppVersionGateStatus.forceUpdate);
      },
    );
  });

  group('Açılış kararı: bilinemeyen her durumda uygulama açılır', () {
    test(
      'Play hata verdi (Play\'den kurulmamış, Play hizmeti yok, internet yok)',
      () async {
        final play = FakePlay(states: [Exception('ERROR_APP_NOT_OWNED')]);
        final result = await _decide(play);
        expect(result.status, AppVersionGateStatus.upToDate);
        expect(play.flowRuns, 0);
      },
    );

    test('Play zamanında yanıt vermedi', () async {
      final never = Completer<PlayUpdateState>();
      final play = FakePlay(states: [never.future]);
      final result = await _decide(play);
      expect(result.status, AppVersionGateStatus.upToDate);
      expect(play.flowRuns, 0);
    });

    test('Play sorulamıyor (web, debug derleme, Android dışı)', () async {
      expect((await _decide(null)).status, AppVersionGateStatus.upToDate);
    });

    test('elle kilit okunamadı, Play de güncelleme göstermiyor', () async {
      final result = await AppVersionGateService.decide(
        manualGate: () async => throw Exception('offline'),
        play: FakePlay(states: [PlayUpdateState.none]),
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
      final play = FakePlay(states: [Exception('not from Play')]);
      final result = await _decide(play, manual: manualForce);
      expect(result.status, AppVersionGateStatus.forceUpdate);
      expect(result.message, 'Özel mesaj');
      expect(play.flowRuns, 0);
    });

    test('ikisi de güncelle diyorsa tek akış, tek ekran', () async {
      final play = FakePlay(
        states: [PlayUpdateState.available, PlayUpdateState.none],
        flow: PlayUpdateFlowResult.accepted,
      );
      final result = await _decide(play, manual: manualForce);
      expect(play.flowRuns, 1);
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
        FakePlay(states: [PlayUpdateState.available]),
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
          FakePlay(states: [PlayUpdateState.none]),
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

  group('Güncelleme ekranı düğmesi', () {
    Future<bool> retry(FakePlay? play) =>
        AppVersionGateService.retryInAppUpdate(
          play,
          timeout: const Duration(milliseconds: 50),
        );

    test('önce uygulama içi güncelleme denenir', () async {
      final play = FakePlay(
        states: [PlayUpdateState.available],
        flow: PlayUpdateFlowResult.cancelled,
      );
      expect(await retry(play), isTrue);
      expect(play.flowRuns, 1);
    });

    test(
      'Play güncelleme göstermiyor ya da sorulamıyor: Play sayfası açılır',
      () async {
        expect(await retry(FakePlay(states: [PlayUpdateState.none])), isFalse);
        expect(await retry(FakePlay(states: [Exception('no play')])), isFalse);
        expect(await retry(null), isFalse);
      },
    );

    test('uygulama içi güncelleme başarısız: Play sayfası açılır', () async {
      for (final flow in <Object>[
        PlayUpdateFlowResult.failed,
        Exception('boom'),
      ]) {
        final play = FakePlay(states: [PlayUpdateState.available], flow: flow);
        expect(await retry(play), isFalse);
      }
    });
  });

  group('Play ekranı hiç açılmazsa', () {
    FakePlay silent() =>
        FakePlay(states: [PlayUpdateState.available], flow: _never.future);

    test(
      'uygulama önde kalıyorsa beklemez, güncelleme ekranına düşer',
      () async {
        final result = await AppVersionGateService.decide(
          manualGate: () async => _open,
          play: silent(),
          showGrace: const Duration(milliseconds: 500),
          appInFront: () => true,
        );
        expect(result.status, AppVersionGateStatus.forceUpdate);

        final handled = await AppVersionGateService.retryInAppUpdate(
          silent(),
          showGrace: const Duration(milliseconds: 500),
          appInFront: () => true,
        );
        expect(handled, isFalse);
      },
    );

    test(
      'Play ekranı öndeyken (uygulama arkada) beklemeye devam eder',
      () async {
        var done = false;
        unawaited(
          AppVersionGateService.decide(
            manualGate: () async => _open,
            play: silent(),
            showGrace: const Duration(milliseconds: 500),
            appInFront: () => false,
          ).then((_) => done = true),
        );
        await Future<void>.delayed(const Duration(milliseconds: 1800));
        expect(done, isFalse);
      },
    );
  });

  test('iPhone: Android derleme numarasına bağlı elle kilit uygulanmaz', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);
    final result = await AppVersionGateService.readManualGate();
    expect(result.status, AppVersionGateStatus.upToDate);
  });
}
