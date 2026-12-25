import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:in_app_update/in_app_update.dart';
import 'package:package_info_plus/package_info_plus.dart';

enum AppVersionGateStatus { upToDate, softUpdate, forceUpdate }

const kDefaultPlayStoreUrl =
    'https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza&hl=tr';
const kDefaultForceUpdateMessage =
    'Cleanza\'yı kullanmaya devam etmek için uygulamayı güncellemeniz gerekiyor.';

class AppVersionGateResult {
  const AppVersionGateResult({
    required this.status,
    this.message,
    this.playStoreUrl,
    this.customMessage,
  });

  final AppVersionGateStatus status;
  final String? message;
  final String? playStoreUrl;

  /// `system_settings/appVersionGate.updateMessage`, when staff set one.
  final String? customMessage;

  /// The same gate, closed: what the update screen shows when Google Play has
  /// an update that was not installed.
  AppVersionGateResult forced() => AppVersionGateResult(
    status: AppVersionGateStatus.forceUpdate,
    message: customMessage ?? kDefaultForceUpdateMessage,
    playStoreUrl: playStoreUrl ?? kDefaultPlayStoreUrl,
    customMessage: customMessage,
  );
}

/// What Google Play says about an update for this install.
enum PlayUpdateState { none, available, inProgress }

/// How Play's full-screen ("immediate") update ended, when control came back
/// to the app at all — a finished install restarts the app instead.
enum PlayUpdateFlowResult { accepted, cancelled, failed }

/// The only door to Google Play In-App Updates. Both calls may throw (app not
/// installed from Play, no Play services, no network); callers go through
/// [AppVersionGateService], which never lets that block the app.
abstract class PlayUpdateClient {
  Future<PlayUpdateState> state();

  /// Runs Play's full-screen update. [state] is asked first, every time: Play
  /// starts one update per answer.
  Future<PlayUpdateFlowResult> runImmediateFlow();
}

/// Google Play through the `in_app_update` plugin (Android only).
class InAppUpdatePlayClient implements PlayUpdateClient {
  bool _canStart = false;

  @override
  Future<PlayUpdateState> state() async {
    _canStart = false;
    final info = await InAppUpdate.checkForUpdate();
    switch (info.updateAvailability) {
      case UpdateAvailability.updateAvailable:
        _canStart = info.immediateUpdateAllowed;
        return PlayUpdateState.available;
      case UpdateAvailability.developerTriggeredUpdateInProgress:
        _canStart = true;
        return PlayUpdateState.inProgress;
      case UpdateAvailability.updateNotAvailable:
      case UpdateAvailability.unknown:
        return PlayUpdateState.none;
    }
  }

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    // When Play does not allow the full-screen update it opens nothing, and
    // the plugin would never answer.
    if (!_canStart) return PlayUpdateFlowResult.failed;
    _canStart = false;
    switch (await InAppUpdate.performImmediateUpdate()) {
      case AppUpdateResult.success:
        return PlayUpdateFlowResult.accepted;
      case AppUpdateResult.userDeniedUpdate:
        return PlayUpdateFlowResult.cancelled;
      case AppUpdateResult.inAppUpdateFailed:
        return PlayUpdateFlowResult.failed;
    }
  }
}

// Firebase Console'da "number" tipini seçmek bazı tarayıcılarda kafa
// karıştırıyor — admin bu alanları "string" olarak ("22" gibi) girse de
// gate çalışsın diye hem number hem string kabul ediliyor.
int _toInt(Object? value) {
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? 0;
  return 0;
}

/// Single owner of "may this Android build run?". Two locks, one screen:
///
/// 1. Google Play: if Play has an update for this device, its full-screen
///    update runs; the app opens only once it is installed. Nobody has to
///    type a number for this.
/// 2. The manual lock `system_settings/appVersionGate` (public read,
///    staff-only write — see firestore.rules): `minBuildNumber` blocks,
///    `latestBuildNumber` only nudges. Kept for emergencies and for builds
///    older than the Play check.
///
/// Fails open everywhere it cannot know: not installed from Play, no Play
/// services, offline, an error or a slow answer all let the app start.
/// Android-only; web always serves the latest build on reload.
class AppVersionGateService {
  /// How long Play may take to say whether an update exists.
  static const playTimeout = Duration(seconds: 4);

