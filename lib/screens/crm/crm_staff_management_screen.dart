import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/staff_permission_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/staff_management_service.dart';

class CrmStaffManagementScreen extends StatefulWidget {
  const CrmStaffManagementScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmStaffManagementScreen> createState() =>
      _CrmStaffManagementScreenState();
}

class _CrmStaffManagementScreenState extends State<CrmStaffManagementScreen> {
  final _service = StaffManagementService();
  final _reasonController = TextEditingController();
  final _firstNameController = TextEditingController();
  final _lastNameController = TextEditingController();
  final _teamIdController = TextEditingController();
  final _supervisorIdController = TextEditingController();
  bool _loading = true;
  String? _error;
  List<AdminStaffSummary> _items = const [];
  AdminStaffDetail? _selected;
  String _roleTemplate = 'customer_support_agent';
  Map<String, bool> _permissionToggles =
      StaffPermissionCatalog.emptyPermissions();
  bool _advancedOpen = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _reasonController.dispose();
    _firstNameController.dispose();
    _lastNameController.dispose();
    _teamIdController.dispose();
    _supervisorIdController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (widget.staff.isProtectedSuperAdmin) {
        try {
          await _service.ensureProtectedSuperAdmin();
        } catch (_) {
          /* bootstrap is best-effort; list load proves authorization */
        }
      }
      final items = await _service.listStaff();
      if (!mounted) return;
      setState(() {
        _items = items;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Personel listesi yüklenemedi.';
      });
    }
  }

  Future<void> _openDetail(String staffId) async {
    setState(() => _loading = true);
    try {
      final detail = await _service.getStaffDetail(staffId);
      if (!mounted) return;
      setState(() {
        _selected = detail;
        _roleTemplate = detail.summary.roleTemplate;
        _permissionToggles = Map<String, bool>.from(detail.permissions);
        _firstNameController.text = detail.summary.firstName;
        _lastNameController.text = detail.summary.lastName;
        _teamIdController.text = detail.summary.teamId ?? '';
        _supervisorIdController.text = detail.summary.supervisorId ?? '';
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Personel detayı yüklenemedi.';
      });
    }
  }

  Future<void> _createSandboxAgent() async {
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.createStaff(
        firstName: 'Sandbox',
        lastName: 'Agent',
        corporateEmail:
            'phase13.agent.${DateTime.now().millisecondsSinceEpoch}@cleanza.com.tr',
        roleTemplate: 'customer_support_agent',
        reason: reason,
        isTestData: true,
        testRunId: 'AeZFpUZSoFhXpJxG0pWG',
      );
      _reasonController.clear();
      await _load();
      _showMessage('Test temsilcisi oluşturuldu.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Test temsilcisi oluşturulamadı.');
    }
  }

  Future<void> _savePermissions() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.updatePermissions(
        staffId: detail.summary.staffId,
        roleTemplate: _roleTemplate,
        permissions: _permissionToggles,
        reason: reason,
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Yetkiler güncellendi.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Yetkiler güncellenemedi.');
    }
  }

  Future<void> _saveProfile() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.updateProfile(
        staffId: detail.summary.staffId,
        reason: reason,
        firstName: _firstNameController.text.trim(),
        lastName: _lastNameController.text.trim(),
        teamId: _teamIdController.text.trim(),
        supervisorId: _supervisorIdController.text.trim(),
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Profil güncellendi.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Profil güncellenemedi.');
    }
  }

  Future<void> _terminateSelected() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('Sonlandırma gerekçesi zorunludur.');
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Kalıcı olarak sonlandır'),
        content: Text(
          '${detail.summary.displayName} kalıcı olarak sonlandırılacak. '
          'Bu işlem askıya almanın aksine geri alınamaz. Emin misiniz?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            style: FilledButton.styleFrom(backgroundColor: Colors.redAccent),
            child: const Text('Sonlandır'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    setState(() => _loading = true);
    try {
      await _service.terminateStaff(
        staffId: detail.summary.staffId,
        reason: reason,
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Personel kalıcı olarak sonlandırıldı.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Sonlandırma başarısız.');
    }
  }

  Future<void> _suspendSelected() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('Askıya alma gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.suspendStaff(
        staffId: detail.summary.staffId,
        reason: reason,
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Personel askıya alındı.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Askıya alma başarısız.');
    }
  }

  Future<void> _reactivateSelected() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('Yeniden etkinleştirme gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.reactivateStaff(
        staffId: detail.summary.staffId,
        reason: reason,
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Personel yeniden etkinleştirildi.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Yeniden etkinleştirme başarısız.');
    }
  }

  Future<void> _revokeSessionsSelected() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('Oturum iptali için gerekçe zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      await _service.revokeStaffSessions(
        staffId: detail.summary.staffId,
        reason: reason,
      );
      _reasonController.clear();
      await _load();
      await _openDetail(detail.summary.staffId);
      _showMessage('Oturumlar iptal edildi.');
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Oturum iptali başarısız.');
    }
  }

  void _showMessage(String text) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  bool get _selectedIsProtectedOwner =>
      _selected?.isProtectedSuperAdmin == true ||
      _selected?.summary.staffId == StaffModel.protectedSuperAdminUid;

  bool get _selectedIsSelf => _selected?.summary.staffId == widget.staff.uid;

  bool get _detailMutationsLocked =>
      _selectedIsProtectedOwner || _selectedIsSelf;

  bool _canSuspendSelected(AdminStaffDetail detail) =>
      !_detailMutationsLocked && detail.summary.employmentStatus == 'active';

  bool _canReactivateSelected(AdminStaffDetail detail) =>
      !_detailMutationsLocked && detail.summary.employmentStatus == 'suspended';

  bool _canTerminateSelected(AdminStaffDetail detail) =>
      !_detailMutationsLocked && detail.summary.employmentStatus != 'terminated';

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageStaff(widget.staff)) {
      return const Center(
        child: Text(
          'Personel yönetimi için yetkiniz yok.',
          style: TextStyle(color: AppTheme.textCream),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(20),
      child: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            )
          : Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(flex: 5, child: _listPane()),
                const SizedBox(width: 16),
                Expanded(flex: 6, child: _detailPane()),
              ],
            ),
    );
  }

  Widget _listPane() {
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Çalışanlar',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
                fontSize: 18,
              ),
            ),
            const SizedBox(height: 8),
            if (_error != null) ...[
              Text(_error!, style: const TextStyle(color: Colors.redAccent)),
              TextButton(
                key: const Key('staff-list-retry'),
                onPressed: _load,
                child: const Text('Tekrar dene'),
              ),
            ],
            Semantics(
              label: 'staff-audit-reason',
              textField: true,
              child: TextField(
                key: const Key('staff-audit-reason'),
                controller: _reasonController,
                enabled: !_loading,
                style: const TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'İşlem gerekçesi',
                  hintText: 'Denetim kaydı için zorunlu',
                ),
              ),
            ),
            const SizedBox(height: 8),
            Semantics(
              label: 'staff-create-sandbox-agent',
              button: true,
              child: ElevatedButton(
                key: const Key('staff-create-sandbox-agent'),
                onPressed: _loading ? null : _createSandboxAgent,
                child: const Text('Sandbox test temsilcisi oluştur'),
              ),
            ),
            const SizedBox(height: 12),
            Expanded(
              child: ListView.builder(
                itemCount: _items.length,
                itemBuilder: (context, index) {
                  final item = _items[index];
                  return Semantics(
                    label: 'staff-row-${item.staffId}',
                    button: true,
                    child: ListTile(
                      key: Key('staff-row-${item.staffId}'),
                      selected: _selected?.summary.staffId == item.staffId,
                      title: Text(
                        item.displayName.isEmpty
                            ? item.corporateEmail
                            : item.displayName,
                        style: const TextStyle(color: AppTheme.textCream),
                      ),
                      subtitle: Text(
                        '${StaffPermissionCatalog.roleLabels[item.roleTemplate] ?? item.roleTemplate} • ${item.employmentStatus}',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.7),
                        ),
                      ),
                      trailing: Text(
                        '${item.permissionSummary} yetki',
                        style: const TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 11,
                        ),
                      ),
                      onTap: () => _openDetail(item.staffId),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _detailPane() {
    final detail = _selected;
    if (detail == null) {
      return const Card(
        color: AppTheme.surfaceOlive,
        child: Center(
          child: Text(
            'Detay için bir personel seçin.',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }
    final protectedOwner = _selectedIsProtectedOwner;
    final mutationsLocked = _detailMutationsLocked;
    final canSuspend = _canSuspendSelected(detail);
    final canReactivate = _canReactivateSelected(detail);
    final canTerminate = _canTerminateSelected(detail);
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: ListView(
          children: [
            Text(
              detail.summary.displayName,
              style: const TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
                fontSize: 18,
              ),
            ),
            Text(
              detail.summary.corporateEmail,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.75),
              ),
            ),
            if (protectedOwner) ...[
              const SizedBox(height: 8),
              const Text(
                'Korumalı süper yönetici: askıya alma, sonlandırma ve yetki düşürme devre dışıdır.',
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
              ),
            ] else if (_selectedIsSelf) ...[
              const SizedBox(height: 8),
              const Text(
                'Kendi kaydınızda durum ve yetki değişikliği yapılamaz.',
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _firstNameController,
                    enabled: !mutationsLocked,
                    style: const TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Ad'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextField(
                    controller: _lastNameController,
                    enabled: !mutationsLocked,
                    style: const TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Soyad'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _teamIdController,
                    enabled: !mutationsLocked,
                    style: const TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Takım'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextField(
                    controller: _supervisorIdController,
                    enabled: !mutationsLocked,
                    style: const TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Süpervizör ID'),
                  ),
                ),
              ],
            ),
            if (!mutationsLocked) ...[
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton(
                  onPressed: _loading ? null : _saveProfile,
                  child: const Text('Profili Kaydet'),
                ),
              ),
            ],
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _roleTemplate,
              dropdownColor: AppTheme.surfaceOlive,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'Rol şablonu'),
              items: StaffPermissionCatalog.roleTemplates
                  .map(
                    (role) => DropdownMenuItem(
                      value: role,
                      child: Text(
                        StaffPermissionCatalog.roleLabels[role] ?? role,
                      ),
                    ),
                  )
                  .toList(),
              onChanged: mutationsLocked
                  ? null
                  : (value) =>
                        setState(() => _roleTemplate = value ?? _roleTemplate),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _reasonController,
              style: const TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'İşlem gerekçesi',
                hintText: 'Denetim kaydı için zorunlu',
              ),
            ),
            const SizedBox(height: 12),
            ExpansionTile(
              key: const Key('staff-advanced-permissions'),
              title: const Text(
                'Gelişmiş yetki anahtarları',
                style: TextStyle(color: AppTheme.textCream),
              ),
              initiallyExpanded: _advancedOpen,
              onExpansionChanged: (open) =>
                  setState(() => _advancedOpen = open),
              children: [
                for (final scope in StaffPermissionCatalog.scopes)
                  Semantics(
                    label: 'staff-permission-$scope',
                    child: SwitchListTile(
                      title: Text(
                        StaffPermissionCatalog.permissionLabels[scope] ?? scope,
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 13,
                        ),
                      ),
                      value: _permissionToggles[scope] == true,
                      onChanged: mutationsLocked
                          ? null
                          : (value) => setState(() {
                              _permissionToggles[scope] = value == true;
                            }),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (!mutationsLocked)
                  Semantics(
                    label: 'staff-save-permissions',
                    button: true,
                    child: ElevatedButton(
                      onPressed: _loading ? null : _savePermissions,
                      child: const Text('Yetkileri kaydet'),
                    ),
                  ),
                if (canSuspend)
                  Semantics(
                    label: 'staff-suspend',
                    button: true,
                    child: OutlinedButton(
                      onPressed: _loading ? null : _suspendSelected,
                      child: const Text('Askıya al'),
                    ),
                  ),
                if (canReactivate)
                  Semantics(
                    label: 'staff-reactivate',
                    button: true,
                    child: OutlinedButton(
                      onPressed: _loading ? null : _reactivateSelected,
                      child: const Text('Yeniden etkinleştir'),
                    ),
                  ),
                if (!mutationsLocked)
                  OutlinedButton(
                    onPressed: _loading ? null : _revokeSessionsSelected,
                    child: const Text('Oturumları iptal et'),
                  ),
                if (canTerminate)
                  Semantics(
                    label: 'staff-terminate',
                    button: true,
                    child: OutlinedButton(
                      onPressed: _loading ? null : _terminateSelected,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.redAccent,
                        side: const BorderSide(color: Colors.redAccent),
                      ),
                      child: const Text('Kalıcı Olarak Sonlandır'),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 16),
            const Text(
              'Değişiklik geçmişi',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.bold,
              ),
            ),
            for (final entry in detail.history)
              ListTile(
                dense: true,
                title: Text(
                  '${entry['action']} • ${entry['reason']}',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 12,
                  ),
                ),
                subtitle: Text(
                  'Korelasyon: ${entry['correlationId']}',
                  style: const TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 11,
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
