import 'dart:async';

import 'package:flutter/material.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/theme/app_theme.dart';
import '../services/app_version_gate_service.dart';

/// Full-screen, non-dismissible update gate run instead of the whole app
/// (see main.dart) when AppVersionGateService closes the gate: Google Play
/// has an update for this phone, or the build is below
/// system_settings/appVersionGate.minBuildNumber. Deliberately its own tiny
/// MaterialApp — Firebase/routing/CleanzaApp never build at all in this
/// case, so there is no app underneath to accidentally leak through.
///
/// Google Play asks the user once, then downloads while this card shows how
/// far it is; Play installs and restarts the app. Where Play cannot do that,
/// its own full-screen update runs, and the Play page is the last way out.
class ForceUpdateScreen extends StatefulWidget {
  const ForceUpdateScreen({
    super.key,
    required this.message,
    required this.playStoreUrl,
    this.playClient,
    this.release,
    this.installedVersion,
    this.openPlayPage,
  });

  final String message;
  final String playStoreUrl;

  /// Google Play on this device; null where it cannot be asked.
  final PlayUpdateClient? playClient;

  /// The new version's name and notes, when staff wrote them.
  final AppReleaseInfo? release;

  /// Version on this phone; replaceable in tests.
  final Future<String> Function()? installedVersion;

  /// Opens the Play page; replaceable in tests.
  final Future<void> Function(Uri url)? openPlayPage;

  @override
  State<ForceUpdateScreen> createState() => _ForceUpdateScreenState();
}

enum _Step { ready, starting, downloading, downloaded, installing, failed }

class _ForceUpdateScreenState extends State<ForceUpdateScreen> {
  /// Without any news for this long, the way to the Play page appears.
  static const _patience = Duration(seconds: 30);

