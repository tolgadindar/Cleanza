import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/crm/crm_staff_environment.dart';
import '../../core/firestore/firestore_timestamp.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

/// CRM "Tüm Kullanıcılar" — a single, Excel-style, searchable directory of
/// every customer and provider (name, phone, city/district) for staff who
/// need a full contact list rather than the separate Müşteriler/Ustalar
/// screens. Backend: listAdminAllUsersHandler (customers.read-gated).
class CrmAllUsersScreen extends StatefulWidget {
  const CrmAllUsersScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmAllUsersScreen> createState() => _CrmAllUsersScreenState();
}

class _CrmAllUsersScreenState extends State<CrmAllUsersScreen> {
  final _controller = TextEditingController();
  final _service = AdminOperationsService();
  Future<List<Map<String, dynamic>>>? _future;
  List<Map<String, dynamic>> _all = const [];
  List<Map<String, dynamic>> _filtered = const [];
  String _typeFilter = 'all';

  String get _environment =>
      CrmStaffEnvironment.environmentFor(widget.staff);

  @override
  void initState() {
    super.initState();
    _load();
    _controller.addListener(_applyFilter);
  }

  @override
  void dispose() {
    _controller.removeListener(_applyFilter);
    _controller.dispose();
    super.dispose();
  }

  void _load() {
    final future = _service.listAllUsers(environment: _environment, limit: 100);
    setState(() => _future = future);
    future.then((rows) {
      if (!mounted) return;
      setState(() {
        _all = rows;
        _applyFilter();
      });
    });
  }

  void _applyFilter() {
    final query = normalizeForSearch(_controller.text.trim());
    setState(() {
      _filtered = _all.where((row) {
        if (_typeFilter != 'all' && row['userType']?.toString() != _typeFilter) {
          return false;
        }
        if (query.isEmpty) return true;
        final haystack = normalizeForSearch([
          row['fullName'],
          row['phoneNumber'],
          row['email'],
          row['city'],
          row['district'],
        ].where((v) => v != null).join(' '));
        return haystack.contains(query);
      }).toList();
    });
  }

  static String normalizeForSearch(String value) =>
      value.toLowerCase().replaceAll('ı', 'i').replaceAll('İ', 'i');

  String _typeLabel(String? type) => switch (type) {
    'customer' => 'Müşteri',
    'provider' => 'Usta',
    'both' => 'Müşteri + Usta',
    _ => 'Diğer',
  };

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _controller,
                  decoration: InputDecoration(
                    labelText: 'Ad, soyad, telefon, e-posta, il veya ilçe ara',
                    prefixIcon: const Icon(Icons.search),
                    suffixIcon: _controller.text.isEmpty
                        ? null
                        : IconButton(
                            onPressed: () => _controller.clear(),
                            icon: const Icon(Icons.clear),
                          ),
                    border: const OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              IconButton(
                tooltip: 'Yenile',
                onPressed: _load,
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: Wrap(
            spacing: 8,
            children: [
              ChoiceChip(
                label: const Text('Tümü'),
                selected: _typeFilter == 'all',
                onSelected: (_) => setState(() {
                  _typeFilter = 'all';
                  _applyFilter();
                }),
              ),
              ChoiceChip(
                label: const Text('Müşteri'),
                selected: _typeFilter == 'customer',
                onSelected: (_) => setState(() {
                  _typeFilter = 'customer';
                  _applyFilter();
                }),
              ),
              ChoiceChip(
                label: const Text('Usta'),
                selected: _typeFilter == 'provider',
                onSelected: (_) => setState(() {
                  _typeFilter = 'provider';
                  _applyFilter();
                }),
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<List<Map<String, dynamic>>>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done) {
                return Center(
                  child: CircularProgressIndicator(color: AppTheme.accentMustard),
                );
              }
              if (snapshot.hasError) {
                return Center(
                  child: CrmQueryErrorCard(
                    queryName: 'Tüm Kullanıcılar',
                    error: snapshot.error!,
                    onRetry: _load,
                  ),
                );
              }
              if (_filtered.isEmpty) {
                return CrmEmptyState(
                  message: _controller.text.trim().isEmpty && _typeFilter == 'all'
                      ? 'Kayıtlı kullanıcı bulunamadı.'
                      : 'Eşleşen kullanıcı yok.',
                );
              }
              return Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${_filtered.length} kayıt',
                      style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                    ),
                    const SizedBox(height: 8),
                    Expanded(
                      child: Scrollbar(
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: SingleChildScrollView(
                            child: DataTable(
                              headingRowColor: WidgetStateProperty.all(
                                AppTheme.accentMustard.withValues(alpha: 0.12),
                              ),
                              columns: const [
                                DataColumn(label: Text('İsim Soyisim')),
                                DataColumn(label: Text('Telefon')),
                                DataColumn(label: Text('E-posta')),
                                DataColumn(label: Text('İl / İlçe')),
                                DataColumn(label: Text('Tür')),
                                DataColumn(label: Text('Kayıt Tarihi')),
                              ],
                              rows: _filtered.map((row) {
                                final name = row['fullName']?.toString().isNotEmpty == true
                                    ? row['fullName'].toString()
                                    : 'İsimsiz kullanıcı';
                                final city = row['city']?.toString() ?? '';
                                final district = row['district']?.toString() ?? '';
                                final location = [district, city]
                                    .where((v) => v.isNotEmpty)
                                    .join(' / ');
                                final registeredAt = firestoreTimestampToDate(row['createdAt']);
                                return DataRow(
                                  cells: [
                                    DataCell(Text(name)),
                                    DataCell(Text(row['phoneNumber']?.toString() ?? '—')),
                                    DataCell(Text(row['email']?.toString() ?? '—')),
                                    DataCell(Text(location.isEmpty ? '—' : location)),
                                    DataCell(Text(_typeLabel(row['userType']?.toString()))),
                                    DataCell(Text(_formatTrDateTime(registeredAt))),
                                  ],
                                );
                              }).toList(),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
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
