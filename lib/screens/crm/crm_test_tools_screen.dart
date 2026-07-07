import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/app_mode.dart';
import '../../core/marketplace/provider_job_match_diagnostic.dart';
import '../../core/test_accounts/test_account_routing.dart';
import '../../core/test_accounts/test_account_constants.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import 'crm_access_gate.dart';

bool canManageCrmTestAccounts(StaffModel staff) {
  if (staff.isAdminRole) return true;
  final email = staff.email.trim().toLowerCase();
  return email == 'tolgaadindaar3535@gmail.com' || email == 'cleanza.app@gmail.com';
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
            body: const Padding(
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

  bool _loading = false;
  String? _error;
  List<Map<String, dynamic>> _results = const [];
  String? _matchDiagnosticText;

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
        _matchDiagnosticText = ProviderJobMatchDiagnostic.formatForDisplay(result);
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Eşleşme kontrolü başarısız: $e');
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
      final callable = FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable(name);
      final response = await callable.call();
      final data = Map<String, dynamic>.from(response.data as Map);
      final accounts = (data['accounts'] as List?)
              ?.map((e) => Map<String, dynamic>.from(e as Map))
              .toList() ??
          [];
      if (!mounted) return;
      setState(() => _results = accounts);
      if (showSnackBar) {
        final label = _isHealthCheckCallable(name) ? 'kontrol edildi' : 'onarıldı';
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Test hesapları $label (${data['count'] ?? accounts.length})'),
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

      final healthResponse =
          await functions.httpsCallable('checkSimpleTestAccountsHealth').call();
      final data = Map<String, dynamic>.from(healthResponse.data as Map);
      final accounts = (data['accounts'] as List?)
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

  Future<void> _loginAsTest({
    required String targetEmail,
    required AppUserMode selectedMode,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text('Test hesabına geç', style: TextStyle(color: AppTheme.textCream)),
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
            style: FilledButton.styleFrom(backgroundColor: AppTheme.accentMustard),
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
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 12),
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
          if (detail != null && detail.trim().isNotEmpty && status != 'ok' && status != 'n/a')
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
                  style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7), fontSize: 12),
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
                    side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Test Hesaplarını Kontrol Et'),
                ),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: _loading ? null : _runMatchDiagnostic,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Son İş İçin Usta Eşleşmesini Kontrol Et'),
                ),
                const SizedBox(height: 16),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () => _loginAsTest(
                            targetEmail: TestAccountConstants.customerEmail,
                            selectedMode: AppUserMode.customer,
                          ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Müşteri Olarak Test Et'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () => _loginAsTest(
                            targetEmail: TestAccountConstants.providerEmail,
                            selectedMode: AppUserMode.provider,
                          ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Normal Usta Olarak Test Et'),
                ),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _loading
                      ? null
                      : () => _loginAsTest(
                            targetEmail: TestAccountConstants.discoveryEmail,
                            selectedMode: AppUserMode.provider,
                          ),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.textCream,
                    side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  ),
                  child: const Text('Keşif Ustası Olarak Test Et'),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                ],
                if (_matchDiagnosticText != null) ...[
                  const SizedBox(height: 16),
                  const Text(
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
                  const Text(
                    'Kontrol Sonuçları',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ..._testEmails.map((email) {
                    final result = resultByEmail[email];
                    final verification = result?['verification'] as Map<String, dynamic>?;
                    final finalStatus = verification?['finalStatus']?.toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            email,
                            style: const TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          if (verification != null) ...[
                            const SizedBox(height: 4),
                            _statusLine('Auth', verification['auth']?.toString(),
                                detail: verification['authError']?.toString()),
                            _statusLine('users', verification['usersDoc']?.toString(),
                                detail: verification['usersDocError']?.toString()),
                            _statusLine('providers', verification['providerDoc']?.toString(),
                                detail: verification['providerDocError']?.toString()),
                            _autoLoginStatusLine(
                              (verification['autoLogin'] ?? verification['loginToken'])?.toString(),
                              detail: (verification['autoLoginError'] ??
                                      verification['loginTokenError'])
                                  ?.toString(),
                            ),
                            if ((result?['errorMessage']?.toString() ?? '').isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  result!['errorMessage'].toString(),
                                  style: TextStyle(
                                    color: AppTheme.textCream.withValues(alpha: 0.55),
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
            title: 'Test Bilgileri',
            child: const Text(
              'Test şifresi: CleanzaTest123!\n'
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
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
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