  _Step _step = _Step.ready;
  double? _fraction;
  String? _installed;
  bool _stuck = false;
  bool _installAsked = false;
  StreamSubscription<PlayUpdateProgress>? _progress;
  Timer? _patienceTimer;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _onResume);
    unawaited(_readInstalledVersion());
    unawaited(_pickUpRunningUpdate());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    _patienceTimer?.cancel();
    _progress?.cancel();
    super.dispose();
  }

  Future<void> _readInstalledVersion() async {
    try {
      final read = widget.installedVersion;
      final version = read != null
          ? await read()
          : (await PackageInfo.fromPlatform()).version;
      if (mounted) setState(() => _installed = version);
    } catch (_) {
      // The card shows a dash.
    }
  }

  /// Play goes on downloading after the app is closed; show that instead of
  /// asking again. A finished download waits for a tap, so an install that
  /// keeps failing cannot restart the app over and over.
  Future<void> _pickUpRunningUpdate() async {
    final info = await AppVersionGateService.playInfo(widget.playClient);
    if (!mounted || _step != _Step.ready) return;
    switch (info.stage) {
      case PlayUpdateStage.waiting:
      case PlayUpdateStage.downloading:
        _go(_Step.downloading);
        _follow();
      case PlayUpdateStage.downloaded:
        _go(_Step.downloaded);
      case PlayUpdateStage.idle:
      case PlayUpdateStage.installing:
      case PlayUpdateStage.failed:
        break;
    }
  }

  /// News may have been missed while the app was in the background.
  void _onResume() {
    if (_step == _Step.downloading) _follow();
  }

  void _go(_Step step) {
    if (!mounted) return;
    _patienceTimer?.cancel();
    final waiting =
        step == _Step.starting ||
        step == _Step.downloading ||
        step == _Step.installing;
    if (waiting) {
      _patienceTimer = Timer(_patience, () {
        if (mounted) setState(() => _stuck = true);
      });
    }
    setState(() {
      _step = step;
      _stuck = false;
    });
  }

  void _follow() {
    _progress?.cancel();
    _progress = widget.playClient?.progress().listen(
      _onProgress,
      // Without progress the download itself still runs and ends normally.
      onError: (Object _) {},
    );
  }

  void _onProgress(PlayUpdateProgress news) {
    if (!mounted || _step == _Step.installing) return;
    switch (news.stage) {
      case PlayUpdateStage.idle:
        break;
      case PlayUpdateStage.waiting:
        _go(_Step.downloading);
      case PlayUpdateStage.downloading:
        final next = news.fraction;
        final shown = _fraction;
        // An answer that arrives late never moves the bar backwards.
        if (next != null && (shown == null || next > shown)) _fraction = next;
        _go(_Step.downloading);
      case PlayUpdateStage.downloaded:
        unawaited(_install());
      case PlayUpdateStage.installing:
        _go(_Step.installing);
      case PlayUpdateStage.failed:
        _fail();
    }
  }

  void _fail() {
    _progress?.cancel();
    _progress = null;
    _installAsked = false;
    _go(_Step.failed);
  }

  Future<void> _install() async {
    final play = widget.playClient;
    if (play == null || _installAsked || !mounted) return;
    _installAsked = true;
    _fraction = 1;
    _go(_Step.installing);
    try {
      await play.install();
    } catch (_) {
      if (mounted) _fail();
    }
  }

  Future<void> _update() async {
    if (_step == _Step.starting) return;
    _fraction = null;
    _installAsked = false;
    _go(_Step.starting);
    final play = widget.playClient;
    final info = await AppVersionGateService.playInfo(play);
    if (!mounted) return;
    if (play == null || info.state == PlayUpdateState.none) {
      _go(_Step.ready);
      await _openPlayPage();
      return;
    }
    if (info.stage == PlayUpdateStage.downloaded) return _install();

    if (info.canDownloadInApp) {
      _follow();
      final PlayUpdateFlowResult result;
      try {
        result = await play.download();
      } catch (_) {
        // Play said yes and then the download broke off (no connection, no
        // space). The reason is on the phone, so the user tries again.
        if (mounted) _fail();
        return;
      }
      if (!mounted) return;
      switch (result) {
        case PlayUpdateFlowResult.accepted:
          return _install();
        case PlayUpdateFlowResult.cancelled:
          _progress?.cancel();
          _go(_Step.ready);
          return;
        case PlayUpdateFlowResult.failed:
          _progress?.cancel();
      }
    }

    final result = await AppVersionGateService.runFullScreenUpdate(play);
    if (!mounted) return;
    _go(_Step.ready);
    if (result == PlayUpdateFlowResult.failed) await _openPlayPage();
  }

  Future<void> _openPlayPage() async {
    final url = Uri.parse(widget.playStoreUrl);
    final open = widget.openPlayPage;
    if (open != null) {
      await open(url);
    } else {
      await launchUrl(url, mode: LaunchMode.externalApplication);
    }
  }

  String get _title => switch (_step) {
    _Step.ready || _Step.starting => 'Yeni güncelleme hazır',
    _Step.downloading => 'Güncelleme indiriliyor',
    _Step.downloaded => 'Güncelleme indirildi',
    _Step.installing => 'Güncelleme kuruluyor',
    _Step.failed => 'Güncelleme tamamlanamadı',
  };

  String get _text => switch (_step) {
    _Step.ready || _Step.starting => widget.message,
    _Step.downloading =>
      'Yeni sürüm indiriliyor. İşlem tamamlanana kadar uygulamayı kapatmayın.',
    _Step.downloaded => 'Kurulum için Cleanza yeniden başlatılacak.',
    _Step.installing => 'Cleanza birazdan yeni sürümle yeniden açılacak.',
    _Step.failed =>
      'İnternet bağlantınızı ve telefonunuzdaki boş alanı kontrol edip '
          'tekrar deneyin.',
  };

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: CleanzaColors.accentOrange,
        ),
      ),
      home: Scaffold(
        backgroundColor: CleanzaColors.background,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: _card(),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _card() {
    final notes = widget.release?.notes;
    final showBar =
        _step == _Step.downloading ||
        _step == _Step.downloaded ||
        _step == _Step.installing;
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: CleanzaLightColors.surface,
        borderRadius: BorderRadius.circular(28),
        boxShadow: const [
          BoxShadow(
            color: Color(0x40000000),
            blurRadius: 32,
            offset: Offset(0, 12),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _header(),
          const SizedBox(height: 20),
          _versions(),
          if (notes != null) ...[const SizedBox(height: 14), _notes(notes)],
          if (showBar) ...[const SizedBox(height: 20), _bar()],
          const SizedBox(height: 24),
          _button(),
          if (_stuck || _step == _Step.failed) ...[
            const SizedBox(height: 4),
            TextButton(
              onPressed: _openPlayPage,
              style: TextButton.styleFrom(
                foregroundColor: CleanzaLightColors.primary,
                minimumSize: const Size.fromHeight(48),
              ),
              child: const Text('Google Play\'de aç'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _header() {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 56,
          height: 56,
          decoration: const BoxDecoration(
            color: CleanzaLightColors.primaryContainer,
            shape: BoxShape.circle,
          ),
          child: Icon(
            _step == _Step.failed
                ? Icons.error_outline_rounded
                : Icons.system_update_rounded,
            color: CleanzaLightColors.primary,
            size: 28,
          ),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                header: true,
                liveRegion: true,
                child: Text(
                  _title,
                  style: const TextStyle(
                    color: CleanzaLightColors.textPrimary,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    height: 1.25,
                  ),
                ),
              ),
              const SizedBox(height: 6),
              Text(_text, style: _bodyStyle),
            ],
          ),
        ),
      ],
    );
  }

  static const _bodyStyle = TextStyle(
    color: CleanzaLightColors.textSecondary,
    fontSize: 15,
    height: 1.4,
  );

  Widget _versions() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      decoration: BoxDecoration(
        color: CleanzaLightColors.background,
        borderRadius: BorderRadius.circular(16),
      ),
      child: IntrinsicHeight(
        child: Row(
          children: [
            Expanded(child: _version('Mevcut sürüm', _installed ?? '-')),
            const VerticalDivider(width: 28, color: CleanzaLightColors.border),
            Expanded(
              child: _version(
                'Yeni sürüm',
                widget.release?.versionName ?? 'Son sürüm',
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _version(String label, String value) {
    return MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: _bodyStyle.copyWith(fontSize: 13)),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(
              color: CleanzaLightColors.textPrimary,
              fontSize: 18,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Widget _notes(String notes) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: CleanzaLightColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Sürüm notları',
            style: TextStyle(
              color: CleanzaLightColors.textPrimary,
              fontSize: 15,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 6),
          Text(notes, style: _bodyStyle),
        ],
      ),
    );
  }

  Widget _bar() {
    final fraction = _step == _Step.installing ? null : _fraction;
    final label = switch (_step) {
      _Step.downloaded => '%100 indirildi',
      _Step.installing => 'Kuruluyor',
      _ =>
        fraction == null
            ? 'İndirme başlıyor'
            : '%${(fraction * 100).floor()} indirildi',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        LinearProgressIndicator(
          value: _step == _Step.downloaded ? 1 : fraction,
          minHeight: 10,
          borderRadius: BorderRadius.circular(5),
          color: CleanzaLightColors.accentOrange,
          backgroundColor: CleanzaLightColors.backgroundSecondary,
        ),
        const SizedBox(height: 8),
        Text(label, style: _bodyStyle),
      ],
    );
  }

  Widget _button() {
    final busy =
        _step == _Step.starting ||
        _step == _Step.downloading ||
        _step == _Step.installing;
    final label = switch (_step) {
      _Step.ready =>
        widget.playClient == null ? 'Google Play\'de Güncelle' : 'Güncelle',
      _Step.starting ||
      _Step.downloading ||
      _Step.installing => 'Güncelleniyor',
      _Step.downloaded => 'Yükle ve yeniden başlat',
      _Step.failed => 'Tekrar dene',
    };
    return FilledButton(
      onPressed: busy ? null : _update,
      style: FilledButton.styleFrom(
        backgroundColor: CleanzaLightColors.accentOrange,
        foregroundColor: CleanzaLightColors.textPrimary,
        disabledBackgroundColor: CleanzaLightColors.backgroundSecondary,
        disabledForegroundColor: CleanzaLightColors.textSecondary,
        minimumSize: const Size.fromHeight(54),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (busy) ...[
            const SizedBox.square(
              dimension: 20,
              child: CircularProgressIndicator(
                strokeWidth: 2.5,
                color: CleanzaLightColors.textSecondary,
              ),
            ),
            const SizedBox(width: 10),
          ],
          Flexible(
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}
