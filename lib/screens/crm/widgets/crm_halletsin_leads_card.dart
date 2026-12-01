import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/theme/app_theme.dart';
import '../../../features/auth/controller/firestore_provider.dart';
import '../../../utils/feedback_utils.dart';
import 'crm_dashboard_widgets.dart';

const _collection = 'customer_quick_leads';

/// CRM "Müşteriler" tab, top: requests from the SMS-free "Cleanza Halletsin"
/// customer ad form (submitCustomerQuickLead). Staff calls / WhatsApps, finds
/// the usta and presents the price. Same interaction pattern as the usta
/// "Hızlı Başvurular" list (crm_providers_section.dart). Rules allow staff to
/// change only `status` (new <-> contacted) and to delete.
class CrmHalletsinLeadsCard extends ConsumerWidget {
  const CrmHalletsinLeadsCard({super.key});

  static const double _maxListHeight = 260;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final leadsAsync = ref.watch(customerQuickLeadsProvider);
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
      child: CrmSectionCard(
        title: 'Halletsin talepleri',
        subtitle: 'Hizmet + telefon — arayın, ustayı bulun, fiyatı sunun',
        child: leadsAsync.when(
          loading: () => Center(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          ),
          error: (error, _) => CrmQueryErrorCard(
            queryName: 'Halletsin talepleri',
            error: error,
            onRetry: () => ref.invalidate(customerQuickLeadsProvider),
          ),
          data: (leads) {
            if (leads.isEmpty) {
              return const CrmEmptyState(message: 'Henüz talep yok.');
            }
            return ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: _maxListHeight),
              child: ListView(
                shrinkWrap: true,
                children: [
                  for (final lead in leads) _leadTile(context, lead),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _leadTile(BuildContext context, Map<String, dynamic> lead) {
    final id = lead['id'] as String;
    final category = (lead['category'] as String?)?.trim() ?? '—';
    final name = (lead['fullName'] as String?)?.trim() ?? '';
    final phone = (lead['phone'] as String?)?.trim() ?? '';
    final note = (lead['note'] as String?)?.trim() ?? '';
    final status = (lead['status'] as String?) ?? 'new';
    final contacted = status == 'contacted';
    final attribution = lead['attribution'] is Map
        ? Map<String, dynamic>.from(lead['attribution'] as Map)
        : null;
    final source = (attribution?['utm_source'] as String?)?.trim() ?? '';
    final campaign = (attribution?['utm_campaign'] as String?)?.trim() ?? '';
    final sourceLine = source.isEmpty
        ? 'Kaynak: bilinmiyor (organik/doğrudan)'
        : 'Kaynak: $source${campaign.isEmpty ? '' : ' · $campaign'}';
    return ListTile(
      // Live stream: a stable key keeps taps from being lost mid-rebuild.
      key: ValueKey('halletsin_lead_$id'),
      contentPadding: EdgeInsets.zero,
      isThreeLine: true,
      title: Text(
        name.isEmpty ? category : '$category · $name',
        style: TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: Text(
        [phone, if (note.isNotEmpty) 'Not: $note', sourceLine].join('\n'),
        style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
      ),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          GestureDetector(
            onTap: () => FirebaseFirestore.instance
                .collection(_collection)
                .doc(id)
                .update({'status': contacted ? 'new' : 'contacted'}),
            child: CrmStatusChip(
              label: contacted ? 'Arandı' : 'Beklemede',
              color: contacted ? Colors.green : Colors.orange,
            ),
          ),
          if (phone.isNotEmpty)
            IconButton(
              tooltip: 'WhatsApp\'tan yaz',
              icon: const Icon(Icons.chat, color: Color(0xFF25D366)),
              onPressed: () => _openWhatsApp(context, phone),
            ),
          IconButton(
            tooltip: 'Sil',
            icon: Icon(Icons.delete_outline, color: AppTheme.secondaryGrey),
            onPressed: () => _delete(context, id),
          ),
        ],
      ),
    );
  }

  Future<void> _openWhatsApp(BuildContext context, String phoneE164) async {
    final digits = phoneE164.replaceAll(RegExp(r'[^0-9]'), '');
    final opened = await launchUrl(
      Uri.parse('https://wa.me/$digits'),
      mode: LaunchMode.externalApplication,
    );
    if (!opened && context.mounted) {
      showThemedSnackBar(
        context,
        'WhatsApp açılamadı.',
        type: FeedbackType.error,
      );
    }
  }

  Future<void> _delete(BuildContext context, String id) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Talebi sil'),
        content: const Text(
          'Bu talep listeden kalıcı olarak kaldırılacak. Emin misiniz?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sil', style: TextStyle(color: Colors.redAccent)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await FirebaseFirestore.instance.collection(_collection).doc(id).delete();
  }
}
