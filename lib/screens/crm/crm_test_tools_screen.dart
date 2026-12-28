import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/app_mode.dart';
import '../../core/marketplace/provider_job_match_diagnostic.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/test_accounts/test_account_routing.dart';
import '../../core/test_accounts/test_account_constants.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/staff_model.dart';
import '../super_test_flow_screen.dart';
import '../teams/team_system_test_center_screen.dart';
import '../project_architecture_test_center_screen.dart';
import '../contract_engine_test_center_screen.dart';
import '../provider_auth_test_center_screen.dart';
import 'crm_access_gate.dart';
import 'crm_project_trades_section.dart';
import 'widgets/crm_email_test_card.dart';
import 'widgets/crm_test_account_purge_card.dart';

bool canManageCrmTestAccounts(StaffModel staff) {
  if (staff.isAdminRole) return true;
  final email = staff.email.trim().toLowerCase();
  return email == 'tolgaadindaar3535@gmail.com' ||
      email == 'cleanza.app@gmail.com';
}

class CrmTestToolsScreen extends StatelessWidget {
  const CrmTestToolsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return CrmAccessGate(
      builder: (context, staff) {
        if (!canManageCrmTestAccounts(staff)) {
          return Scaffold(
            backgroundColor: AppTheme.backgroundOlive,
            appBar: AppBar(
              title: const Text('Test Araçları'),
              backgroundColor: AppTheme.surfaceOlive,
            ),
            body: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Bu alanı görüntüleme yetkiniz yok.',
                style: TextStyle(color: AppTheme.textCream),
              ),
            ),
          );
        }
        return const _CrmTestToolsBody();
      },
    );
  }
}

class _CrmTestToolsBody extends ConsumerStatefulWidget {
  const _CrmTestToolsBody();

  @override
  ConsumerState<_CrmTestToolsBody> createState() => _CrmTestToolsBodyState();
}

class _CrmTestToolsBodyState extends ConsumerState<_CrmTestToolsBody> {
  static const _testEmails = TestAccountConstants.allEmails;
  static const _prelaunchConfirmToken = 'CONFIRM_PRELAUNCH_RESET';

  bool _loading = false;
  bool _showTechnicalDetails = false;
  String? _error;

  // TestAccountConstants.password throws UnsupportedError in release builds
  // (by design — test passwords must never ship in production JS). The
  // _loginAsTest buttons below are a no-op there: the error lands in _error,
  // far enough down the page that staff saw "nothing happens" and kept
  // retrying. Disable them in release and say why, instead of failing silently.
  static const bool _testLoginAvailable = !kReleaseMode;
  List<Map<String, dynamic>> _results = const [];
  String? _matchDiagnosticText;
  Map<String, dynamic>? _prelaunchDryRun;
  Map<String, dynamic>? _prelaunchResult;
  bool _prelaunchConfirmChecked = false;
  Map<String, dynamic>? _voiceBackfillResult;
  Map<String, dynamic>? _pendingSupportResult;
  Map<String, dynamic>? _pendingProviderApplicationResult;

