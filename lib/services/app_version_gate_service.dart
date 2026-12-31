import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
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
    this.release,
  });

  final AppVersionGateStatus status;
  final String? message;
  final String? playStoreUrl;

  /// `system_settings/appVersionGate.updateMessage`, when staff set one.
  final String? customMessage;

  /// Name and notes of the version waiting to be installed; null when nobody
  /// described that very build.
  final AppReleaseInfo? release;

  /// The same gate, closed: what the update screen shows when Google Play has
  /// build [playBuild] waiting.
  AppVersionGateResult forced({int? playBuild}) => AppVersionGateResult(
    status: AppVersionGateStatus.forceUpdate,
    message: customMessage ?? kDefaultForceUpdateMessage,
    playStoreUrl: playStoreUrl ?? kDefaultPlayStoreUrl,
    customMessage: customMessage,
    release: playBuild == null || release?.buildNumber == playBuild
        ? release
        : null,
  );
}

/// What the update screen says about the new version. Google Play tells an app
/// only the build number, so staff write the rest into
/// `system_settings/appVersionGate`: `releaseBuildNumber`,
/// `releaseVersionName`, `releaseNotes`.
class AppReleaseInfo {
  const AppReleaseInfo({
    required this.buildNumber,
    this.versionName,
    this.notes,
  });

  final int buildNumber;
  final String? versionName;
  final String? notes;

  /// Null unless the document describes a build newer than [currentBuild].
  static AppReleaseInfo? from(Map<String, dynamic> data, int currentBuild) {
    final build = _toInt(data['releaseBuildNumber']);
    if (build <= currentBuild) return null;
    return AppReleaseInfo(
      buildNumber: build,
      versionName: _textOrNull(data['releaseVersionName']),
      notes: _textOrNull(data['releaseNotes']),
    );
  }
}

/// What Google Play says about an update for this install.
enum PlayUpdateState { none, available, inProgress }

/// How an update started from the app ended, when control came back to the app
/// at all — a finished install restarts the app instead.
enum PlayUpdateFlowResult { accepted, cancelled, failed }

/// Where Google Play's download stands.
enum PlayUpdateStage {
  idle,
  waiting,
  downloading,
  downloaded,
  installing,
  failed,
}

class PlayUpdateProgress {
  const PlayUpdateProgress(this.stage, {this.downloaded = 0, this.total = 0});

  final PlayUpdateStage stage;
  final int downloaded;
  final int total;

  /// 0..1, or null while Play has not said how large the download is.
  double? get fraction =>
      total > 0 ? (downloaded / total).clamp(0.0, 1.0).toDouble() : null;
}

class PlayUpdateInfo {
  const PlayUpdateInfo(
    this.state, {
    this.buildNumber,
    this.stage = PlayUpdateStage.idle,
    this.canDownloadInApp = false,
  });

  static const none = PlayUpdateInfo(PlayUpdateState.none);

  final PlayUpdateState state;

  /// Build number of the waiting update.
  final int? buildNumber;
  final PlayUpdateStage stage;

  /// Whether [PlayUpdateClient.download] may run; otherwise only Play's own
  /// full-screen update is left.
  final bool canDownloadInApp;
}

/// The only door to Google Play In-App Updates. Google Play downloads and
/// installs; the app may not update itself any other way (Play policy "Device
/// and Network Abuse"). Every call may throw (app not installed from Play, no
/// Play services, no network); callers never let that block the app.
abstract class PlayUpdateClient {
  /// Asked first, every time: Play starts one update per answer.
  Future<PlayUpdateInfo> info();

  /// Play asks the user, then downloads while the app stays on screen.
  /// `accepted` once everything is downloaded.
  Future<PlayUpdateFlowResult> download();

  /// The running download, starting with where it stands now.
  Stream<PlayUpdateProgress> progress();

  /// Installs what was downloaded; Play restarts the app.
  Future<void> install();

  /// Runs Play's own full-screen update.
  Future<PlayUpdateFlowResult> runImmediateFlow();
}

/// Google Play through the `in_app_update` plugin (Android only). The plugin
/// reports no bytes; those come from `PlayUpdateProgress.kt`.
class InAppUpdatePlayClient implements PlayUpdateClient {
  static const _progress = EventChannel('cleanza/play_update_progress');

  bool _canStart = false;

  @override
  Future<PlayUpdateInfo> info() async {
    _canStart = false;
    final info = await InAppUpdate.checkForUpdate();
    final PlayUpdateState state;
    switch (info.updateAvailability) {
      case UpdateAvailability.updateAvailable:
        _canStart = info.immediateUpdateAllowed;
        state = PlayUpdateState.available;
      case UpdateAvailability.developerTriggeredUpdateInProgress:
        _canStart = true;
        state = PlayUpdateState.inProgress;
      case UpdateAvailability.updateNotAvailable:
      case UpdateAvailability.unknown:
        // A finished download still has to be installed.
        if (info.installStatus != InstallStatus.downloaded) {
          return PlayUpdateInfo.none;
        }
        state = PlayUpdateState.inProgress;
    }
    return PlayUpdateInfo(
      state,
      buildNumber: info.availableVersionCode,
      stage: stageOf(info.installStatus.value),
      canDownloadInApp: info.flexibleUpdateAllowed,
    );
  }

