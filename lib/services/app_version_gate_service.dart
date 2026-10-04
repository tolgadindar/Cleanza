import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:package_info_plus/package_info_plus.dart';

enum AppVersionGateStatus { upToDate, softUpdate, forceUpdate }

class AppVersionGateResult {
  const AppVersionGateResult({
    required this.status,
    this.message,
    this.playStoreUrl,
  });

  final AppVersionGateStatus status;
  final String? message;
  final String? playStoreUrl;
}

const _defaultPlayStoreUrl =
    'https://play.google.com/store/apps/details?id=com.birtakimyazilim.cleanza&hl=tr';

// Firebase Console'da "number" tipini seçmek bazı tarayıcılarda kafa
// karıştırıyor — admin bu alanları "string" olarak ("22" gibi) girse de
// gate çalışsın diye hem number hem string kabul ediliyor.
int _toInt(Object? value) {
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value.trim()) ?? 0;
  return 0;
}

/// Reads `system_settings/appVersionGate` (public read, staff-only write —
/// see firestore.rules) and compares its thresholds against this build's
/// version code to decide whether to block the app (force update) or just
/// nudge the user (soft update). Android-only caller; web always serves the
/// latest build on reload so there is nothing to gate there.
class AppVersionGateService {
  static Future<AppVersionGateResult> check() async {
    try {
      final info = await PackageInfo.fromPlatform();
      final currentBuild = int.tryParse(info.buildNumber) ?? 0;

      final snap = await FirebaseFirestore.instance
          .collection('system_settings')
          .doc('appVersionGate')
          .get();
      final data = snap.data();
      if (data == null) {
        return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
      }

      final minBuild = _toInt(data['minBuildNumber']);
      final latestBuild = _toInt(data['latestBuildNumber']);
      final playStoreUrl =
          (data['playStoreUrl'] as String?)?.trim().isNotEmpty == true
              ? data['playStoreUrl'] as String
              : _defaultPlayStoreUrl;
      final customMessage = (data['updateMessage'] as String?)?.trim();

      if (currentBuild < minBuild) {
        return AppVersionGateResult(
          status: AppVersionGateStatus.forceUpdate,
          message: (customMessage?.isNotEmpty ?? false)
              ? customMessage
              : 'Cleanza\'yı kullanmaya devam etmek için uygulamayı güncellemeniz gerekiyor.',
          playStoreUrl: playStoreUrl,
        );
      }
      if (currentBuild < latestBuild) {
        return AppVersionGateResult(
          status: AppVersionGateStatus.softUpdate,
          message: (customMessage?.isNotEmpty ?? false)
              ? customMessage
              : 'Yeni bir Cleanza güncellemesi mevcut.',
          playStoreUrl: playStoreUrl,
        );
      }
      return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
    } catch (e) {
      // Never block startup on a version-check failure (offline, doc
      // missing, Firestore hiccup) — fail open.
      return const AppVersionGateResult(status: AppVersionGateStatus.upToDate);
    }
  }
}
