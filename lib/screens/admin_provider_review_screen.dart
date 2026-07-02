import 'package:flutter/material.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';

class AdminProviderReviewScreen extends ConsumerStatefulWidget {
  const AdminProviderReviewScreen({super.key});

  @override
  ConsumerState<AdminProviderReviewScreen> createState() => _AdminProviderReviewScreenState();
}

class _AdminProviderReviewScreenState extends ConsumerState<AdminProviderReviewScreen> {
  final Set<String> _processingUids = {};

  Future<void> _runAction({
    required UserModel provider,
    required String actionLabel,
    required Future<void> Function() action,
  }) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(actionLabel, style: const TextStyle(color: AppTheme.textCream)),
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
        showThemedSnackBar(context, '$actionLabel işlemi kaydedildi.', type: FeedbackType.success);
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(context, 'İşlem başarısız: $e', type: FeedbackType.error);
      }
    } finally {
      if (mounted) setState(() => _processingUids.remove(provider.uid));
    }
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: const Text('Usta Başvuru İnceleme'),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
      ),
      body: Column(
        children: [
          Padding(
            padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 12.h),
            child: _buildInfoPanel(
              colorScheme,
              'Onaylanan usta yalnızca seçili hizmet bölgeleri ve uzmanlıklarında iş alabilir.',
            ),
          ),
          Expanded(
            child: pendingAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, stack) => Center(
                child: Padding(
                  padding: EdgeInsets.all(24.w),
                  child: Text(
                    'Başvurular yüklenemedi: $err',
                    style: TextStyle(color: colorScheme.error),
                    textAlign: TextAlign.center,
                  ),
                ),
              ),
              data: (providers) {
                if (providers.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: EdgeInsets.all(32.w),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.inbox_outlined, size: 56.sp, color: AppTheme.secondaryGrey),
                          SizedBox(height: 12.h),
                          Text(
                            'Ön incelemede başvuru yok',
                            style: TextStyle(
                              color: colorScheme.onBackground,
                              fontWeight: FontWeight.w600,
                              fontSize: 16.sp,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }

                return ListView.separated(
                  padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 24.h),
                  itemCount: providers.length,
                  separatorBuilder: (_, __) => SizedBox(height: 14.h),
                  itemBuilder: (context, index) {
                    return _buildApplicationCard(colorScheme, providers[index]);
                  },
                );
              },
            ),
          ),
        ],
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
          Icon(Icons.verified_user_outlined, color: AppTheme.accentMustard, size: 22.sp),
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

  Widget _buildApplicationCard(ColorScheme colorScheme, UserModel provider) {
    final isProcessing = _processingUids.contains(provider.uid);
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
                backgroundImage: provider.photoUrl != null ? NetworkImage(provider.photoUrl!) : null,
                child: provider.photoUrl == null
                    ? Text(
                        (provider.displayName ?? provider.email).trim().isNotEmpty
                            ? (provider.displayName ?? provider.email).trim()[0].toUpperCase()
                            : 'U',
                        style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.bold),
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
                      style: TextStyle(color: AppTheme.accentMustard, fontSize: 12.sp, fontWeight: FontWeight.w600),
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
                  style: TextStyle(color: AppTheme.accentMustard, fontSize: 11.sp, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
          SizedBox(height: 14.h),
          _detailRow('Telefon', provider.phoneNumber ?? '—'),
          _detailRow('E-posta', provider.email),
          _detailRow('Ana uzmanlık', provider.primaryCategory ?? provider.profession ?? '—'),
          _detailRow(
            'Ek uzmanlıklar',
            provider.extraServiceCategories.isEmpty ? '—' : provider.extraServiceCategories.join(', '),
          ),
          _detailRow('Hizmet ili', provider.serviceCity ?? '—'),
          _detailRow(
            'Hizmet ilçeleri',
            provider.serviceDistricts?.join(', ') ?? '—',
          ),
          _detailRow('Deneyim', provider.experienceYears != null ? '${provider.experienceYears} yıl' : '—'),
          _detailRow('Acil işler', _yesNo(provider.acceptsEmergencyJobs)),
          _detailRow('Keşif işleri', _yesNo(provider.acceptsDiscoveryJobs)),
          _detailRow('Planlı işler', _yesNo(provider.acceptsScheduledJobs)),
          if (provider.bio != null && provider.bio!.trim().isNotEmpty) ...[
            SizedBox(height: 8.h),
            Text('Tanıtım', style: _labelStyle()),
            SizedBox(height: 4.h),
            Text(
              provider.bio!.trim(),
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.9), fontSize: 13.sp, height: 1.45),
            ),
          ],
          SizedBox(height: 10.h),
          Text('Belge Onayları', style: _labelStyle()),
          SizedBox(height: 6.h),
          _docStatus('Mesleki yeterlilik / sertifika', docs['qualificationCertificateConfirmed'] == true),
          _docStatus('Kimlik doğrulama', docs['identityDocumentConfirmed'] == true),
          _docStatus('Portföy / iş fotoğrafları', docs['portfolioPhotosConfirmed'] == true),
          _docStatus('Vergi levhası (opsiyonel)', docs['taxPlateProvided'] == true, optional: true),
          _docStatus('Oda kaydı (opsiyonel)', docs['chamberRegistrationProvided'] == true, optional: true),
          if ((referenceName ?? '').isNotEmpty || (referencePhone ?? '').isNotEmpty) ...[
            SizedBox(height: 8.h),
            _detailRow('Referans adı', referenceName ?? '—'),
            _detailRow('Referans telefon', referencePhone ?? '—'),
          ],
          SizedBox(height: 16.h),
          if (isProcessing)
            const Center(child: CircularProgressIndicator())
          else
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => _runAction(
                      provider: provider,
                      actionLabel: 'Reddet',
                      action: () => ref.read(firestoreServiceProvider).rejectProviderApplication(provider.uid),
                    ),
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
                    onPressed: () => _runAction(
                      provider: provider,
                      actionLabel: 'Askıya Al',
                      action: () => ref.read(firestoreServiceProvider).suspendProviderApplication(provider.uid),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.textCream,
                      side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.5)),
                      padding: EdgeInsets.symmetric(vertical: 12.h),
                    ),
                    child: const Text('Askıya Al'),
                  ),
                ),
                SizedBox(width: 8.w),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () => _runAction(
                      provider: provider,
                      actionLabel: 'Onayla',
                      action: () => ref.read(firestoreServiceProvider).approveProviderApplication(provider.uid),
                    ),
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
              style: TextStyle(color: AppTheme.textCream, fontSize: 13.sp, fontWeight: FontWeight.w600),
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
              optional ? '$label — ${_yesNo(confirmed)}' : '$label — ${_yesNo(confirmed)}',
              style: TextStyle(color: AppTheme.textCream.withOpacity(0.88), fontSize: 12.sp),
            ),
          ),
        ],
      ),
    );
  }

  TextStyle _labelStyle() {
    return TextStyle(color: AppTheme.secondaryGrey, fontSize: 12.sp, fontWeight: FontWeight.w600);
  }

  String _yesNo(bool? value) => value == true ? 'Evet' : 'Hayır';
}
