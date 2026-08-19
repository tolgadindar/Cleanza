import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';

import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/crm_workspace_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCustomer360Screen extends StatefulWidget {
  const CrmCustomer360Screen({
    super.key,
    required this.staff,
    required this.customerId,
    this.initialName,
  });

  final StaffModel staff;
  final String customerId;
  final String? initialName;

  @override
  State<CrmCustomer360Screen> createState() => _CrmCustomer360ScreenState();
}

class _CrmCustomer360ScreenState extends State<CrmCustomer360Screen> {
  final _service = CrmWorkspaceService();
  Future<Map<String, dynamic>>? _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = _service.getCustomer360(
        customerId: widget.customerId,
        testRunId: widget.staff.testRunId,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.admin,
        title: widget.initialName ?? 'Müşteri 360',
      ),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            );
          }
          if (snapshot.hasError) {
            return CrmQueryErrorCard(
              queryName: 'Müşteri 360',
              error: snapshot.error!,
              onRetry: _reload,
            );
          }
          final data = snapshot.data ?? {};
          final identity = Map<String, dynamic>.from(
            data['identity'] as Map? ?? {},
          );
          final warnings = (data['identityWarnings'] as List? ?? [])
              .map((e) => e.toString())
              .toList();
          final activeJobs = (data['activeJobs'] as List? ?? []).cast<Map>();
          final supportCases = (data['supportCases'] as List? ?? [])
              .cast<Map>();
          final payment = Map<String, dynamic>.from(
            data['paymentSummary'] as Map? ?? {},
          );
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                identity['fullName']?.toString() ?? '—',
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                '${identity['firstName'] ?? ''} ${identity['lastName'] ?? ''}'
                    .trim(),
                style: const TextStyle(color: AppTheme.secondaryGrey),
              ),
              const SizedBox(height: 8),
              Text(
                'Telefon: ${identity['phoneNumber'] ?? '—'}',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              Text(
                'E-posta: ${identity['email'] ?? '—'}',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              Text(
                'Hesap: ${data['accountStatus'] ?? '—'}',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              if (warnings.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Kimlik uyarıları',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                for (final w in warnings)
                  Text(
                    '• $w',
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 12,
                    ),
                  ),
              ],
              const SizedBox(height: 16),
              Text(
                'Ödeme özeti: emanette ${payment['paidHeld'] ?? 0}, serbest ${payment['released'] ?? 0}',
                style: const TextStyle(color: AppTheme.textCream),
              ),
              const SizedBox(height: 16),
              Text(
                'Aktif işler (${activeJobs.length})',
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.bold,
                ),
              ),
              for (final job in activeJobs)
                ListTile(
                  dense: true,
                  title: Text(
                    job['title']?.toString() ?? job['id']?.toString() ?? 'İş',
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    '${job['status'] ?? ''} • ${job['paymentState'] ?? ''}',
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                ),
              const SizedBox(height: 16),
              Text(
                'Destek kayıtları (${supportCases.length})',
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.bold,
                ),
              ),
              for (final c in supportCases)
                ListTile(
                  dense: true,
                  title: Text(
                    c['subject']?.toString() ?? 'Kayıt',
                    style: const TextStyle(color: AppTheme.textCream),
                  ),
                  subtitle: Text(
                    c['status']?.toString() ?? '',
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 11,
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
