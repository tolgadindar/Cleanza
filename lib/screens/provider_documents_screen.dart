import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:image_picker/image_picker.dart';

import '../core/services/provider_document_status.dart';
import '../core/services/service_catalog.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';
import '../widgets/common/media_source_sheet.dart';
import '../widgets/provider/privacy_assurance_card.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

/// Ustanın teklif verebilmek (genel belgeler) ve Rozetli Usta olabilmek
/// (kategoriye özel belgeler) için gerçek dosya yüklediği profil ekranı.
/// Belgeler kabul/reddedilmesi Cleanza ekibi tarafından manuel yapılır —
/// bu ekran sadece yükleme + durum gösterimidir, otomatik bir onay/engelleme
/// mantığı içermez (bkz. provider_offer_eligibility.ts, mevcut
/// providerStatus=='approved' staff-onay akışı zaten teklif vermeyi kilitler).
class ProviderDocumentsScreen extends ConsumerStatefulWidget {
  const ProviderDocumentsScreen({super.key});

  @override
  ConsumerState<ProviderDocumentsScreen> createState() =>
      _ProviderDocumentsScreenState();
}

class _ProviderDocumentsScreenState
    extends ConsumerState<ProviderDocumentsScreen> {
  final Set<String> _uploading = {};
  final Set<String> _submittingCapability = {};

  Future<void> _uploadDocument(UserModel user, String docType) async {
    if (_uploading.contains(docType)) return;
    final picker = ImagePicker();
    final picked = await pickMediaFromSourceChoice(context, picker: picker);
    if (picked == null) return;

    setState(() => _uploading.add(docType));
    try {
      final bytes = await picked.readAsBytes();
      await ref
          .read(firestoreServiceProvider)
          .uploadVerificationDocument(
            uid: user.uid,
            docType: docType,
            bytes: bytes,
            contentType: 'image/jpeg',
          );
      ref.invalidate(currentUserModelProvider);
      if (mounted) {
        showThemedSnackBar(
          context,
          '${ProviderDocumentType.label(docType)} yüklendi.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Yüklenemedi: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _uploading.remove(docType));
    }
  }

  Future<void> _submitCapabilityRequest(
    String categoryId,
    String? subcategoryId,
  ) async {
    final key = '$categoryId|${subcategoryId ?? ''}';
    if (_submittingCapability.contains(key)) return;
    setState(() => _submittingCapability.add(key));
    try {
      await FirebaseFunctions.instance
          .httpsCallable('submitProviderCapabilityRequest')
          .call({
            'categoryId': categoryId,
            if (subcategoryId != null) 'subcategoryId': subcategoryId,
          });
      if (mounted) {
        showThemedSnackBar(
          context,
          'Rozetli Usta başvurunuz gönderildi.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Başvuru gönderilemedi: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _submittingCapability.remove(key));
    }
  }

  String _statusLabel(Map<String, dynamic>? uploaded, String docType) {
    final entry = uploaded?[docType];
    if (entry is! Map) return 'Yüklenmedi';
    switch (entry['status']) {
      case 'approved':
        return 'Onaylandı';
      case 'rejected':
        return 'Reddedildi — tekrar yükleyin';
      default:
        return 'İnceleniyor';
    }
  }

  Color _statusColor(Map<String, dynamic>? uploaded, String docType) {
    final entry = uploaded?[docType];
    if (entry is! Map) return AppTheme.textCream.withValues(alpha: 0.6);
    switch (entry['status']) {
      case 'approved':
        return Colors.greenAccent;
      case 'rejected':
        return Colors.redAccent;
      default:
        return AppTheme.accentMustard;
    }
  }

  Widget _buildDocRow(UserModel user, String docType) {
    final uploaded = user.verificationDocuments;
    final isUploading = _uploading.contains(docType);
    return Padding(
      padding: EdgeInsets.symmetric(vertical: 6.h),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  ProviderDocumentType.label(docType),
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  _statusLabel(uploaded, docType),
                  style: TextStyle(
                    color: _statusColor(uploaded, docType),
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
          SizedBox(width: 8.w),
          ElevatedButton(
            onPressed: isUploading
                ? null
                : () => _uploadDocument(user, docType),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
              padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
            ),
            child: isUploading
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('Yükle'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Belgelerim'),
      body: userAsync.when(
        loading: () => Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text(
            'Profil yüklenemedi: $e',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
        data: (user) {
          if (user == null) {
            return Center(
              child: Text(
                'Giriş yapmalısınız',
                style: TextStyle(color: AppTheme.textCream),
              ),
            );
          }

          final status = computeProviderDocumentStatus(user);
          final isCorporate =
              (user.companyName?.trim().isNotEmpty ?? false) ||
              (user.taxNumber?.trim().isNotEmpty ?? false);
          final generalDocs = [
            ...ProviderDocumentType.alwaysRequired,
            if (isCorporate) ProviderDocumentType.companyInfo,
          ];

          final serviceCategories = user.serviceCategories ?? const <String>[];
          final approvedCategories =
              user.approvedCapabilityCategories ?? const <String>[];
          final categoryConfigs = <ServiceTypeConfig>[];
          final seen = <String>{};
          for (final id in serviceCategories) {
            final config = ServiceCatalog.byServiceId(id);
            if (config == null) continue;
            if (!seen.add(config.serviceId)) continue;
            if (config.requiredProviderDocuments.isEmpty) continue;
            categoryConfigs.add(config);
          }

          return SingleChildScrollView(
            padding: EdgeInsets.all(20.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const PrivacyAssuranceCard(),
                SizedBox(height: 14.h),
                Text(
                  'Teklif verebilmek için genel belgelerinizi, Rozetli Usta '
                  'olabilmek için de kategoriye özel belgelerinizi buradan '
                  'yükleyebilirsiniz. Belgeler Cleanza ekibi tarafından '
                  'incelenir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
                SizedBox(height: 20.h),
                Text(
                  'Genel Belgeler',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
                Divider(color: AppTheme.textCream.withValues(alpha: 0.2)),
                for (final docType in generalDocs) _buildDocRow(user, docType),
                if (status.hasMissingGeneralDocuments) ...[
                  SizedBox(height: 4.h),
                  Text(
                    'Eksik: ${status.missingGeneralDocuments.map(ProviderDocumentType.label).join(', ')}',
                    style: const TextStyle(
                      color: Colors.orangeAccent,
                      fontSize: 12,
                    ),
                  ),
                ],
                if (categoryConfigs.isNotEmpty) ...[
                  SizedBox(height: 24.h),
                  Text(
                    'Kategoriye Özel Belgeler (Rozetli Usta)',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 15,
                    ),
                  ),
                  Divider(color: AppTheme.textCream.withValues(alpha: 0.2)),
                  for (final config in categoryConfigs) ...[
                    if (approvedCategories.contains(config.serviceId))
                      Padding(
                        padding: EdgeInsets.symmetric(vertical: 6.h),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.verified,
                              color: Colors.greenAccent,
                              size: 18,
                            ),
                            SizedBox(width: 6.w),
                            Text(
                              '${config.serviceName} — Rozetli',
                              style: TextStyle(
                                color: AppTheme.textCream,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      )
                    else ...[
                      Text(
                        config.serviceName,
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      for (final docType in config.requiredProviderDocuments)
                        _buildDocRow(user, docType),
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton(
                          onPressed:
                              _submittingCapability.contains(
                                '${config.serviceId}|',
                              )
                              ? null
                              : () => _submitCapabilityRequest(
                                  config.serviceId,
                                  null,
                                ),
                          child: const Text('Rozetli Usta Başvurusu Gönder'),
                        ),
                      ),
                    ],
                    SizedBox(height: 12.h),
                  ],
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}
