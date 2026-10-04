import 'package:firebase_core/firebase_core.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../services/firestore_service.dart';
import '../services/admin_operations_service.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';

class AdminProviderReviewScreen extends ConsumerStatefulWidget {
  const AdminProviderReviewScreen({super.key});

  @override
  ConsumerState<AdminProviderReviewScreen> createState() =>
      _AdminProviderReviewScreenState();
}

class _AdminProviderReviewScreenState
    extends ConsumerState<AdminProviderReviewScreen> {
  final Set<String> _processingUids = {};
  final _adminService = AdminOperationsService();
  bool _loadingAccess = true;
  AdminAccessCheckResult? _accessResult;

  Future<String?> _promptRejectReason(UserModel provider) {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text('Reddet', style: TextStyle(color: AppTheme.textCream)),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLines: 3,
          style: TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(
            labelText: 'Ret gerekçesi',
            hintText: 'Örn: Belgeler eksik/geçersiz',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Vazgeç'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, controller.text.trim()),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
            ),
            child: const Text('Reddet'),
          ),
        ],
      ),
    );
  }

  @override
  void initState() {
    super.initState();
    _refreshAdminAccess();
  }

  String _staffUid() {
    return FirebaseAuth.instance.currentUser?.uid ?? '';
  }

  String _errorMessage(Object error) {
    if (error is FirebaseException) {
      if (error.code == 'permission-denied') {
        return 'Bu işlem için yetkiniz bulunmuyor.';
      }
      return 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
    }
    return 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
  }

  Widget _buildStatusPanel(
    ColorScheme colorScheme,
    String message, {
    bool showSpinner = false,
    bool isError = false,
  }) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: isError
            ? Colors.red.shade900.withOpacity(0.22)
            : AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isError
              ? Colors.red.shade400
              : AppTheme.secondaryGrey.withOpacity(0.45),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (showSpinner) ...[
            SizedBox(
              width: 18.w,
              height: 18.w,
              child: const CircularProgressIndicator(strokeWidth: 2),
            ),
            SizedBox(width: 12.w),
          ],
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: isError ? Colors.red.shade100 : colorScheme.onBackground,
                fontSize: 14.sp,
                fontWeight: FontWeight.w600,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPendingApplicationsSection(
    ColorScheme colorScheme,
    AsyncValue<List<UserModel>> pendingAsync,
    String adminUid, {
    required bool canApproveProviders,
  }) {
    return pendingAsync.when(
      loading: () => _buildStatusPanel(
        colorScheme,
        'Loading pending provider applications...',
        showSpinner: true,
      ),
      error: (err, stack) {
        if (_isPermissionDenied(err)) {
          return _buildStatusPanel(
            colorScheme,
            _errorMessage(err),
            isError: true,
          );
        }
        return _buildStatusPanel(
          colorScheme,
          'Error loading applications: ${_errorMessage(err)}',
          isError: true,
        );
      },
      data: (providers) {
        if (providers.isEmpty) {
          return _buildStatusPanel(
            colorScheme,
            'No pending provider applications found.',
          );
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < providers.length; i++) ...[
              _buildApplicationCard(
                colorScheme,
                providers[i],
                adminUid,
                canApproveProviders: canApproveProviders,
              ),
              if (i < providers.length - 1) SizedBox(height: 14.h),
            ],
          ],
        );
      },
    );
  }

  AdminAccessCheckResult _firebaseDebugFields({
    required String adminDocPath,
    String? uid,
    String? email,
    bool docExists = false,
    Map<String, dynamic>? docData,
    dynamic rawIsActive,
    bool isAdmin = false,
    String? firestoreErrorCode,
    String? firestoreErrorMessage,
  }) {
    final options = Firebase.app().options;
    return AdminAccessCheckResult(
      uid: uid,
      email: email,
      adminDocPath: adminDocPath,
      docExists: docExists,
      docData: docData,
      rawIsActive: rawIsActive,
      isAdmin: isAdmin,
      firebaseProjectId: options.projectId,
      firebaseAppId: options.appId,
      firebaseAuthDomain: options.authDomain,
      firestoreErrorCode: firestoreErrorCode,
      firestoreErrorMessage: firestoreErrorMessage,
      firestoreError: firestoreErrorCode != null
          ? '$firestoreErrorCode: ${firestoreErrorMessage ?? ''}'
          : firestoreErrorMessage,
    );
  }

  Future<void> _refreshAdminAccess() async {
    setState(() => _loadingAccess = true);

    try {
      final result = await ref
          .read(firestoreServiceProvider)
          .checkAdminAccess();
      if (!mounted) return;
      setState(() {
        _accessResult = result;
        _loadingAccess = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _accessResult = AdminAccessCheckResult(
          adminDocPath: 'staff/<error>',
          docExists: false,
          isAdmin: false,
          firestoreErrorMessage: 'Staff erişim sonucu alınamadı: $e',
        );
        _loadingAccess = false;
      });
    }
  }

  bool _isPermissionDenied(Object error) {
    if (error is FirebaseException) return error.code == 'permission-denied';
    return error.toString().contains('permission-denied');
  }

  String _permissionErrorMessage() {
    final uid = _accessResult?.uid ?? FirebaseAuth.instance.currentUser?.uid;
    return 'Firestore erişimi reddedildi. staff/$uid kaydının isActive: true ve canReviewProviders izninin açık olduğundan emin olun.';
  }

  Future<void> _runAction({
    required UserModel provider,
    required String actionLabel,
    required Future<void> Function() action,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(
          actionLabel,
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          '${provider.displayName ?? provider.email} için "$actionLabel" işlemini uygulamak istiyor musun?',
          style: TextStyle(color: AppTheme.textCream.withOpacity(0.85)),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Vazgeç'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(context, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
            ),
            child: const Text('Onayla'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    setState(() => _processingUids.add(provider.uid));
    try {
      await action();
      if (mounted) {
        showThemedSnackBar(
          context,
          '$actionLabel işlemi kaydedildi.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'İşlem başarısız: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _processingUids.remove(provider.uid));
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;

    if (_loadingAccess) {
      return _buildAccessScaffold(
        colorScheme: colorScheme,
        child: const Center(child: CircularProgressIndicator()),
      );
    }

    final access = _accessResult;
    if (access == null) {
      return _buildAccessScaffold(
        colorScheme: colorScheme,
        child: _buildLockedAccessBody(
          colorScheme,
          access: const AdminAccessCheckResult(
            adminDocPath: 'staff/<unknown>',
            docExists: false,
            isAdmin: false,
            firestoreError: 'Admin erişim sonucu alınamadı.',
          ),
        ),
      );
    }

    if (access.isAdmin && access.uid != null) {
      return _buildReviewScaffold(
        colorScheme,
        access.uid!,
        canApproveProviders: access.canApproveProviders,
      );
    }

    return _buildAccessScaffold(
      colorScheme: colorScheme,
      child: _buildLockedAccessBody(colorScheme, access: access),
    );
  }

  Widget _buildAccessScaffold({
    required ColorScheme colorScheme,
    required Widget child,
  }) {
    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Usta Başvuru İnceleme',
      ),
      body: Column(
        children: [
          _buildStaffRouteBanner(),
          Expanded(child: child),
        ],
      ),
    );
  }

  Widget _buildStaffRouteBanner() {
    return Container(
      width: double.infinity,
      color: AppTheme.accentMustard,
      padding: EdgeInsets.symmetric(vertical: 8.h, horizontal: 16.w),
      child: Text(
        'CRM STAFF PANEL',
        textAlign: TextAlign.center,
        style: TextStyle(
          color: AppTheme.backgroundOlive,
          fontWeight: FontWeight.bold,
          fontSize: 12.sp,
          letterSpacing: 1.1,
        ),
      ),
    );
  }

  Widget _buildLockedAccessBody(
    ColorScheme colorScheme, {
    required AdminAccessCheckResult access,
  }) {
    final title = access.isPermissionDenied
        ? 'Firestore erişimi reddedildi'
        : access.uid == null
        ? 'Oturum gerekli'
        : 'Erişim kilitli';
    final message = access.isPermissionDenied
        ? 'staff/${access.uid ?? '<uid>'} belgesi okunamadı veya canReviewProviders izni yok.'
        : access.uid == null
        ? 'Bu ekran yalnızca Cleanza yetkilileri içindir. Devam etmek için giriş yapın.'
        : 'Bu ekran yalnızca Cleanza yetkilileri içindir.';

    return SingleChildScrollView(
      padding: EdgeInsets.all(28.w),
      child: Column(
        children: [
          if (access.isPermissionDenied)
            Container(
              width: double.infinity,
              margin: EdgeInsets.only(bottom: 16.h),
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: Colors.red.shade900.withOpacity(0.35),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.red.shade400),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'permission-denied',
                    style: TextStyle(
                      color: Colors.red.shade200,
                      fontWeight: FontWeight.bold,
                      fontSize: 14.sp,
                    ),
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    access.firestoreErrorMessage ??
                        access.firestoreError ??
                        'Firestore read denied',
                    style: TextStyle(
                      color: Colors.red.shade100,
                      fontSize: 12.sp,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          Container(
            width: double.infinity,
            padding: EdgeInsets.all(24.w),
            decoration: BoxDecoration(
              color: AppTheme.surfaceOlive,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: AppTheme.accentMustard.withOpacity(0.35),
              ),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.lock_outline,
                  size: 48.sp,
                  color: AppTheme.accentMustard,
                ),
                SizedBox(height: 16.h),
                Text(
                  title,
                  style: TextStyle(
                    color: colorScheme.onBackground,
                    fontWeight: FontWeight.bold,
                    fontSize: 18.sp,
                  ),
                  textAlign: TextAlign.center,
                ),
                SizedBox(height: 12.h),
                Text(
                  message,
                  style: TextStyle(
                    color: colorScheme.onBackground.withOpacity(0.85),
                    fontSize: 14.sp,
                    height: 1.5,
                  ),
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
          SizedBox(height: 16.h),
          _buildAdminDebugBox(colorScheme, access),
          SizedBox(height: 16.h),
          OutlinedButton(
            onPressed: _refreshAdminAccess,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppTheme.textCream,
              side: BorderSide(color: AppTheme.accentMustard.withOpacity(0.5)),
            ),
            child: const Text('Yetkiyi Yeniden Kontrol Et'),
          ),
        ],
      ),
    );
  }

  Widget _buildAdminDebugBox(
    ColorScheme colorScheme,
    AdminAccessCheckResult access,
  ) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive.withOpacity(0.55),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.45)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Admin Debug (geçici)',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.bold,
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 10.h),
          _debugLine(
            'Firebase.app().options.projectId',
            access.firebaseProjectId ?? 'null',
          ),
          _debugLine(
            'Firebase.app().options.appId',
            access.firebaseAppId ?? 'null',
          ),
          _debugLine(
            'Firebase.app().options.authDomain',
            access.firebaseAuthDomain ?? 'null',
          ),
          _debugLine('exact admin doc path used', access.adminDocPath),
          _debugLine('uid', access.uid ?? 'null'),
          _debugLine('email', access.email ?? 'null'),
          _debugLine('admin doc exists', access.docExists.toString()),
          _debugLine('admin doc data', access.docData?.toString() ?? 'null'),
          _debugLine(
            'Firestore error code',
            access.firestoreErrorCode ?? 'none',
          ),
          _debugLine(
            'Firestore error message',
            access.firestoreErrorMessage ?? 'none',
          ),
          _debugLine('resolved isAdmin', access.isAdmin.toString()),
          _debugLine(
            'resolved canApproveProviders',
            access.canApproveProviders.toString(),
          ),
        ],
      ),
    );
  }

  Widget _debugLine(String label, String value) {
    return Padding(
      padding: EdgeInsets.only(bottom: 6.h),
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
          Text(
            value,
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 12.sp,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildReviewScaffold(
    ColorScheme colorScheme,
    String staffUid, {
    required bool canApproveProviders,
  }) {
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Usta Başvuru İnceleme',
      ),
      body: SingleChildScrollView(
        padding: EdgeInsets.only(bottom: 24.h),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _buildStaffRouteBanner(),
            Padding(
              padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 0),
              child: _buildInfoPanel(
                colorScheme,
                canApproveProviders
                    ? 'Onaylanan usta yalnızca seçili hizmet bölgeleri ve uzmanlıklarında iş alabilir.'
                    : 'Bu işlem için aktif Cleanza yetkili kaydı gerekir.',
              ),
            ),
            Padding(
              padding: EdgeInsets.fromLTRB(20.w, 16.h, 20.w, 10.h),
              child: Text(
                'Pending Provider Applications',
                style: TextStyle(
                  color: colorScheme.onBackground,
                  fontWeight: FontWeight.bold,
                  fontSize: 18.sp,
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.symmetric(horizontal: 20.w),
              child: _buildPendingApplicationsSection(
                colorScheme,
                pendingAsync,
                staffUid,
                canApproveProviders: canApproveProviders,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoPanel(ColorScheme colorScheme, String text) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withOpacity(0.12),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.45)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.verified_user_outlined,
            color: AppTheme.accentMustard,
            size: 22.sp,
          ),
          SizedBox(width: 10.w),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: colorScheme.onBackground.withOpacity(0.92),
                fontSize: 13.sp,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildApplicationCard(
    ColorScheme colorScheme,
    UserModel provider,
    String adminUid, {
    required bool canApproveProviders,
  }) {
    final isProcessing = _processingUids.contains(provider.uid);
    final actionsEnabled = canApproveProviders && !isProcessing;
    final docs = provider.providerDocuments ?? {};
    final referenceName = docs['referenceName']?.toString();
    final referencePhone = docs['referencePhone']?.toString();

    return Container(
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 22.r,
                backgroundColor: AppTheme.backgroundOlive,
                backgroundImage: provider.photoUrl != null
                    ? NetworkImage(provider.photoUrl!)
                    : null,
                child: provider.photoUrl == null
                    ? Text(
                        (provider.displayName ?? provider.email)
                                .trim()
                                .isNotEmpty
                            ? (provider.displayName ?? provider.email)
                                  .trim()[0]
                                  .toUpperCase()
                            : 'U',
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.bold,
                        ),
                      )
                    : null,
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      provider.displayName?.trim().isNotEmpty == true
                          ? provider.displayName!.trim()
                          : 'İsimsiz Usta',
                      style: TextStyle(
                        color: colorScheme.onBackground,
                        fontWeight: FontWeight.bold,
                        fontSize: 16.sp,
                      ),
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      provider.providerTierLabel,
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontSize: 12.sp,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 4.h),
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard.withOpacity(0.15),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  'Ön inceleme',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontSize: 11.sp,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),
          _detailRow('Telefon', provider.phoneNumber ?? '—'),
          _detailRow('E-posta', provider.email),
          _detailRow(
            'Ana uzmanlık',
            provider.primaryCategory ?? provider.profession ?? '—',
          ),
          _detailRow(
            'Ek uzmanlıklar',
            provider.extraServiceCategories.isEmpty
                ? '—'
                : provider.extraServiceCategories.join(', '),
          ),
          _detailRow('Hizmet ili', provider.serviceCity ?? '—'),
          _detailRow(
            'Hizmet ilçeleri',
            provider.serviceDistricts?.join(', ') ?? '—',
          ),
          _detailRow(
            'Deneyim',
            provider.experienceYears != null
                ? '${provider.experienceYears} yıl'
                : '—',
          ),
          _detailRow('Acil işler', _yesNo(provider.acceptsEmergencyJobs)),
          _detailRow('Keşif işleri', _yesNo(provider.acceptsDiscoveryJobs)),
          _detailRow('Planlı işler', _yesNo(provider.acceptsScheduledJobs)),
          if (provider.bio != null && provider.bio!.trim().isNotEmpty) ...[
            SizedBox(height: 8.h),
            Text('Tanıtım', style: _labelStyle()),
            SizedBox(height: 4.h),
            Text(
              provider.bio!.trim(),
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.9),
                fontSize: 13.sp,
                height: 1.45,
              ),
            ),
          ],
          SizedBox(height: 10.h),
          Text('Belge Onayları', style: _labelStyle()),
          SizedBox(height: 6.h),
          _docStatus(
            'Mesleki yeterlilik / sertifika',
            docs['qualificationCertificateConfirmed'] == true,
          ),
          _docStatus(
            'Kimlik doğrulama',
            docs['identityDocumentConfirmed'] == true,
          ),
          _docStatus(
            'Portföy / iş fotoğrafları',
            docs['portfolioPhotosConfirmed'] == true,
          ),
          _docStatus(
            'Vergi levhası (opsiyonel)',
            docs['taxPlateProvided'] == true,
            optional: true,
          ),
          _docStatus(
            'Oda kaydı (opsiyonel)',
            docs['chamberRegistrationProvided'] == true,
            optional: true,
          ),
          if ((referenceName ?? '').isNotEmpty ||
              (referencePhone ?? '').isNotEmpty) ...[
            SizedBox(height: 8.h),
            _detailRow('Referans adı', referenceName ?? '—'),
            _detailRow('Referans telefon', referencePhone ?? '—'),
          ],
          if (!canApproveProviders) ...[
            SizedBox(height: 12.h),
            Text(
              'Bu işlem için aktif Cleanza yetkili kaydı gerekir.',
              style: TextStyle(
                color: Colors.amber.shade200,
                fontSize: 12.sp,
                height: 1.4,
              ),
            ),
          ],
          SizedBox(height: 16.h),
          if (isProcessing)
            const Center(child: CircularProgressIndicator())
          else
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: actionsEnabled
                        ? () async {
                            final reason = await _promptRejectReason(provider);
                            if (reason == null || reason.isEmpty || !mounted) {
                              return;
                            }
                            await _runAction(
                              provider: provider,
                              actionLabel: 'Reddet',
                              action: () => _adminService
                                  .setProviderAccountStatus(
                                    providerId: provider.uid,
                                    status: 'rejected',
                                    reason: reason,
                                  ),
                            );
                          }
                        : null,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.red.shade300,
                      side: BorderSide(color: Colors.red.withOpacity(0.45)),
                      padding: EdgeInsets.symmetric(vertical: 12.h),
                    ),
                    child: const Text('Reddet'),
                  ),
                ),
                SizedBox(width: 8.w),
                Expanded(
                  child: OutlinedButton(
                    onPressed: actionsEnabled
                        ? () => _runAction(
                            provider: provider,
                            actionLabel: 'Askıya Al',
                            action: () => ref
                                .read(firestoreServiceProvider)
                                .suspendProviderApplication(
                                  uid: provider.uid,
                                  adminUid: adminUid,
                                ),
                          )
                        : null,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.textCream,
                      side: BorderSide(
                        color: AppTheme.secondaryGrey.withOpacity(0.5),
                      ),
                      padding: EdgeInsets.symmetric(vertical: 12.h),
                    ),
                    child: const Text('Askıya Al'),
                  ),
                ),
                SizedBox(width: 8.w),
                Expanded(
                  child: ElevatedButton(
                    onPressed: actionsEnabled
                        ? () => _runAction(
                            provider: provider,
                            actionLabel: 'Onayla',
                            action: () => _adminService.setProviderAccountStatus(
                              providerId: provider.uid,
                              status: 'approved',
                            ),
                          )
                        : null,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      foregroundColor: AppTheme.backgroundOlive,
                      padding: EdgeInsets.symmetric(vertical: 12.h),
                    ),
                    child: const Text('Onayla'),
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _detailRow(String label, String value) {
    return Padding(
      padding: EdgeInsets.only(bottom: 6.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 118.w,
            child: Text(label, style: _labelStyle()),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 13.sp,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _docStatus(String label, bool confirmed, {bool optional = false}) {
    return Padding(
      padding: EdgeInsets.only(bottom: 4.h),
      child: Row(
        children: [
          Icon(
            confirmed ? Icons.check_circle_outline : Icons.cancel_outlined,
            size: 16.sp,
            color: confirmed ? AppTheme.accentMustard : AppTheme.secondaryGrey,
          ),
          SizedBox(width: 6.w),
          Expanded(
            child: Text(
              optional
                  ? '$label — ${_yesNo(confirmed)}'
                  : '$label — ${_yesNo(confirmed)}',
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.88),
                fontSize: 12.sp,
              ),
            ),
          ),
        ],
      ),
    );
  }

  TextStyle _labelStyle() {
    return TextStyle(
      color: AppTheme.secondaryGrey,
      fontSize: 12.sp,
      fontWeight: FontWeight.w600,
    );
  }

  String _yesNo(bool? value) => value == true ? 'Evet' : 'Hayır';
}