  @override
  Future<PlayUpdateFlowResult> download() async =>
      _result(await InAppUpdate.startFlexibleUpdate());

  @override
  Stream<PlayUpdateProgress> progress() =>
      _progress.receiveBroadcastStream().map((event) {
        final data = event as Map<Object?, Object?>;
        return PlayUpdateProgress(
          stageOf(_toInt(data['status'])),
          downloaded: _toInt(data['downloaded']),
          total: _toInt(data['total']),
        );
      });

  @override
  Future<void> install() => InAppUpdate.completeFlexibleUpdate();

  @override
  Future<PlayUpdateFlowResult> runImmediateFlow() async {
    // When Play does not allow the full-screen update it opens nothing, and
    // the plugin would never answer.
    if (!_canStart) return PlayUpdateFlowResult.failed;
    _canStart = false;
    return _result(await InAppUpdate.performImmediateUpdate());
  }

  static PlayUpdateFlowResult _result(AppUpdateResult result) =>
      switch (result) {
        AppUpdateResult.success => PlayUpdateFlowResult.accepted,
        AppUpdateResult.userDeniedUpdate => PlayUpdateFlowResult.cancelled,
        AppUpdateResult.inAppUpdateFailed => PlayUpdateFlowResult.failed,
      };

  /// Google's `InstallStatus` numbers.
  static PlayUpdateStage stageOf(int installStatus) => switch (installStatus) {
    1 => PlayUpdateStage.waiting,
    2 => PlayUpdateStage.downloading,
    3 || 4 => PlayUpdateStage.installing,
    5 || 6 => PlayUpdateStage.failed,
    11 => PlayUpdateStage.downloaded,
    _ => PlayUpdateStage.idle,
  };
}

// Firebase Console'da "number" tipini seçmek bazı tarayıcılarda kafa
// karıştırıyor — admin bu alanları "string" olarak ("22" gibi) girse de
// gate çalışsın diye hem number hem string kabul ediliyor.
int _toInt(Object? value) {
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? 0;
  return 0;
}

String? _textOrNull(Object? value) {
  final text = value is String ? value.trim() : '';
  return text.isEmpty ? null : text;
}

/// Single owner of "may this Android build run?". Two locks, one screen:
///
/// 1. Google Play: if Play has an update for this device, the app opens only
///    once it is installed. The update screen runs it. Nobody has to type a
///    number for this.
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

  /// The whole decision. Play is asked while the manual lock is read. Any
  /// update Play has, a half-finished one included, closes the gate.
  static Future<AppVersionGateResult> decide({
    required Future<AppVersionGateResult> Function() manualGate,
    required PlayUpdateClient? play,
    Duration timeout = playTimeout,
  }) async {
    final manualAnswer = _manualOrOpen(manualGate);
    final playAnswer = playInfo(play, timeout: timeout);
    final manual = await manualAnswer;
    final info = await playAnswer;
    return info.state == PlayUpdateState.none
        ? manual
        : manual.forced(playBuild: info.buildNumber);
  }

  /// Play's answer, or [PlayUpdateInfo.none] when it cannot be had in time.
  static Future<PlayUpdateInfo> playInfo(
    PlayUpdateClient? play, {
    Duration timeout = playTimeout,
  }) async {
    if (play == null) return PlayUpdateInfo.none;
    try {
      return await play.info().timeout(timeout);
    } catch (_) {
      return PlayUpdateInfo.none;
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

  static bool _appInFront() {
    try {
      return WidgetsBinding.instance.lifecycleState ==
          AppLifecycleState.resumed;
    } catch (_) {
      return false;
    }
  }

  /// Play's own full-screen update, or [PlayUpdateFlowResult.failed] when it
  /// throws or its screen never covers the app (see [flowShowGrace]). Ask
  /// [playInfo] first.
  static Future<PlayUpdateFlowResult> runFullScreenUpdate(
    PlayUpdateClient play, {
    Duration showGrace = flowShowGrace,
    bool Function() appInFront = _appInFront,
  }) async {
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
    final release = AppReleaseInfo.from(data, currentBuild);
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
        release: release,
      );
    }
    if (currentBuild < latestBuild) {
      return AppVersionGateResult(
        status: AppVersionGateStatus.softUpdate,
        message: customMessage ?? 'Yeni bir Cleanza güncellemesi mevcut.',
        playStoreUrl: playStoreUrl,
        customMessage: customMessage,
        release: release,
      );
    }
    return AppVersionGateResult(
      status: AppVersionGateStatus.upToDate,
      playStoreUrl: playStoreUrl,
      customMessage: customMessage,
      release: release,
    );
  }
}
