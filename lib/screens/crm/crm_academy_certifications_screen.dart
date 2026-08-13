import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/crm_staff_environment.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/academy_service.dart';
import '../../services/admin_operations_service.dart';

/// CRM: Ustaya manuel sertifika verme/iptal etme ekranı — backend
/// (`issueProviderCertification` / `revokeProviderCertification`,
/// yetki: academy.certifications.manage) daha önce vardı ama hiçbir ekran
/// bağlamıyordu; usta arama + kurs bazlı ver/iptal akışını burada kurar.
class CrmAcademyCertificationsScreen extends StatefulWidget {
  const CrmAcademyCertificationsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmAcademyCertificationsScreen> createState() =>
      _CrmAcademyCertificationsScreenState();
}

class _CrmAcademyCertificationsScreenState
    extends State<CrmAcademyCertificationsScreen> {
  final _searchController = TextEditingController();
  final _adminService = AdminOperationsService();
  final _academyService = AcademyService();

  bool _searching = false;
  List<Map<String, dynamic>> _searchResults = const [];

  Map<String, dynamic>? _selectedProvider;
  bool _statusLoading = false;
  String? _statusError;
  Map<String, dynamic>? _status;

  bool get _authorized =>
      CrmPermissionGuard.canAcademyCertificationsManage(widget.staff);

  String get _environment => CrmStaffEnvironment.environmentFor(widget.staff);

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final query = _searchController.text.trim();
    if (query.length < 2) {
      setState(() {
        _searchResults = const [];
      });
      return;
    }
    setState(() => _searching = true);
    try {
      final results = await _adminService.search(
        query: query,
        environment: _environment,
        entityType: 'provider',
      );
      if (!mounted) return;
      setState(() {
        _searchResults = results;
        _searching = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _searching = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Arama başarısız: $e')));
    }
  }

  Future<void> _selectProvider(Map<String, dynamic> provider) async {
    setState(() {
      _selectedProvider = provider;
      _status = null;
      _statusError = null;
      _statusLoading = true;
    });
    await _loadStatus();
  }

  Future<void> _loadStatus() async {
    final providerId = '${_selectedProvider?['id'] ?? ''}';
    if (providerId.isEmpty) return;
    setState(() {
      _statusLoading = true;
      _statusError = null;
    });
    try {
      final status = await _academyService.getProviderAcademyStatus(
        providerId: providerId,
        environment: _environment,
      );
      if (!mounted) return;
      setState(() {
        _status = status;
        _statusLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _statusError = 'Akademi durumu yüklenemedi: $e';
        _statusLoading = false;
      });
    }
  }

  Future<void> _issueCertification(Map<String, dynamic> course) async {
    final providerId = '${_selectedProvider?['id'] ?? ''}';
    if (providerId.isEmpty) return;
    final scoreController = TextEditingController(text: '100');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('"${course['title']}" için sertifika ver'),
        content: TextField(
          controller: scoreController,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Puan (0-100)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Sertifika Ver'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await _academyService.issueProviderCertification(
        providerId: providerId,
        courseId: '${course['courseId']}',
        score: int.tryParse(scoreController.text.trim()) ?? 100,
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sertifika verildi.')),
      );
      await _loadStatus();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Sertifika verilemedi: $e')));
    }
  }

  Future<void> _revokeCertification(Map<String, dynamic> certification) async {
    final reasonController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Sertifikayı İptal Et'),
        content: TextField(
          controller: reasonController,
          decoration: const InputDecoration(labelText: 'İptal gerekçesi'),
          maxLines: 2,
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('İptal Et'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final reason = reasonController.text.trim();
    if (reason.isEmpty) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('İptal gerekçesi zorunludur.')),
      );
      return;
    }
    try {
      await _academyService.revokeProviderCertification(
        certificationId: '${certification['id']}',
        reason: reason,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sertifika iptal edildi.')),
      );
      await _loadStatus();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İptal başarısız: $e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_authorized) {
      return const Center(
        child: Text('Bu alan yalnızca sertifika yönetimi yetkisine sahip personel içindir.'),
      );
    }

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 340,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _searchController,
                  autofocus: true,
                  decoration: const InputDecoration(
                    labelText: 'Usta ara (ad, e-posta)',
                    prefixIcon: Icon(Icons.search),
                  ),
                  onSubmitted: (_) => _search(),
                ),
                const SizedBox(height: 8),
                FilledButton(
                  onPressed: _searching ? null : _search,
                  child: _searching
                      ? const SizedBox(
                          height: 18,
                          width: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Ara'),
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: ListView.separated(
                    itemCount: _searchResults.length,
                    separatorBuilder: (_, __) => const Divider(height: 1),
                    itemBuilder: (context, index) {
                      final provider = _searchResults[index];
                      final selected =
                          _selectedProvider?['id'] == provider['id'];
                      return ListTile(
                        selected: selected,
                        title: Text('${provider['fullName'] ?? provider['id']}'),
                        subtitle: Text('${provider['email'] ?? ''}'),
                        onTap: () => _selectProvider(provider),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
        const VerticalDivider(width: 1),
        Expanded(child: _buildDetail()),
      ],
    );
  }

  Widget _buildDetail() {
    final provider = _selectedProvider;
    if (provider == null) {
      return const Center(
        child: Text('Sertifika vermek için önce soldan bir usta seçin.'),
      );
    }
    if (_statusLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_statusError != null) {
      return Center(child: Text(_statusError!));
    }
    final status = _status;
    if (status == null) return const SizedBox.shrink();

    final catalogCourses = List<Map<String, dynamic>>.from(
      status['catalogCourses'] as List? ?? const [],
    );
    final certifications = List<Map<String, dynamic>>.from(
      status['certifications'] as List? ?? const [],
    );
    final activeCertifications = certifications
        .where((c) => '${c['status']}' == 'active')
        .toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          '${provider['fullName'] ?? provider['id']}',
          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
        ),
        const SizedBox(height: 4),
        Text('${provider['email'] ?? ''}',
            style: TextStyle(color: AppTheme.secondaryGrey)),
        const SizedBox(height: 20),
        const Text('Aktif Sertifikalar', style: TextStyle(fontWeight: FontWeight.bold)),
        const SizedBox(height: 8),
        if (activeCertifications.isEmpty)
          const Text('Aktif sertifika yok.')
        else
          ...activeCertifications.map(
            (c) => Card(
              child: ListTile(
                title: Text('${c['courseId']}'),
                subtitle: Text(
                  'Yeterlilik: ${c['competency'] ?? '-'} · Puan: ${c['score'] ?? '-'}',
                ),
                trailing: TextButton(
                  onPressed: () => _revokeCertification(c),
                  child: const Text('İptal Et'),
                ),
              ),
            ),
          ),
        const SizedBox(height: 24),
        const Text('Kurslar', style: TextStyle(fontWeight: FontWeight.bold)),
        const SizedBox(height: 8),
        ...catalogCourses.map((course) {
          final completed = '${course['status']}' == 'completed';
          return Card(
            child: ListTile(
              title: Text('${course['title']}'),
              subtitle: Text(
                '${course['mandatory'] == true ? 'Zorunlu' : 'Opsiyonel'} · Durum: ${course['status']}',
              ),
              trailing: FilledButton(
                onPressed: () => _issueCertification(course),
                child: Text(completed ? 'Yeniden Ver' : 'Sertifika Ver'),
              ),
            ),
          );
        }),
      ],
    );
  }
}