  /// A running app asks again when it comes back to the foreground, but only
  /// this long after the last check...
  static const resumeCheckInterval = Duration(hours: 6);

  /// ...and only after it was really left for a while, so a round trip to the
  /// bank, the payment page or the SMS app never ends in an update screen.
  static const minAwayForResumeCheck = Duration(minutes: 10);

  /// Play's screen covers the app while it runs. If the app is still plainly
  /// in front this long after the update was started, the screen never
  /// opened; waiting longer would leave the user on a frozen start screen.
  static const flowShowGrace = Duration(seconds: 8);

  /// Google Play on this device, or null where there is nothing to ask (web,
  /// debug builds, any platform but Android). Set by [useDevicePlay].
  static PlayUpdateClient? playClient;

  /// Turns the Play lock on where it can work: a non-debug Android build.
  static void useDevicePlay() {
    final onAndroid =
        !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    playClient = onAndroid && !kDebugMode ? InAppUpdatePlayClient() : null;
  }

  static DateTime? _lastCheckAt;
  static DateTime? _pausedAt;
  static bool _checking = false;
  static AppLifecycleListener? _resumeWatch;

  /// Start-up check: both locks. See [decide].
  static Future<AppVersionGateResult> check() async {
    try {
      return await decide(manualGate: readManualGate, play: playClient);
    } finally {
      _lastCheckAt = DateTime.now();
    }
  }

  /// Repeats [check] when the running app comes back to the foreground and
  /// [resumeCheckDue] says so. [onForceUpdate] replaces the app with the
  /// update screen.
  static void watchResume({
    required void Function(AppVersionGateResult result) onForceUpdate,
  }) {
    _resumeWatch ??= AppLifecycleListener(
      onPause: () => _pausedAt = DateTime.now(),
      onResume: () async {
        final due = resumeCheckDue(
          now: DateTime.now(),
          lastCheckAt: _lastCheckAt,
          pausedAt: _pausedAt,
        );
        _pausedAt = null;
        if (!due || _checking) return;
        _checking = true;
        try {
          final result = await check();
          if (result.status == AppVersionGateStatus.forceUpdate) {
            onForceUpdate(result);
          }
        } finally {
          _checking = false;
        }
      },
    );
  }

  /// The whole decision. Play is asked while the manual lock is read. If Play
  /// has an update its full-screen flow runs here, and whatever brings the
  /// user back without the update leaves the gate closed. A download that
  /// was left half-way counts as an update and goes on from where it stopped.
  static Future<AppVersionGateResult> decide({
    required Future<AppVersionGateResult> Function() manualGate,
    required PlayUpdateClient? play,
    Duration timeout = playTimeout,
    Duration showGrace = flowShowGrace,
    bool Function() appInFront = _appInFront,
  }) async {
    final manualAnswer = _manualOrOpen(manualGate);
    final playAnswer = playState(play, timeout: timeout);
    final manual = await manualAnswer;
    final state = await playAnswer;
    if (state == PlayUpdateState.none) return manual;

    final flow = await _runFlow(play!, showGrace, appInFront);
    if (flow == PlayUpdateFlowResult.accepted &&
        manual.status != AppVersionGateStatus.forceUpdate &&
        await playState(play, timeout: timeout) == PlayUpdateState.none) {
      // Accepted, and Play no longer offers anything: nothing left to wait for.
      return manual;
    }
    return manual.forced();
  }

  /// Play's answer, or [PlayUpdateState.none] when it cannot be had in time.
  static Future<PlayUpdateState> playState(
    PlayUpdateClient? play, {
    Duration timeout = playTimeout,
  }) async {
    if (play == null) return PlayUpdateState.none;
    try {
      return await play.state().timeout(timeout);
    } catch (_) {
      return PlayUpdateState.none;
    }
  }

