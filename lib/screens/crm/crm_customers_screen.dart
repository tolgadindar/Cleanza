import 'package:flutter/material.dart';

import '../../core/crm/crm_staff_environment.dart';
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
  bool _searchMode = false;

  String get _environment => widget.staff == null
      ? 'live'
      : CrmStaffEnvironment.environmentFor(widget.staff!);

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _loadInitial() {
    setState(() {
      _searchMode = false;
      _results = _service.listCustomers(environment: _environment);
    });
  }

  void _search() {
    final query = _controller.text.trim();
    if (query.length < 2) {
      _loadInitial();
      return;
    }
    setState(() {
      _searchMode = true;
      _results = _service.search(query: query, environment: _environment);
    });
  }

  Future<void> _correctIdentity(Map<String, dynamic> row) async {
    final staff = widget.staff;
    if (staff == null) return;
    if (!CrmStaffEnvironment.isSandbox(staff)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Kimlik düzeltmesi yalnızca sandbox ortamında yapılabilir.',
          ),
        ),
      );
      return;
    }
    final testRunId = CrmStaffEnvironment.testRunIdFor(staff);
    if (testRunId == null || testRunId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sandbox test izolasyonu seçili değil.')),
      );
      return;
    }
    final firstNameController = TextEditingController(
      text: row['firstName']?.toString() ?? '',
    );
    final lastNameController = TextEditingController(
      text: row['lastName']?.toString() ?? '',
    );
    final reasonController = TextEditingController();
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
      return;
    }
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
        _searchMode ? _search() : _loadInitial();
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
              suffixIcon: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (_controller.text.isNotEmpty)
                    IconButton(
                      onPressed: () {
                        _controller.clear();
                        _loadInitial();
                      },
                      icon: const Icon(Icons.clear),
                    ),
                  IconButton(
                    onPressed: _search,
                    icon: const Icon(Icons.arrow_forward),
                  ),
                ],
              ),
              border: const OutlineInputBorder(),
            ),
          ),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _results,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return const Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                );
              }
              if (snapshot.hasError) {
                return Center(
                  child: CrmQueryErrorCard(
                    queryName: 'Müşteriler',
                    error: snapshot.error!,
                    onRetry: _searchMode ? _search : _loadInitial,
                  ),
                );
              }
              final customers = (snapshot.data ?? const [])
                  .where(
                    (row) => row['type'] == 'customer' || row['type'] == null,
                  )
                  .toList();
              if (customers.isEmpty) {
                return CrmEmptyState(
                  message: _searchMode
                      ? 'Eşleşen müşteri yok.'
                      : 'Kayıtlı müşteri bulunamadı.',
                );
              }
              return RefreshIndicator(
                color: AppTheme.accentMustard,
                onRefresh: () async {
                  if (_searchMode) {
                    _search();
                  } else {
                    _loadInitial();
                  }
                },
                child: ListView.builder(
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
                        color: warnings.isEmpty ? Colors.green : Colors.orange,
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
                              style: TextStyle(color: AppTheme.accentMustard),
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
                                            builder: (_) =>
                                                CrmCustomer360Screen(
                                                  staff: widget.staff!,
                                                  customerId:
                                                      row['id']?.toString() ??
                                                      '',
                                                  initialName: row['fullName']
                                                      ?.toString(),
                                                ),
                                          ),
                                        );
                                      },
                                icon: const Icon(Icons.person_search_outlined),
                                label: const Text('Müşteri 360'),
                              ),
                              if (widget.staff != null &&
                                  CrmStaffEnvironment.isSandbox(widget.staff!))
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
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
