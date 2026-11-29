import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';

import '../../core/corporate/organization_roles.dart';
import '../../models/organization_model.dart';
import '../../services/corporate_invoice_pdf_service.dart';
import '../../services/organization_service.dart';
import 'corporate_category_thumb.dart';

/// Paid corporate jobs with a downloadable internal invoice/receipt PDF —
/// NOT an official e-Fatura (see corporate_invoice.ts on the backend for
/// why). Finance-authorized org members only.
class CorporateInvoicesBody extends StatefulWidget {
  const CorporateInvoicesBody({
    super.key,
    required this.organizationId,
    required this.membership,
  });

  final String organizationId;
  final OrganizationMemberModel? membership;

  @override
  State<CorporateInvoicesBody> createState() => _CorporateInvoicesBodyState();
}

class _CorporateInvoicesBodyState extends State<CorporateInvoicesBody> {
  final _service = OrganizationService();
  late Future<List<Map<String, dynamic>>> _jobsFuture;
  final Set<String> _generating = {};
  String? _error;

  @override
  void initState() {
    super.initState();
    _jobsFuture = _service.listPaidCorporateJobs(widget.organizationId);
  }

  Future<void> _download(String jobId) async {
    setState(() {
      _generating.add(jobId);
      _error = null;
    });
    try {
      final data = await _service.getCorporateJobInvoiceData(jobId);
      await CorporateInvoicePdfService.shareInvoice(data);
    } on FirebaseFunctionsException catch (e) {
      setState(() => _error = e.message ?? 'Fatura oluşturulamadı.');
    } catch (_) {
      setState(() => _error = 'Fatura oluşturulamadı.');
    } finally {
      if (mounted) setState(() => _generating.remove(jobId));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final canFinance = _canFinance(widget.membership);
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          'Faturalar',
          style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 4),
        Text(
          'Ödemesi tamamlanmış işler için dahili fatura/dekont PDF\'i indirin. '
          'Bu belgeler resmi e-Fatura değildir — yalnızca muhasebe kaydı amaçlıdır.',
          style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
        ),
        const SizedBox(height: 16),
        if (!canFinance)
          const Text('Fatura görüntüleme yetkiniz yok.')
        else ...[
          if (_error != null) ...[
            Text(_error!, style: const TextStyle(color: Colors.redAccent)),
            const SizedBox(height: 8),
          ],
          FutureBuilder<List<Map<String, dynamic>>>(
            future: _jobsFuture,
            builder: (context, snap) {
              if (snap.connectionState == ConnectionState.waiting) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 32),
                  child: Center(child: CircularProgressIndicator()),
                );
              }
              final jobs = snap.data ?? const [];
              if (jobs.isEmpty) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 32),
                  child: Center(child: Text('Ödemesi tamamlanmış iş yok.')),
                );
              }
              return Column(
                children: jobs.map((j) {
                  final jobId = j['id']?.toString() ?? '';
                  final busy = _generating.contains(jobId);
                  final category = j['category']?.toString();
                  return Card(
                    child: ListTile(
                      leading: (category == null || category.isEmpty)
                          ? const CorporateIconThumb(
                              icon: Icons.receipt_long_outlined,
                              size: 40,
                            )
                          : CorporateCategoryThumb(
                              categoryId: category,
                              size: 40,
                              fallbackIcon: Icons.receipt_long_outlined,
                            ),
                      title: Text(j['title']?.toString() ?? j['category']?.toString() ?? jobId),
                      subtitle: Text('İş No: $jobId'),
                      trailing: busy
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : IconButton(
                              icon: const Icon(Icons.download_outlined),
                              tooltip: 'PDF İndir',
                              onPressed: jobId.isEmpty ? null : () => _download(jobId),
                            ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ],
    );
  }

  bool _canFinance(OrganizationMemberModel? membership) {
    if (membership == null) return false;
    final perms = membership.permissions;
    return perms.canManageBudget ||
        membership.role == OrganizationRoles.finance ||
        membership.role == OrganizationRoles.organizationOwner;
  }
}
