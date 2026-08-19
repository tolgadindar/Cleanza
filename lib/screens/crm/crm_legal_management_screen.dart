import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../config/legal_company_config.dart';
import '../../core/legal/release/legal_release_readiness.dart';
import '../../core/legal/release/legal_release_document.dart';
import '../../core/legal/release/legal_release_registry.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../legal/legal_release_document_screen.dart';

String crmLegalReleaseBannerText(LegalReleaseReadinessReport report) {
  if (report.pendingLawyerReviewVersions.isEmpty) {
    return 'HUKUKİ İNCELEME TAMAM — AKTİF BELGELER ONAYLI';
  }
  return LegalReleaseDocumentEntry.adminDraftBanner;
}

/// Kısıtlı admin hukuki yönetim — yalnızca super_admin / legal yetkili.
class CrmLegalManagementScreen extends StatefulWidget {
  const CrmLegalManagementScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmLegalManagementScreen> createState() =>
      _CrmLegalManagementScreenState();
}

class _CrmLegalManagementScreenState extends State<CrmLegalManagementScreen> {
  bool _busy = false;

  bool get _authorized =>
      widget.staff.isProtectedSuperAdmin ||
      widget.staff.isAdminRole ||
      widget.staff.hasPermission('legal_publish');

  Future<void> _refreshBackendTemplates() async {
    setState(() => _busy = true);
    try {
      final result = await FirebaseFunctions.instanceFor(region: 'us-central1')
          .httpsCallable('seedLegalTestTemplates')
          .call(<String, dynamic>{'isSuperTest': false});
      final count = (result.data as Map?)?['count'];
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Sözleşme şablonları yenilendi ($count adet).')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Hata: $e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Scaffold(
        body: Center(
          child: Text(
            'Bu alan yalnızca hukuki yayın yetkisine sahip personel içindir.',
          ),
        ),
      );
    }

    final prodReadiness = LegalReleaseReadiness.evaluate(
      isSandbox: false,
      isTestData: false,
    );
    final verifiedComplete =
        LegalCompanyConfig.isVerifiedCompanyIdentityComplete;
    final pending = LegalCompanyConfig.missingPendingReleaseFields();

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: 'Hukuki Yayın Yönetimi',
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color:
                  (prodReadiness.pendingLawyerReviewVersions.isEmpty
                          ? Colors.green
                          : Colors.red)
                      .withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              crmLegalReleaseBannerText(prodReadiness),
              style: TextStyle(
                color: prodReadiness.pendingLawyerReviewVersions.isEmpty
                    ? Colors.greenAccent
                    : Colors.redAccent,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'Doğrulanmış şirket kimliği',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 8),
          _statusRow('Ticaret unvanı', verifiedComplete),
          _statusRow('MERSİS', verifiedComplete),
          _statusRow('Vergi dairesi / no', verifiedComplete),
          _statusRow('Kayıtlı adres', verifiedComplete),
          _statusRow('Ticaret sicili', verifiedComplete),
          _statusRow('Hukuki e-posta', verifiedComplete),
          _statusRow('Destek telefonu', verifiedComplete),
          const Divider(),
          const Text(
            'Bekleyen yayın alanları',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
          _statusRow(
            'KEP adresi',
            !pending.contains('kepAddress'),
            pendingLabel: 'Bekliyor',
          ),
          ListTile(
            dense: true,
            leading: Icon(
              LegalCompanyConfig.etbisConfirmed
                  ? Icons.check_circle
                  : Icons.hourglass_empty,
              color: LegalCompanyConfig.etbisConfirmed
                  ? Colors.greenAccent
                  : Colors.orange,
            ),
            title: const Text(
              'ETBİS onayı',
              style: TextStyle(color: AppTheme.textCream),
            ),
            subtitle: Text(
              LegalCompanyConfig.etbisConfirmed
                  ? 'Onaylandı: ${LegalCompanyConfig.etbisReference ?? '—'}'
                  : 'Bekliyor — şirket sahibi manuel onay gerekli',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
              ),
            ),
          ),
          const Divider(),
          Text(
            prodReadiness.blockProductionPayment
                ? 'Üretim ücretli ödeme: BLOKE (${prodReadiness.missingCompanyFields.join(', ')})'
                : 'Üretim ücretli ödeme: hazır görünüyor',
            style: TextStyle(
              color: prodReadiness.blockProductionPayment
                  ? Colors.orangeAccent
                  : Colors.greenAccent,
              fontWeight: FontWeight.w600,
            ),
          ),
          const Divider(),
          const Text(
            'Sözleşme motoru şablonları (acceptance gate içeriği)',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'İş akışı onay ekranlarında (KVKK, Cleanza İlkeleri, çerçeve sözleşmeleri vb.) '
            'gösterilen gerçek metin Firestore legalDocumentTemplates koleksiyonundan '
            'okunur. Kod dağıtıldıktan sonra bu koleksiyondaki eski kayıtları güncel '
            'içerikle üzerine yazmak için aşağıdaki butonu kullanın.',
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.65)),
          ),
          const SizedBox(height: 8),
          if (_busy) const LinearProgressIndicator(),
          ElevatedButton(
            onPressed: _busy ? null : _refreshBackendTemplates,
            child: const Text('Sözleşme Şablonlarını Yenile'),
          ),
          const SizedBox(height: 12),
          const Text(
            'Aktif belgeler',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
          for (final doc in LegalReleaseRegistry.activeDocuments())
            Card(
              color: const Color(0xFF3D4F3C),
              child: ListTile(
                title: Text(
                  doc.title,
                  style: const TextStyle(color: AppTheme.textCream),
                ),
                subtitle: Text(
                  '${doc.version}\nHash: ${doc.checksum.substring(0, 12)}…\n'
                  'Avukat: ${doc.lawyerApprovalStatus}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                  ),
                ),
                trailing: const Icon(
                  Icons.preview,
                  color: AppTheme.accentMustard,
                ),
                onTap: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => LegalReleaseDocumentScreen(
                      entry: doc,
                      showAdminBanner: true,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _statusRow(String label, bool complete, {String? pendingLabel}) {
    return ListTile(
      dense: true,
      leading: Icon(
        complete ? Icons.check_circle : Icons.warning_amber,
        color: complete ? Colors.greenAccent : Colors.orange,
      ),
      title: Text(label, style: const TextStyle(color: AppTheme.textCream)),
      subtitle: complete
          ? null
          : Text(
              pendingLabel ?? 'Eksik',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
              ),
            ),
    );
  }
}