  static bool resumeCheckDue({
    required DateTime now,
    required DateTime? lastCheckAt,
    required DateTime? pausedAt,
  }) {
    if (lastCheckAt == null || pausedAt == null) return false;
    return now.difference(lastCheckAt) >= resumeCheckInterval &&
        now.difference(pausedAt) >= minAwayForResumeCheck;
  }

  /// The update screen's button: Play's in-app update once more. False means
  /// it could not be done here and the caller opens the Play page instead.
  static Future<bool> retryInAppUpdate(
    PlayUpdateClient? play, {
    Duration timeout = playTimeout,
    Duration showGrace = flowShowGrace,
    bool Function() appInFront = _appInFront,
  }) async {
    if (await playState(play, timeout: timeout) == PlayUpdateState.none) {
      return false;
    }
    return await _runFlow(play!, showGrace, appInFront) !=
        PlayUpdateFlowResult.failed;
  }

  static bool _appInFront() {
    try {
      return WidgetsBinding.instance.lifecycleState ==
          AppLifecycleState.resumed;
    } catch (_) {
      return false;
    }
  }

  /// Play's flow, or [PlayUpdateFlowResult.failed] when it throws or its
  /// screen never covers the app (see [flowShowGrace]).
  static Future<PlayUpdateFlowResult> _runFlow(
    PlayUpdateClient play,
    Duration showGrace,
    bool Function() appInFront,
  ) async {
    final neverShown = Completer<PlayUpdateFlowResult>();
    const step = Duration(milliseconds: 500);
    var inFront = Duration.zero;
    final watch = Timer.periodic(step, (_) {
      inFront = appInFront() ? inFront + step : Duration.zero;
      if (inFront >= showGrace && !neverShown.isCompleted) {
        neverShown.complete(PlayUpdateFlowResult.failed);
      }
    });
    try {
      return await Future.any([play.runImmediateFlow(), neverShown.future]);
    } catch (_) {
      return PlayUpdateFlowResult.failed;
    } finally {
      watch.cancel();
    }
  }

  static Future<AppVersionGateResult> _manualOrOpen(
    Future<AppVersionGateResult> Function() manualGate,
  ) async {
    try {
      return await manualGate();
    } catch (_) {
      // Never block on a failed read (offline, doc missing, Firestore hiccup).
      return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
    }
  }

  /// Reads the manual lock for this build.
  static Future<AppVersionGateResult> readManualGate() async {
    // The lock holds Android build numbers and a Google Play link; iPhone
    // builds are numbered separately and must never be blocked by it.
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
    }
    final info = await PackageInfo.fromPlatform();
    final snap = await FirebaseFirestore.instance
        .collection('system_settings')
        .doc('appVersionGate')
        .get();
    return manualGateFrom(snap.data(), int.tryParse(info.buildNumber) ?? 0);
  }

  /// The manual lock's rule: below `minBuildNumber` blocks, below
  /// `latestBuildNumber` nudges.
  static AppVersionGateResult manualGateFrom(
    Map<String, dynamic>? data,
    int currentBuild,
  ) {
    if (data == null) {
      return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
    }
    final minBuild = _toInt(data['minBuildNumber']);
    final latestBuild = _toInt(data['latestBuildNumber']);
    final url = data['playStoreUrl'];
    final playStoreUrl = url is String && url.trim().isNotEmpty
        ? url
        : kDefaultPlayStoreUrl;
    final text = data['updateMessage'];
    final customMessage = text is String && text.trim().isNotEmpty
        ? text.trim()
        : null;

    if (currentBuild < minBuild) {
      return AppVersionGateResult(
        status: AppVersionGateStatus.forceUpdate,
        message: customMessage ?? kDefaultForceUpdateMessage,
        playStoreUrl: playStoreUrl,
        customMessage: customMessage,
      );
    }
    if (currentBuild < latestBuild) {
      return AppVersionGateResult(
        status: AppVersionGateStatus.softUpdate,
        message: customMessage ?? 'Yeni bir Cleanza güncellemesi mevcut.',
        playStoreUrl: playStoreUrl,
        customMessage: customMessage,
      );
    }
    return AppVersionGateResult(
      status: AppVersionGateStatus.upToDate,
      playStoreUrl: playStoreUrl,
      customMessage: customMessage,
    );
  }
}
