import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/crm/crm_staff_environment.dart';
import '../../core/firestore/firestore_timestamp.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import 'crm_customer_360_screen.dart';
import 'widgets/crm_halletsin_leads_card.dart';
import 'widgets/crm_incomplete_signups_card.dart';
import 'widgets/crm_name_cleanup_card.dart';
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
        const CrmHalletsinLeadsCard(),
        const CrmIncompleteSignupsCard(),
        const CrmNameCleanupCard(),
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
                return Center(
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
                child: ListView.separated(
                  itemCount: customers.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final row = customers[index];
                    final name = row['fullName']?.toString().isNotEmpty == true
                        ? row['fullName'].toString()
                        : 'İsimsiz müşteri';
                    final phone = row['phoneNumber']?.toString();
                    final email = row['email']?.toString();
                    final city = row['city']?.toString();
                    final district = row['district']?.toString();
                    final location = [
                      district,
                      city,
                    ].where((v) => v != null && v.isNotEmpty).join(' / ');
                    final registeredAt = firestoreTimestampToDate(
                      row['createdAt'],
                    );
                    return ListTile(
                      title: Text(
                        name,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const SizedBox(height: 4),
                          if (phone != null && phone.isNotEmpty)
                            Text('📞 $phone'),
                          if (email != null && email.isNotEmpty)
                            Text('✉️ $email'),
                          if (location.isNotEmpty) Text('📍 $location'),
                        ],
                      ),
                      isThreeLine: true,
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            _formatTrDateTime(registeredAt),
                            style: TextStyle(
                              fontSize: 11,
                              color: AppTheme.secondaryGrey,
                            ),
                          ),
                          if (widget.staff != null &&
                              CrmStaffEnvironment.isSandbox(widget.staff!))
                            IconButton(
                              tooltip: 'Kimlik düzelt (sandbox)',
                              iconSize: 18,
                              onPressed: () => _correctIdentity(row),
                              icon: const Icon(Icons.edit_note_outlined),
                            ),
                        ],
                      ),
                      onTap: widget.staff == null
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

// Türkiye 2016'dan beri yaz saati uygulamıyor, sabit UTC+3 — CRM'i açan
// personelin cihaz saat dilimi ne olursa olsun kayıt saati her zaman gerçek
// Türkiye saatiyle gösterilsin diye kaydı UTC'ye çevirip elle +3 saat
// ekliyoruz (DateFormat'ın kendi yerel saat dilimine güvenmek yerine).
String _formatTrDateTime(DateTime? dateTime) {
  if (dateTime == null) return '—';
  final trTime = dateTime.toUtc().add(const Duration(hours: 3));
  return DateFormat('dd.MM.yyyy HH:mm').format(trTime);
}
