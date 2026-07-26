import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import 'crm_customer_360_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmCustomersScreen extends StatefulWidget {
  const CrmCustomersScreen({super.key, this.staff});

  final StaffModel? staff;

  @override
  State<CrmCustomersScreen> createState() => _CrmCustomersScreenState();
}

class _CrmCustomersScreenState extends State<CrmCustomersScreen> {
  final _controller = TextEditingController();
  final _service = AdminOperationsService();
  Future<List<Map<String, dynamic>>>? _results;
  String _testRunId = '';

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _search() {
    if (_controller.text.trim().length < 2) return;
    final pending = _service.search(
      query: _controller.text.trim(),
      environment: 'sandbox',
    );
    setState(() {
      _results = pending;
    });
  }

  Future<void> _correctIdentity(Map<String, dynamic> row) async {
    final firstNameController = TextEditingController(
      text: row['firstName']?.toString() ?? '',
    );
    final lastNameController = TextEditingController(
      text: row['lastName']?.toString() ?? '',
    );
    final reasonController = TextEditingController();
    final runController = TextEditingController(text: _testRunId);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Kimlik düzeltmesi'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: firstNameController,
                decoration: const InputDecoration(labelText: 'Ad'),
              ),
              TextField(
                controller: lastNameController,
                decoration: const InputDecoration(labelText: 'Soyad'),
              ),
              TextField(
                controller: reasonController,
                decoration: const InputDecoration(labelText: 'Gerekçe'),
                minLines: 2,
                maxLines: 3,
              ),
              TextField(
                controller: runController,
                decoration: const InputDecoration(
                  labelText: 'Sandbox testRunId',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Denetimli düzelt'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) {
      firstNameController.dispose();
      lastNameController.dispose();
      reasonController.dispose();
      runController.dispose();
      return;
    }
    final testRunId = runController.text.trim();
    _testRunId = testRunId;
    try {
      await _service.correctCustomerIdentity(
        customerId: row['id']?.toString() ?? '',
        firstName: firstNameController.text.trim(),
        lastName: lastNameController.text.trim(),
        reason: reasonController.text.trim(),
        testRunId: testRunId,
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Kimlik düzeltmesi denetim kaydı oluşturuldu.'),
          ),
        );
        _search();
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Kimlik düzeltmesi reddedildi.')),
        );
      }
    } finally {
      firstNameController.dispose();
      lastNameController.dispose();
      reasonController.dispose();
      runController.dispose();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: TextField(
            controller: _controller,
            onSubmitted: (_) => _search(),
            decoration: InputDecoration(
              labelText: 'Müşteri adı, soyadı, telefon veya e-posta ara',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(
                onPressed: _search,
                icon: const Icon(Icons.arrow_forward),
              ),
              border: const OutlineInputBorder(),
            ),
          ),
        ),
        Expanded(
          child: _results == null
              ? const CrmEmptyState(
                  message: 'Müşteri araması yapın.',
                  icon: Icons.people_outline,
                )
              : FutureBuilder<List<Map<String, dynamic>>>(
                  future: _results,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    if (snapshot.hasError) {
                      return Center(
                        child: CrmQueryErrorCard(
                          queryName: 'Müşteriler',
                          error: snapshot.error!,
                          onRetry: _search,
                        ),
                      );
                    }
                    final customers = (snapshot.data ?? const [])
                        .where((row) => row['type'] == 'customer')
                        .toList();
                    if (customers.isEmpty) {
                      return const CrmEmptyState(
                        message: 'Eşleşen müşteri yok.',
                      );
                    }
                    return ListView.builder(
                      itemCount: customers.length,
                      itemBuilder: (context, index) {
                        final row = customers[index];
                        final warnings = (row['warnings'] as List? ?? const [])
                            .map((e) => e.toString())
                            .toList();
                        return ExpansionTile(
                          leading: Icon(
                            warnings.isEmpty
                                ? Icons.verified_user_outlined
                                : Icons.warning_amber,
                            color: warnings.isEmpty
                                ? Colors.green
                                : Colors.orange,
                          ),
                          title: Text(
                            row['fullName']?.toString().isNotEmpty == true
                                ? row['fullName'].toString()
                                : 'Kimlik bilgisi eksik',
                          ),
                          subtitle: Text(
                            '${row['firstName'] ?? '—'} • ${row['lastName'] ?? '—'}',
                          ),
                          childrenPadding: const EdgeInsets.all(16),
                          expandedCrossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Telefon: ${row['phoneNumber'] ?? '—'}'),
                            Text('E-posta: ${row['email'] ?? '—'}'),
                            Text(
                              'Kimlik doğrulama: ${row['identityVerificationStatus'] ?? '—'}',
                            ),
                            Text(
                              'Profil: ${row['profileComplete'] == true ? "tam" : "eksik"}',
                            ),
                            Text('Hesap: ${row['accountStatus'] ?? '—'}'),
                            if (warnings.isNotEmpty)
                              const Padding(
                                padding: EdgeInsets.only(top: 8),
                                child: Text(
                                  'Müşteri kimlik bilgileri eksik veya tutarsız. Düzeltme için gerekçeli güvenilir iş akışını kullanın.',
                                  style: TextStyle(
                                    color: AppTheme.accentMustard,
                                  ),
                                ),
                              ),
                            Align(
                              alignment: Alignment.centerLeft,
                              child: Wrap(
                                spacing: 8,
                                children: [
                                  OutlinedButton.icon(
                                    onPressed: widget.staff == null
                                        ? null
                                        : () {
                                            Navigator.of(context).push(
                                              MaterialPageRoute(
                                                builder: (_) => CrmCustomer360Screen(
                                                  staff: widget.staff!,
                                                  customerId: row['id']?.toString() ?? '',
                                                  initialName: row['fullName']?.toString(),
                                                ),
                                              ),
                                            );
                                          },
                                    icon: const Icon(Icons.person_search_outlined),
                                    label: const Text('Müşteri 360'),
                                  ),
                                  OutlinedButton.icon(
                                    onPressed: () => _correctIdentity(row),
                                    icon: const Icon(Icons.edit_note_outlined),
                                    label: const Text('Kimlik düzelt'),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        );
                      },
                    );
                  },
                ),
        ),
      ],
    );
  }
}