  Future<void> _repairStuckDiscovery() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      var jobId = SuperTestSession.activeSuperTestParentJobId?.trim() ?? '';
      if (jobId.isEmpty) {
        final runId = SuperTestSession.activeSuperTestRunId?.trim() ?? '';
        if (runId.isNotEmpty) {
          final snap = await FirebaseFirestore.instance
              .collection('jobs')
              .where('testRunId', isEqualTo: runId)
              .where('isTestData', isEqualTo: true)
              .limit(5)
              .get();
          for (final doc in snap.docs) {
            final d = doc.data();
            final requires =
                d['requiresDiscovery'] == true ||
                d['discoveryRequired'] == true;
            final parentRef = (d['parentDiscoveryJobId']?.toString() ?? '')
                .trim();
            final isParent =
                d['isProjectParent'] == true ||
                d['parentDiscoveryJobId'] == null ||
                parentRef.isEmpty;
            if (requires && isParent) {
              jobId = doc.id;
              break;
            }
            jobId = doc.id;
          }
        }
      }
      if (jobId.isEmpty) {
        if (!mounted) return;
        setState(() {
          _error =
              'Onarılacak test keşif işi bulunamadı. Önce Süper Test müşteri ile keşif işi oluşturun.';
        });
        return;
      }

      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('repairStuckDiscoveryJobs');
      final response = await callable.call({'jobId': jobId});
      final data = Map<String, dynamic>.from(response.data as Map);
      final repairs =
          (data['repairs'] as List?)?.map((e) => '$e').toList() ?? [];
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            repairs.isEmpty
                ? 'Keşif talebi zaten tutarlı (jobId=$jobId).'
                : 'Onarıldı ($jobId): ${repairs.join(', ')}',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Keşif onarımı başarısız');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Keşif onarımı başarısız: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runMatchDiagnostic() async {
    setState(() {
      _loading = true;
      _error = null;
      _matchDiagnosticText = null;
    });
    try {
      final firestore = ref.read(firestoreServiceProvider);
      final result = await firestore.diagnoseLatestCustomerProviderMatch(
        customerEmail: TestAccountConstants.customerEmail,
        providerEmail: TestAccountConstants.providerEmail,
      );
      if (!mounted) return;
      if (result == null) {
        setState(() {
          _error =
              'customer.test veya provider.test bulunamadı ya da müşterinin işi yok.';
        });
        return;
      }
      setState(() {
        _matchDiagnosticText = ProviderJobMatchDiagnostic.formatForDisplay(
          result,
        );
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Eşleşme kontrolü başarısız: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runVoiceRecordingBackfill() async {
    setState(() {
      _loading = true;
      _error = null;
      _voiceBackfillResult = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('backfillVoiceRecordingUrls');
      final response = await callable.call();
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      setState(() => _voiceBackfillResult = data);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${data['scanned'] ?? 0} tarandı, ${data['updated'] ?? 0} güncellendi.',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Geçmiş veri eşleştirme başarısız');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Geçmiş veri eşleştirme başarısız: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runProcessPendingSupportCases() async {
    setState(() {
      _loading = true;
      _error = null;
      _pendingSupportResult = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('processPendingCustomerSupportCases');
      final response = await callable.call();
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      setState(() => _pendingSupportResult = data);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${data['scanned'] ?? 0} tarandı — ${data['calledCount'] ?? 0} Elif aramasına alındı, '
            '${data['messagedCount'] ?? 0} mesaj/bildirim gönderildi.',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Bekleyen destek kayıtları işlenemedi');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Bekleyen destek kayıtları işlenemedi: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runProcessPendingProviderApplications() async {
    setState(() {
      _loading = true;
      _error = null;
      _pendingProviderApplicationResult = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable('processPendingProviderApplicationCases');
      final response = await callable.call();
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      setState(() => _pendingProviderApplicationResult = data);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${data['scanned'] ?? 0} tarandı — ${data['calledCount'] ?? 0} usta adayı arandı.',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Usta başvuru mülakatları işlenemedi');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Usta başvuru mülakatları işlenemedi: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runCallable(String name, {bool showSnackBar = true}) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final callable = FirebaseFunctions.instanceFor(
        region: 'us-central1',
      ).httpsCallable(name);
      final response = await callable.call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final accounts =
          (data['accounts'] as List?)
              ?.map((e) => Map<String, dynamic>.from(e as Map))
              .toList() ??
          [];
      if (!mounted) return;
      setState(() => _results = accounts);
      if (showSnackBar) {
        final label = _isHealthCheckCallable(name)
            ? 'kontrol edildi'
            : 'onarıldı';
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Test hesapları $label (${data['count'] ?? accounts.length})',
            ),
            backgroundColor: AppTheme.accentMustard,
          ),
        );
      }
      return;
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Test hesapları işlenemedi');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Test hesapları işlenemedi: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _isHealthCheckCallable(String name) {
    return name == 'checkSimpleTestAccountsHealth' ||
        name == 'checkTestAccountsHealth' ||
        name == 'verifyTestAccounts';
  }

  Future<void> _runSeed() async {
    setState(() {
      _loading = true;
      _error = null;
      _results = [];
    });
    try {
      final functions = FirebaseFunctions.instanceFor(region: 'us-central1');
      await functions.httpsCallable('seedSimpleTestAccounts').call();
      if (!mounted) return;

      final healthResponse = await functions
          .httpsCallable('checkSimpleTestAccountsHealth')
          .call();
      final data = Map<String, dynamic>.from(healthResponse.data as Map);
      final accounts =
          (data['accounts'] as List?)
              ?.map((e) => Map<String, dynamic>.from(e as Map))
              .toList() ??
          [];
      if (!mounted) return;
      setState(() => _results = accounts);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Test hesapları onarıldı ve kontrol edildi (${data['count'] ?? accounts.length})',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Test hesapları işlenemedi');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Test hesapları işlenemedi: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runVerify() => _runCallable('checkSimpleTestAccountsHealth');

  Future<void> _runPrelaunchDryRun() async {
    setState(() {
      _loading = true;
      _error = null;
      _prelaunchDryRun = null;
    });
    try {
      final data = await SuperTestPersonaService()
          .resetPrelaunchTransactionalData(dryRun: true);
      if (!mounted) return;
      setState(() => _prelaunchDryRun = data);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Kuru çalıştırma tamamlandı. Özet aşağıda.'),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(
        () => _error =
            'Sıfırlama tamamlanamadı. Hiçbir üye hesabı silinmedi. Ayrıntılar yönetici kaydına eklendi.',
      );
      debugPrint('[PRELAUNCH_RESET_DRY] ${e.code} ${e.message}');
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error =
            'Sıfırlama tamamlanamadı. Hiçbir üye hesabı silinmedi. Ayrıntılar yönetici kaydına eklendi.',
      );
      debugPrint('[PRELAUNCH_RESET_DRY] $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _runPrelaunchExecute() async {
    if (!_prelaunchConfirmChecked) {
      setState(() => _error = 'Yürütmeden önce onay kutusunu işaretleyin.');
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          'Ön lansman işlem sıfırlaması',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          'Yalnızca onaylı test/ön lansman işlem kayıtları silinecek. '
          'Üyeler, kimlikler ve kalıcı sistem tanımları korunur. Devam?',
          style: TextStyle(color: AppTheme.textCream, height: 1.35),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sıfırla'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() {
      _loading = true;
      _error = null;
      _prelaunchResult = null;
    });
    try {
      final data = await SuperTestPersonaService()
          .resetPrelaunchTransactionalData(
            dryRun: false,
            confirmationToken: _prelaunchConfirmToken,
            mintFreshRun: true,
          );
      if (!mounted) return;
      // Refresh identity streams without logging out.
      ref.invalidate(currentUserModelProvider);
      setState(() => _prelaunchResult = data);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Test işlem geçmişi temizlendi. Üyeler ve kalıcı sistem tanımları korundu.',
          ),
          backgroundColor: AppTheme.accentMustard,
        ),
      );
    } on FirebaseFunctionsException catch (e) {
      if (!mounted) return;
      setState(
        () => _error =
            'Sıfırlama tamamlanamadı. Hiçbir üye hesabı silinmedi. Ayrıntılar yönetici kaydına eklendi.',
      );
      debugPrint('[PRELAUNCH_RESET_EXEC] ${e.code} ${e.message}');
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error =
            'Sıfırlama tamamlanamadı. Hiçbir üye hesabı silinmedi. Ayrıntılar yönetici kaydına eklendi.',
      );
      debugPrint('[PRELAUNCH_RESET_EXEC] $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Widget _prelaunchSummaryCard(
    Map<String, dynamic> data, {
    required String title,
  }) {
    final summary = Map<String, dynamic>.from(
      (data['summary'] as Map?) ?? const {},
    );
    final identity = Map<String, dynamic>.from(
      (data['preservedIdentity'] as Map?) ?? const {},
    );
    final blocked = (data['blockedSamples'] as List?)?.length ?? 0;
    return _sectionCard(
      title: title,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Taranan: ${summary['scannedTotal'] ?? '—'} · '
            'Silinebilir: ${summary['safeTotal'] ?? '—'} · '
            'Engelli/sınıflanmamış: ${summary['blockedTotal'] ?? '—'} · '
            'Silinen: ${summary['deletedTotal'] ?? '—'}',
            style: TextStyle(color: AppTheme.textCream, height: 1.4),
          ),
          const SizedBox(height: 8),
          Text(
            'Korunan — Auth: ${identity['authUsers'] ?? '—'}, '
            'users: ${identity['userProfiles'] ?? '—'}, '
            'providers: ${identity['providerDocs'] ?? '—'}, '
            'staff: ${identity['staffDocs'] ?? '—'}, '
            'admins: ${identity['adminDocs'] ?? '—'}, '
            'legal templates: ${identity['legalTemplates'] ?? '—'}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              height: 1.35,
              fontSize: 12.5,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Engelli örnek sayısı: $blocked · '
            'Storage silinen: ${data['storageObjectsRemoved'] ?? summary['storageObjectsRemoved'] ?? 0}',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12.5,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _loginAsTest({
    required String targetEmail,
    required AppUserMode selectedMode,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          'Test hesabına geç',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          'Test hesabına geçilecek. Admin hesabına dönmek için çıkış yapıp '
          'tekrar admin hesabınızla giriş yapın.',
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9)),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('İptal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            style: FilledButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
            ),
            child: const Text('Devam Et'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final credential = await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: targetEmail,
        password: TestAccountConstants.password,
      );
      final authUser = credential.user;
      if (authUser == null) {
        throw Exception('Test girişi başarısız');
      }

      if (!mounted) return;
      await TestAccountRouting.navigateAfterSignIn(
        context,
        authUser: authUser,
        selectedMode: selectedMode,
      );
    } on FirebaseAuthException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message ?? 'Test girişi başarısız');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _autoLoginStatusLabel(String? status) {
    if (status == 'ok') return 'Hazır';
    return _docStatusLabel(status);
  }

  String _docStatusLabel(String? status) {
    switch (status) {
      case 'ok':
        return 'OK';
      case 'missing':
        return 'Eksik';
      case 'error':
        return 'Hata';
      case 'n/a':
        return 'Gerekli değil';
      default:
        return '—';
    }
  }

  Color _docStatusColor(String? status) {
    switch (status) {
      case 'ok':
        return Colors.greenAccent;
      case 'missing':
      case 'error':
        return Colors.redAccent;
      default:
        return AppTheme.textCream.withValues(alpha: 0.6);
    }
  }

  Widget _statusLine(String label, String? status, {String? detail}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SizedBox(
                width: 96,
                child: Text(
                  '$label:',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 12,
                  ),
                ),
              ),
              Text(
                _docStatusLabel(status),
                style: TextStyle(
                  color: _docStatusColor(status),
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          if (detail != null &&
              detail.trim().isNotEmpty &&
              status != 'ok' &&
              status != 'n/a')
            Padding(
              padding: const EdgeInsets.only(left: 96, top: 2),
              child: Text(
                detail,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.55),
                  fontSize: 11,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _autoLoginStatusLine(String? status, {String? detail}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SizedBox(
                width: 96,
                child: Text(
                  'Otomatik giriş:',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                    fontSize: 12,
                  ),
                ),
              ),
              Text(
                _autoLoginStatusLabel(status),
                style: TextStyle(
                  color: status == 'ok'
                      ? Colors.greenAccent
                      : _docStatusColor(status),
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          if (detail != null && detail.trim().isNotEmpty && status != 'ok')
            Padding(
              padding: const EdgeInsets.only(left: 96, top: 2),
              child: Text(
                detail,
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.55),
                  fontSize: 11,
                ),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final resultByEmail = {
      for (final item in _results) item['email']?.toString() ?? '': item,
    };

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Test Araçları'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          // Staff operations first: the project-trades list below is very long and
          // used to push these cards far off-screen.
          const CrmEmailTestCard(),
          const CrmTestAccountPurgeCard(),
          const CrmProjectTradesSection(),
          _sectionCard(
            title: 'Test Hesapları',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                FilledButton(
                  onPressed: _loading ? null : _runSeed,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: _loading
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Test Hesaplarını Oluştur / Onar'),
                ),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: _loading ? null : _runVerify,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Test Hesaplarını Kontrol Et'),
                ),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: _loading ? null : _runMatchDiagnostic,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Son İş İçin Usta Eşleşmesini Kontrol Et'),
                ),
                const SizedBox(height: 16),
                OutlinedButton(
                  onPressed: (_loading || !_testLoginAvailable)
                      ? null
                      : () => _loginAsTest(
                          targetEmail: TestAccountConstants.customerEmail,
                          selectedMode: AppUserMode.customer,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Müşteri Olarak Test Et'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: (_loading || !_testLoginAvailable)
                      ? null
                      : () => _loginAsTest(
                          targetEmail: TestAccountConstants.providerEmail,
                          selectedMode: AppUserMode.provider,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Normal Usta Olarak Test Et'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: (_loading || !_testLoginAvailable)
                      ? null
                      : () => _loginAsTest(
                          targetEmail: TestAccountConstants.discoveryEmail,
                          selectedMode: AppUserMode.provider,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Keşif Ustası Olarak Test Et'),
                ),
                if (!_testLoginAvailable) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Bu butonlar yalnızca yerel geliştirme ortamında (localhost) çalışır — '
                    'test şifreleri production derlemesine dahil edilmez.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.6),
                      fontSize: 12,
                    ),
                  ),
                ],
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(
                    _error!,
                    style: const TextStyle(color: Colors.redAccent),
                  ),
                ],
                if (_matchDiagnosticText != null) ...[
                  const SizedBox(height: 16),
                  Text(
                    'Usta Eşleşme Teşhisi',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppTheme.backgroundOlive,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                        color: AppTheme.accentMustard.withValues(alpha: 0.25),
                      ),
                    ),
                    child: SelectableText(
                      _matchDiagnosticText!,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.92),
                        fontFamily: 'monospace',
                        fontSize: 12,
                        height: 1.45,
                      ),
                    ),
                  ),
                ],
                if (_results.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  Text(
                    'Kontrol Sonuçları',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ..._testEmails.map((email) {
                    final result = resultByEmail[email];
                    final verification =
                        result?['verification'] as Map<String, dynamic>?;
                    final finalStatus = verification?['finalStatus']
                        ?.toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            email,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          if (verification != null) ...[
                            const SizedBox(height: 4),
                            _statusLine(
                              'Auth',
                              verification['auth']?.toString(),
                              detail: verification['authError']?.toString(),
                            ),
                            _statusLine(
                              'users',
                              verification['usersDoc']?.toString(),
                              detail: verification['usersDocError']?.toString(),
                            ),
                            _statusLine(
                              'providers',
                              verification['providerDoc']?.toString(),
                              detail: verification['providerDocError']
                                  ?.toString(),
                            ),
                            _autoLoginStatusLine(
                              (verification['autoLogin'] ??
                                      verification['loginToken'])
                                  ?.toString(),
                              detail:
                                  (verification['autoLoginError'] ??
                                          verification['loginTokenError'])
                                      ?.toString(),
                            ),
                            if ((result?['errorMessage']?.toString() ?? '')
                                .isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  result!['errorMessage'].toString(),
                                  style: TextStyle(
                                    color: AppTheme.textCream.withValues(
                                      alpha: 0.55,
                                    ),
                                    fontSize: 11,
                                  ),
                                ),
                              ),
                            if (finalStatus != null && finalStatus.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 4),
                                child: Text(
                                  'Final: $finalStatus',
                                  style: TextStyle(
                                    color: finalStatus == 'Çalışır'
                                        ? Colors.greenAccent
                                        : Colors.orangeAccent,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                          ],
                        ],
                      ),
                    );
                  }),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),
          _sectionCard(
            title: 'Süper Test Hesabı',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                FilledButton(
                  onPressed: _loading
                      ? null
                      : () => _runCallable('createOrRepairSuperTestAccount'),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('Süper Test Hesabını Oluştur / Onar'),
                ),
                const SizedBox(height: 8),
                Text(
                  'Tek girişle müşteri, normal usta ve saha keşif operatörü '
                  'test hesabını hazırlar.\n'
                  'Süper Test: ${TestAccountConstants.superTestEmail}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.75),
                    fontSize: 12.5,
                    height: 1.35,
                  ),
                ),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: (_loading || !_testLoginAvailable)
                      ? null
                      : () => _loginAsTest(
                          targetEmail: TestAccountConstants.superTestEmail,
                          selectedMode: AppUserMode.customer,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Süper Test Hesabına Geç'),
                ),
                if (!_testLoginAvailable)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(
                      'Yalnızca yerel geliştirme ortamında çalışır (localhost).',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.6),
                        fontSize: 12,
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () => _runCallable('removeLegacyTestAccounts'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Eski Test Hesaplarını Kaldır'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading ? null : _repairStuckDiscovery,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Takılmış Keşif Talebini Onar'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          _sectionCard(
            title: 'Ön Lansman İşlem Sıfırlama',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Onaylı test/ön lansman işlem kayıtlarını siler. '
                  'Üyeler, kimlikler, onaylar, kataloglar ve yasal şablonlar korunur. '
                  'Önce kuru çalıştırma yapın.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    height: 1.35,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  onPressed: _loading ? null : _runPrelaunchDryRun,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('1) Kuru çalıştırma (silme yok)'),
                ),
                const SizedBox(height: 8),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _prelaunchConfirmChecked,
                  onChanged: _loading
                      ? null
                      : (v) => setState(
                          () => _prelaunchConfirmChecked = v ?? false,
                        ),
                  title: Text(
                    'Kuru özeti inceledim; yalnızca SAFE test kayıtları silinsin.',
                    style: TextStyle(color: AppTheme.textCream, fontSize: 13),
                  ),
                  controlAffinity: ListTileControlAffinity.leading,
                  activeColor: AppTheme.accentMustard,
                ),
                OutlinedButton(
                  onPressed: _loading ? null : _runPrelaunchExecute,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.orangeAccent,
                    side: const BorderSide(color: Colors.orangeAccent),
                  ),
                  child: const Text('2) Onaylı sıfırlamayı yürüt'),
                ),
                const SizedBox(height: 6),
                Text(
                  'Eski “Tüm Test Verilerini Temizle” yerine bu akışı kullanın.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
          if (_prelaunchDryRun != null) ...[
            const SizedBox(height: 12),
            _prelaunchSummaryCard(
              _prelaunchDryRun!,
              title: 'Kuru çalıştırma özeti',
            ),
          ],
          if (_prelaunchResult != null) ...[
            const SizedBox(height: 12),
            _prelaunchSummaryCard(_prelaunchResult!, title: 'Sıfırlama sonucu'),
          ],
          const SizedBox(height: 16),
          _sectionCard(
            title: 'Destek Kaydı Geçmiş Veri Bakımı',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Ses kaydı linki (recordingUrl) alanı 12.10.2026\'da eklendi — '
                  'bu tarihten önceki sesli YZ aramalarında mevcut '
                  'konuşma kimliğinden yeniden hesaplanır (ElevenLabs\'a tekrar '
                  'istek atılmaz, tahmin yapılmaz). Ayrıca kaç usta onboarding '
                  'araması kaydı bulunduğunu da gösterir — bugün tüm kademelerde '
                  '"call" kapalı olduğu için bu sayı 0 çıkması beklenir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    height: 1.35,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  onPressed: _loading ? null : _runVoiceRecordingBackfill,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('Ses Kaydı Linklerini Geçmişe Doldur'),
                ),
                if (_voiceBackfillResult != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Tarandı: ${_voiceBackfillResult!['scanned'] ?? '—'} · '
                    'Güncellendi: ${_voiceBackfillResult!['updated'] ?? '—'} · '
                    'Usta onboarding arama kaydı: '
                    '${_voiceBackfillResult!['providerOnboardingCallCasesFound'] ?? '—'}',
                    style: TextStyle(color: AppTheme.textCream, height: 1.4),
                  ),
                ],
                const SizedBox(height: 16),
                Text(
                  'Bekleyen destek kayıtlarını şimdi işle: geri arama isteyeni '
                  'AI arar, istemeyene AI otomatik bildirim/SMS gönderir. '
                  'Zaten aranmış/mesaj atılmış kayıtlara dokunmaz — birden '
                  'fazla kez basmak güvenlidir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    height: 1.35,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  onPressed: _loading ? null : _runProcessPendingSupportCases,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('Bekleyen Destek Kayıtlarını Şimdi İşle'),
                ),
                if (_pendingSupportResult != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Tarandı: ${_pendingSupportResult!['scanned'] ?? '—'} · '
                    'Arandı: ${_pendingSupportResult!['calledCount'] ?? '—'} · '
                    'Mesaj/bildirim: ${_pendingSupportResult!['messagedCount'] ?? '—'} · '
                    'Telefon eksik: ${_pendingSupportResult!['skippedNoPhoneCount'] ?? '—'}',
                    style: TextStyle(color: AppTheme.textCream, height: 1.4),
                  ),
                ],
                const SizedBox(height: 16),
                Text(
                  'Bekleyen usta/keşif operatörü başvuru mülakatlarını şimdi '
                  'ara: her başvuru kaydı için mevcut telefon numarasını '
                  'kullanıcı profilinden tazeleyip AI mülakat araması yapar. '
                  'Zaten aranmış kayıtlara dokunmaz — birden fazla kez basmak '
                  'güvenlidir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    height: 1.35,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 10),
                FilledButton(
                  onPressed: _loading
                      ? null
                      : _runProcessPendingProviderApplications,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('Bekleyen Usta Başvuru Mülakatlarını Şimdi Ara'),
                ),
                if (_pendingProviderApplicationResult != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Tarandı: ${_pendingProviderApplicationResult!['scanned'] ?? '—'} · '
                    'Arandı: ${_pendingProviderApplicationResult!['calledCount'] ?? '—'} · '
                    'Telefon eksik: ${_pendingProviderApplicationResult!['skippedNoPhoneCount'] ?? '—'}',
                    style: TextStyle(color: AppTheme.textCream, height: 1.4),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),
          _sectionCard(
            title: 'Gelişmiş Teknik Araçlar',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Basit Akış Testi ekranı: persona, beklenen işlem, teşhis ve aktif işe git.',
                  style: TextStyle(color: AppTheme.textCream, height: 1.35),
                ),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const SuperTestFlowScreen(),
                            ),
                          );
                        },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Süper Test Durumunu Kontrol Et'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  const TeamSystemTestCenterScreen(),
                            ),
                          );
                        },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Ekip Sistemi Test Merkezi'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  const ProjectArchitectureTestCenterScreen(),
                            ),
                          );
                        },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Proje Mimarisi Test Merkezi'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  const ProviderAuthTestCenterScreen(),
                            ),
                          );
                        },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Usta Yetki ve Çoklu Ekip Test Merkezi'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) =>
                                  const ContractEngineTestCenterScreen(),
                            ),
                          );
                        },
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: const Text('Sözleşme ve Hukuki Kayıt Test Merkezi'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () => setState(
                          () => _showTechnicalDetails = !_showTechnicalDetails,
                        ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(
                      color: AppTheme.accentMustard.withValues(alpha: 0.6),
                    ),
                  ),
                  child: Text(
                    _showTechnicalDetails
                        ? 'Teknik Ayrıntıları Gizle'
                        : 'Teknik Ayrıntıları Göster',
                  ),
                ),
                if (_showTechnicalDetails) ...[
                  const SizedBox(height: 10),
                  Text(
                    'UID: ${FirebaseAuth.instance.currentUser?.uid ?? "—"}\n'
                    'Son hata: ${_error ?? "—"}',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.8),
                      fontSize: 12,
                      height: 1.4,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),
          _sectionCard(
            title: 'Test Bilgileri',
            child: Text(
              kReleaseMode
                  ? 'Release derlemesinde test şifresi gösterilmez.\n'
                        'Test verileri muhasebe toplamlarına varsayılan olarak dahil edilmez.'
                  : 'Test şifresi yalnızca debug/profile derlemelerinde kullanılabilir.\n'
                        'Test verileri muhasebe toplamlarına varsayılan olarak dahil edilmez.',
              style: TextStyle(color: AppTheme.textCream, height: 1.5),
            ),
          ),
        ],
      ),
    );
  }

  Widget _sectionCard({required String title, required Widget child}) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 18,
            ),
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}
