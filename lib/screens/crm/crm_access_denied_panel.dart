import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/crm/crm_staff_access.dart';
import '../../core/debug/crm_firebase_debug_info.dart';
import '../../core/routing/staff_routing.dart';
import '../../core/theme/app_theme.dart';
import '../../screens/login_screen.dart';

/// TEMP DEV DEBUG - REMOVE BEFORE PRODUCTION.
class CrmAccessDeniedPanel extends ConsumerStatefulWidget {
  const CrmAccessDeniedPanel({
    super.key,
    required this.resolution,
    this.title = 'Bu alan yalnızca aktif Cleanza personeli içindir.',
    this.showDiagnostics = false,
  });

  final StaffRouteResolution resolution;
  final String title;
  final bool showDiagnostics;

  @override
  ConsumerState<CrmAccessDeniedPanel> createState() =>
      _CrmAccessDeniedPanelState();
}

class _CrmAccessDeniedPanelState extends ConsumerState<CrmAccessDeniedPanel> {
  bool _actionInProgress = false;
  CrmStaffAccessResult? _lastActionResult;

  Future<void> _devCreateStaffDoc() async {
    if (kReleaseMode) return;
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;

    setState(() {
      _actionInProgress = true;
      _lastActionResult = null;
    });

    try {
      final result = await CrmStaffAccessService.devCreateStaffDocForCurrentUid(
        user,
      );
      if (!mounted) return;
      setState(() {
        _lastActionResult = result;
        _actionInProgress = false;
      });
      if (result.canAccessCrm) {
        ref.invalidate(crmStaffAccessProvider);
        ref.invalidate(staffRouteResolutionProvider);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _actionInProgress = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final resolution = widget.resolution;
    final access = resolution.accessResult;
    final diagnostics = access?.diagnostics;
    CrmFirebaseDebugInfo? firebaseDebug;
    try {
      firebaseDebug = CrmFirebaseDebugInfo.fromCurrentApp();
    } catch (e) {
      debugPrint(
        '[CrmAccessDeniedPanel] firebase debug skipped: ${e.runtimeType}',
      );
    }
    final showDiagnostics = widget.showDiagnostics && kDebugMode;

    resolution.logDebug(source: 'CrmAccessDeniedPanel');
    if (showDiagnostics) {
      diagnostics?.logToConsole();
    }

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.all(20.w),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (showDiagnostics) ...[
                Text(
                  'TEMP DEV DEBUG - REMOVE BEFORE PRODUCTION',
                  style: TextStyle(
                    color: Colors.orange.shade200,
                    fontWeight: FontWeight.bold,
                    fontSize: 12.sp,
                  ),
                ),
                SizedBox(height: 12.h),
              ],
              Icon(
                Icons.lock_outline,
                size: 48.sp,
                color: AppTheme.accentMustard,
              ),
              SizedBox(height: 12.h),
              Text(
                widget.title,
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.bold,
                  fontSize: 18.sp,
                ),
              ),
              if (access != null && showDiagnostics) ...[
                SizedBox(height: 8.h),
                _debugBlock('access decision', access.reason),
              ],
              if (!showDiagnostics) ...[
                SizedBox(height: 16.h),
                Text(
                  'Müşteri veya usta hesabınızla giriş yaptıysanız CRM alanına erişemezsiniz. '
                  'Uygulamanın ana ekranına dönmek için çıkış yapıp tekrar giriş yapın.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 14.sp,
                    height: 1.4,
                  ),
                ),
              ],
              if (showDiagnostics) ...[
                SizedBox(height: 16.h),
                _sectionTitle('Firebase config'),
                if (firebaseDebug != null) ...[
                  _debugBlock(
                    'Firebase.app().options.projectId',
                    firebaseDebug.projectId,
                  ),
                  _debugBlock(
                    'Firebase.app().options.appId',
                    firebaseDebug.appId,
                  ),
                  _debugBlock(
                    'Firebase.app().options.authDomain',
                    firebaseDebug.authDomain,
                  ),
                  _debugBlock(
                    'FirebaseFirestore.instance.app.options.projectId',
                    firebaseDebug.firestoreInstanceProjectId,
                  ),
                  _debugBlock(
                    'Firestore databaseId',
                    firebaseDebug.firestoreDatabaseId,
                  ),
                ],
                if (diagnostics != null) ...[
                  _sectionTitle('1. Exact UID document read (server)'),
                  _debugUidRead(diagnostics.uidRead),
                  _sectionTitle(
                    '1b. FirebaseFirestore.instance UID read (server)',
                  ),
                  _debugUidRead(diagnostics.defaultInstanceUidRead),
                  _sectionTitle('2. Email lookup (server)'),
                  _debugBlock(
                    'query success',
                    '${diagnostics.emailQuery.success}',
                  ),
                  _debugBlock(
                    'Firestore error',
                    diagnostics.emailQuery.errorCode == null
                        ? 'none'
                        : '${diagnostics.emailQuery.errorCode}: ${diagnostics.emailQuery.errorMessage ?? ''}',
                  ),
                  for (final match in diagnostics.emailQuery.matches) ...[
                    _debugBlock('match doc.id', match.docId),
                    _debugBlock('match doc.id length', '${match.docIdLength}'),
                    _debugBlock(
                      'match doc.id codeUnits',
                      '${match.docIdCodeUnits}',
                    ),
                    _debugBlock('match doc.data', '${match.data}'),
                    _debugBlock(
                      'doc.id == currentUser.uid',
                      '${match.docIdEqualsAuthUid}',
                    ),
                  ],
                  if (diagnostics.emailQuery.matches.isEmpty)
                    _debugBlock('email matches', 'none'),
                  _sectionTitle('3. Staff collection probe limit(10) (server)'),
                  _debugBlock(
                    'query success',
                    '${diagnostics.collectionProbe.success}',
                  ),
                  _debugBlock(
                    'Firestore error',
                    diagnostics.collectionProbe.errorCode == null
                        ? 'none'
                        : '${diagnostics.collectionProbe.errorCode}: ${diagnostics.collectionProbe.errorMessage ?? ''}',
                  ),
                  _debugBlock(
                    'document ids',
                    diagnostics.collectionProbe.docs
                            .map((d) => d.docId)
                            .join(', ')
                            .isEmpty
                        ? 'none'
                        : diagnostics.collectionProbe.docs
                              .map((d) => d.docId)
                              .join(', '),
                  ),
                  for (final doc in diagnostics.collectionProbe.docs) ...[
                    _debugBlock('probe id', doc.docId),
                    _debugBlock('probe id length', '${doc.docIdLength}'),
                    _debugBlock('probe id codeUnits', '${doc.docIdCodeUnits}'),
                    _debugBlock('probe data', '${doc.data}'),
                  ],
                ] else ...[
                  _sectionTitle('Summary'),
                  _debugBlock('currentUser.uid', resolution.uid),
                  _debugBlock('currentUser.email', resolution.email ?? 'null'),
                  _debugBlock('exact staff path used', resolution.staffDocPath),
                  _debugBlock('read source', resolution.readSource),
                  _debugBlock(
                    'snapshot.metadata.isFromCache',
                    '${resolution.isFromCache}',
                  ),
                  _debugBlock(
                    'staff doc exists',
                    '${resolution.staffDocExists}',
                  ),
                  _debugBlock('staff doc data', '${resolution.staffDocData}'),
                  _debugBlock(
                    'Firestore error',
                    resolution.firestoreErrorCode == null
                        ? 'none'
                        : '${resolution.firestoreErrorCode}: ${resolution.firestoreErrorMessage ?? ''}',
                  ),
                ],
                _debugBlock(
                  'final isStaff decision',
                  '${resolution.canAccessCrm}',
                ),
                if (!kReleaseMode) ...[
                  SizedBox(height: 12.h),
                  OutlinedButton(
                    onPressed: _actionInProgress ? null : _devCreateStaffDoc,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.orange.shade200,
                      side: BorderSide(color: Colors.orange.shade400),
                    ),
                    child: _actionInProgress
                        ? SizedBox(
                            width: 18.w,
                            height: 18.w,
                            child: const CircularProgressIndicator(
                              strokeWidth: 2,
                            ),
                          )
                        : const Text('DEV: Create staff doc for current UID'),
                  ),
                ],
                if (_lastActionResult != null) ...[
                  _sectionTitle('DEV action result'),
                  _debugBlock(
                    'write success/failure',
                    _lastActionResult!.canAccessCrm ? 'success' : 'failure',
                  ),
                  _debugBlock(
                    'Firestore error',
                    _lastActionResult!.writeErrorCode == null
                        ? 'none'
                        : '${_lastActionResult!.writeErrorCode}: ${_lastActionResult!.writeErrorMessage ?? ''}',
                  ),
                  _debugBlock(
                    'staff doc exists',
                    '${_lastActionResult!.diagnostics?.uidRead.exists}',
                  ),
                  _debugBlock(
                    'staff doc data',
                    '${_lastActionResult!.diagnostics?.uidRead.data}',
                  ),
                  _debugBlock(
                    'final isStaff decision',
                    '${_lastActionResult!.canAccessCrm}',
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _sectionTitle(String title) {
    return Padding(
      padding: EdgeInsets.only(top: 12.h, bottom: 8.h),
      child: Text(
        title,
        style: TextStyle(
          color: AppTheme.accentMustard,
          fontWeight: FontWeight.w700,
          fontSize: 13.sp,
        ),
      ),
    );
  }

  Widget _debugUidRead(CrmUidStaffReadResult read) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _debugBlock('reader', read.label),
        _debugBlock('exact uid string', read.uid),
        _debugBlock('exact uid length', '${read.uidLength}'),
        _debugBlock('exact uid codeUnits', '${read.uidCodeUnits}'),
        _debugBlock('exact staff path', read.staffPath),
        _debugBlock('exists', '${read.exists}'),
        _debugBlock('data', '${read.data}'),
        _debugBlock('metadata.isFromCache', '${read.isFromCache}'),
        _debugBlock(
          'FirebaseException',
          read.errorCode == null
              ? 'none'
              : '${read.errorCode}: ${read.errorMessage ?? ''}',
        ),
      ],
    );
  }

