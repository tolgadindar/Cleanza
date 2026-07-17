import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/services/service_catalog_id_resolver.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../models/job_card.dart';
import '../../models/team_project_offer_model.dart';
import '../../widgets/shell/global_account_menu.dart';

/// Customer-facing structured team offer detail (Turkish labels only).
class CustomerTeamOfferDetailScreen extends StatelessWidget {
  const CustomerTeamOfferDetailScreen({
    super.key,
    required this.offer,
    required this.project,
  });

  final TeamProjectOfferModel offer;
  final JobCard project;

  static String _packageTitle(TeamTradeBreakdownRow row) {
    final title = row.title.trim();
    if (title.isNotEmpty &&
        !title.contains('_') &&
        !RegExp(r'^[a-z0-9_]+$').hasMatch(title)) {
      return title;
    }
    final fromService = ServiceCatalogIdResolver.offerDisplayNameTr(
      row.serviceId ?? row.workPackageId ?? row.title,
    );
    if (fromService.trim().isNotEmpty) return fromService;
    return 'İş paketi';
  }

  static String _materialLabel(TeamTradeBreakdownRow row) {
    if (row.materialIncluded == true) return 'Malzeme ekipte';
    if (row.materialResponsibility?.trim().isNotEmpty == true) {
      final raw = row.materialResponsibility!.trim();
      if (raw == 'customer') return 'Malzeme müşteride';
      if (raw == 'team' || raw == 'provider') return 'Malzeme ekipte';
      if (!raw.contains('_')) return raw;
    }
    return 'Malzeme sorumluluğu teklifte belirtildi';
  }

  @override
  Widget build(BuildContext context) {
    final currency = NumberFormat.currency(
      locale: 'tr_TR',
      symbol: 'TL',
      decimalDigits: 0,
    );

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Teklif Detayı'),
        backgroundColor: AppTheme.surfaceOlive,
        foregroundColor: AppTheme.textCream,
        actions: const [
          GlobalAccountMenu(workspace: WorkspaceKind.customer),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
        children: [
          Text(
            project.serviceName?.isNotEmpty == true
                ? project.serviceName!
                : (project.title.isNotEmpty ? project.title : 'Proje'),
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w800,
              fontSize: 20,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            offer.teamNameSnapshot ?? 'Ekip',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.8),
            ),
          ),
          const SizedBox(height: 16),
          _block(
            title: 'Proje özeti',
            child: Text(
              'Süre: ${offer.estimatedDurationDays} gün\n'
              'Garanti: ${offer.guaranteeDays} gün\n'
              'Malzeme: ${offer.materialIncluded ? 'Dahil' : 'Hariç'}',
              style: const TextStyle(color: AppTheme.textCream, height: 1.45),
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'İş paketleri',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 8),
          ...offer.tradeBreakdown.map((row) {
            return Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.white12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _packageTitle(row),
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if ((row.scopeSummarySnapshot ?? '').trim().isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Kapsam: ${row.scopeSummarySnapshot}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.8),
                        height: 1.35,
                      ),
                    ),
                  ],
                  const SizedBox(height: 4),
                  Text(
                    'Önerilen süre: ${row.estimatedDays} gün',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                    ),
                  ),
                  Text(
                    _materialLabel(row),
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                    ),
                  ),
                  if ((row.notes ?? '').trim().isNotEmpty)
                    Text(
                      row.notes!,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.7),
                      ),
                    ),
                ],
              ),
            );
          }),
          const SizedBox(height: 8),
          _block(
            title: 'Ödeme / aşama önerisi',
            child: offer.milestones.isEmpty
                ? Text(
                    'Aşama önerisi eklenmedi.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                    ),
                  )
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: offer.milestones.map((m) {
                      final title = (m['title'] ?? m['name'] ?? 'Aşama')
                          .toString();
                      final pct = m['percentage'] ?? m['percent'] ?? '';
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          '• $title${pct.toString().isNotEmpty ? ' (%$pct)' : ''}',
                          style: const TextStyle(
                            color: AppTheme.textCream,
                            height: 1.35,
                          ),
                        ),
                      );
                    }).toList(),
                  ),
          ),
          const SizedBox(height: 12),
          _block(
            title: 'Garanti',
            child: Text(
              '${offer.guaranteeDays} gün',
              style: const TextStyle(color: AppTheme.textCream),
            ),
          ),
          if ((offer.generalNote ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 12),
            _block(
              title: 'Ekip notu',
              child: Text(
                offer.generalNote!,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  height: 1.4,
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),
          Text(
            'Toplam müşteri tutarı: ${currency.format(offer.customerTotal)}',
            style: const TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w800,
              fontSize: 18,
            ),
          ),
        ],
      ),
    );
  }

  Widget _block({required String title, required Widget child}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.white12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          child,
        ],
      ),
    );
  }
}