  Widget _debugBlock(String label, String value) {
    return Container(
      margin: EdgeInsets.only(bottom: 10.h),
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(
              color: AppTheme.secondaryGrey,
              fontSize: 11.sp,
              fontWeight: FontWeight.w600,
            ),
          ),
          SizedBox(height: 4.h),
          SelectableText(
            value,
            style: TextStyle(color: AppTheme.textCream, fontSize: 13.sp),
          ),
        ],
      ),
    );
  }
}

class CrmAuthLoadingScaffold extends StatelessWidget {
  const CrmAuthLoadingScaffold({
    super.key,
    this.message = 'CRM erişimi doğrulanıyor...',
  });

  final String message;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(color: AppTheme.accentMustard),
            SizedBox(height: 16.h),
            Text(
              message,
              style: TextStyle(color: AppTheme.textCream, fontSize: 14.sp),
            ),
          ],
        ),
      ),
    );
  }
}

/// Visible retry surface when CRM staff lookup fails after authentication.
class CrmStaffResolutionErrorPanel extends StatelessWidget {
  const CrmStaffResolutionErrorPanel({
    super.key,
    required this.error,
    this.onRetry,
  });

  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    debugPrint('[CrmStaffResolution] lookup failed: ${error.runtimeType}');
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: EdgeInsets.all(24.w),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.cloud_off_outlined,
                  size: 48.sp,
                  color: AppTheme.accentMustard,
                ),
                SizedBox(height: 16.h),
                Text(
                  'Personel kaydı doğrulanamadı',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 18.sp,
                  ),
                ),
                SizedBox(height: 12.h),
                Text(
                  'Bağlantı veya sunucu yanıtı alınamadı. Lütfen tekrar deneyin.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 14.sp,
                    height: 1.4,
                  ),
                ),
                SizedBox(height: 24.h),
                ElevatedButton(
                  onPressed: onRetry,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                  ),
                  child: const Text('Tekrar Dene'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class CrmStaffLoginEntryScreen extends StatelessWidget {
  const CrmStaffLoginEntryScreen({super.key, required this.requestedRoute});

  final String requestedRoute;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.all(24.w),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight:
                  MediaQuery.sizeOf(context).height -
                  MediaQuery.paddingOf(context).vertical -
                  48.w,
            ),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Icon(
                  Icons.admin_panel_settings_outlined,
                  size: 56.sp,
                  color: AppTheme.accentMustard,
                ),
                SizedBox(height: 20.h),
                Text(
                  'Cleanza Personel / CRM',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 22.sp,
                  ),
                ),
                SizedBox(height: 12.h),
                Text(
                  'CRM alanına erişmek için personel hesabınızla giriş yapın.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    fontSize: 15.sp,
                    height: 1.4,
                  ),
                ),
                SizedBox(height: 28.h),
                ElevatedButton(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const LoginScreen(
                          userType: 'corporate',
                          staffEntry: true,
                        ),
                      ),
                    );
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                    padding: EdgeInsets.symmetric(vertical: 16.h),
                  ),
                  child: const Text('Personel Girişi'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class CrmStaffLoginRequiredPanel extends StatelessWidget {
  const CrmStaffLoginRequiredPanel({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: Center(
        child: Padding(
          padding: EdgeInsets.all(24.w),
          child: Text(
            'CRM alanına erişmek için personel hesabınızla giriş yapın.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppTheme.textCream, fontSize: 16.sp),
          ),
        ),
      ),
    );
  }
}
