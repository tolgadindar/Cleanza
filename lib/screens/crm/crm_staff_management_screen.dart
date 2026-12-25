import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show Clipboard, ClipboardData;

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/staff_permission_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/staff_management_service.dart';

class CrmStaffManagementScreen extends StatefulWidget {
  const CrmStaffManagementScreen({super.key, required this.staff, this.service});

  final StaffModel staff;

  /// Test seam; production builds its own.
  final StaffManagementService? service;

  @override
  State<CrmStaffManagementScreen> createState() =>
      _CrmStaffManagementScreenState();
}

/// These fields set a temporary password for someone else. They are plain
/// text fields on purpose. Chrome's password manager drops the signed-in
/// admin's own saved password into any password-type input here as soon as it
/// gets focus, also one marked `new-password` (measured on the live site,
/// 2026-12-13), and whatever is in the field becomes the new account's
/// password. On the web an obscured field is always a password-type input, so
/// the text is shown instead: the admin reads it out to the person anyway.
const _otherPersonsPasswordKeyboard = TextInputType.visiblePassword;

class _CrmStaffManagementScreenState extends State<CrmStaffManagementScreen> {
  late final StaffManagementService _service =
      widget.service ?? StaffManagementService();
  final _reasonController = TextEditingController();
  final _firstNameController = TextEditingController();
  final _lastNameController = TextEditingController();
  final _teamIdController = TextEditingController();
  final _supervisorIdController = TextEditingController();
  final _newFirstNameController = TextEditingController();
  final _newLastNameController = TextEditingController();
  final _newEmailController = TextEditingController();
  final _newPasswordController = TextEditingController();
  String _newRoleTemplate = 'customer_support_agent';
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
    _newFirstNameController.dispose();
    _newLastNameController.dispose();
    _newEmailController.dispose();
    _newPasswordController.dispose();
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
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Personel listesi yüklenemedi: $e';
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
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Personel detayı yüklenemedi: $e';
      });
    }
  }

  /// Real (non-sandbox) staff onboarding — previously this screen only
  /// exposed _createSandboxAgent (fixed @cleanza.com.tr sandbox email,
  /// isTestData: true), so there was no way to actually onboard a real
  /// employee from the CRM at all despite createStaffAccount supporting it.
  Future<void> _createRealStaff() async {
    final reason = _reasonController.text.trim();
    final firstName = _newFirstNameController.text.trim();
    final lastName = _newLastNameController.text.trim();
    final email = _newEmailController.text.trim();
    final chosenPassword = _newPasswordController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    if (firstName.isEmpty || lastName.isEmpty || email.isEmpty) {
      _showMessage('Ad, soyad ve e-posta zorunludur.');
      return;
    }
    if (chosenPassword.isNotEmpty && chosenPassword.length < 8) {
      _showMessage('Şifre en az 8 karakter olmalıdır.');
      return;
    }
    setState(() => _loading = true);
    try {
      final result = await _service.createStaff(
        firstName: firstName,
        lastName: lastName,
        corporateEmail: email,
        roleTemplate: _newRoleTemplate,
        reason: reason,
        isTestData: false,
        password: chosenPassword.isEmpty ? null : chosenPassword,
      );
      _reasonController.clear();
      _newFirstNameController.clear();
      _newLastNameController.clear();
      _newEmailController.clear();
      _newPasswordController.clear();
      await _load();
      if (result.temporaryPassword != null) {
        if (!mounted) return;
        setState(() => _loading = false);
        await _showTemporaryPasswordDialog(
          email: email,
          password: result.temporaryPassword!,
        );
        return;
      }
      _showMessage('Personel hesabı oluşturuldu.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Personel oluşturulamadı: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Test temsilcisi oluşturulamadı: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Yetkiler güncellenemedi: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Profil güncellenemedi: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Sonlandırma başarısız: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Askıya alma başarısız: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Yeniden etkinleştirme başarısız: $e');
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
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Oturum iptali başarısız: $e');
    }
  }

  // Default Firebase Auth reset emails (shared firebaseapp.com sender, no
  // custom SPF/DKIM) are frequently dropped or spam-filtered by Gmail before
  // reaching new hires. This generates the same reset link server-side via
  // admin.auth().generatePasswordResetLink so it can be handed to the
  // employee directly (WhatsApp/SMS) instead of depending on email delivery.
  Future<void> _generateResetLink() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    setState(() => _loading = true);
    try {
      final link = await _service.generatePasswordResetLink(
        staffId: detail.summary.staffId,
        reason: reason,
      );
      _reasonController.clear();
      if (!mounted) return;
      setState(() => _loading = false);
      await _showResetLinkDialog(link);
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Şifre belirleme linki oluşturulamadı: $e');
    }
  }

  Future<void> _showResetLinkDialog(String link) async {
    await showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Şifre belirleme linki'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Bu linki personele WhatsApp/SMS ile iletin. Link tek '
              'kullanımlıktır ve süresi dolabilir.',
            ),
            const SizedBox(height: 12),
            SelectableText(link),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: link));
              if (c.mounted) Navigator.pop(c);
              _showMessage('Link panoya kopyalandı.');
            },
            child: const Text('Kopyala ve Kapat'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Kapat'),
          ),
        ],
      ),
    );
  }

  Future<void> _showTemporaryPasswordDialog({
    required String email,
    required String password,
    String title = 'Personel hesabı oluşturuldu',
  }) async {
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (c) => AlertDialog(
        title: Text(title),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('E-posta: $email'),
            const SizedBox(height: 8),
            const Text(
              'Geçici şifre (bu ekranı kapattıktan sonra bir daha '
              'görüntülenemez — hemen personele iletin):',
            ),
            const SizedBox(height: 8),
            SelectableText(
              password,
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: password));
              if (c.mounted) Navigator.pop(c);
              _showMessage('Şifre panoya kopyalandı.');
            },
            child: const Text('Kopyala ve Kapat'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Kapat'),
          ),
        ],
      ),
    );
  }

  // Reset-link (e-posta) veya davet e-postası çalışmayan/gecikmiş mevcut
  // hesaplar için — admin doğrudan yeni bir şifre atar (auth().updateUser),
  // e-postaya hiç bağımlı kalmadan. Aynı mekanizmanın hesap oluşturma
  // sırasındaki karşılığı createStaffAccountHandler'daki temporaryPassword.
  Future<void> _setPasswordDirectly() async {
    final detail = _selected;
    if (detail == null) return;
    final reason = _reasonController.text.trim();
    if (reason.length < 3) {
      _showMessage('İşlem gerekçesi zorunludur.');
      return;
    }
    final chosenPassword = await _promptPasswordChoice();
    if (chosenPassword == null) return;
    if (chosenPassword.isNotEmpty && chosenPassword.length < 8) {
      _showMessage('Şifre en az 8 karakter olmalıdır.');
      return;
    }
    setState(() => _loading = true);
    try {
      final password = await _service.setStaffPassword(
        staffId: detail.summary.staffId,
        reason: reason,
        password: chosenPassword.isEmpty ? null : chosenPassword,
      );
      _reasonController.clear();
      if (!mounted) return;
      setState(() => _loading = false);
      await _showTemporaryPasswordDialog(
        email: detail.summary.corporateEmail,
        password: password,
        title: 'Şifre belirlendi',
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      _showMessage('Şifre belirlenemedi: $e');
    }
  }

  Future<String?> _promptPasswordChoice() async {
    final controller = TextEditingController();
    final result = await showDialog<String>(
      context: context,
      builder: (c) => Builder(
        builder: (c) => AlertDialog(
          title: const Text('Yeni şifre'),
          content: TextField(
            key: const Key('staff-set-password-field'),
            controller: controller,
            keyboardType: _otherPersonsPasswordKeyboard,
            autofillHints: null,
            autocorrect: false,
            enableSuggestions: false,
            decoration: const InputDecoration(
              labelText: 'Şifre (boş bırakılırsa otomatik üretilir)',
              helperText: 'Belirlerseniz en az 8 karakter olmalı.',
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c),
              child: const Text('Vazgeç'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, controller.text.trim()),
              child: const Text('Şifreyi Belirle'),
            ),
          ],
        ),
      ),
    );
    return result;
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

  // reactivateStaffAccountHandler (staff_management.ts) just sets
  // employmentStatus to 'active' unconditionally — it isn't suspend-only.
  // Gating this button to 'suspended' only left every newly-invited staff
  // member (employmentStatus: 'invited', isActive: false at creation) with
  // no path to ever reach 'active': they'd set a password, hit "Personel
  // hesabınız aktif değil" on every CRM entry, and stay stuck permanently.
  bool _canReactivateSelected(AdminStaffDetail detail) =>
      !_detailMutationsLocked &&
      (detail.summary.employmentStatus == 'suspended' ||
          detail.summary.employmentStatus == 'invited');

  bool _canTerminateSelected(AdminStaffDetail detail) =>
      !_detailMutationsLocked && detail.summary.employmentStatus != 'terminated';

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageStaff(widget.staff)) {
      return Center(
        child: Text(
          'Personel yönetimi için yetkiniz yok.',
          style: TextStyle(color: AppTheme.textCream),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(20),
      child: _loading
          ? Center(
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
            Text(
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
                style: TextStyle(color: AppTheme.textCream),
                decoration: const InputDecoration(
                  labelText: 'İşlem gerekçesi',
                  hintText: 'Denetim kaydı için zorunlu',
                ),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'Yeni personel oluştur',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.bold,
                fontSize: 13,
              ),
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _newFirstNameController,
                    enabled: !_loading,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Ad'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _newLastNameController,
                    enabled: !_loading,
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Soyad'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _newEmailController,
              enabled: !_loading,
              keyboardType: TextInputType.emailAddress,
              style: TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(labelText: 'E-posta'),
            ),
            const SizedBox(height: 8),
            TextField(
              key: const Key('staff-create-password-field'),
              controller: _newPasswordController,
              enabled: !_loading,
              keyboardType: _otherPersonsPasswordKeyboard,
              autofillHints: null,
              autocorrect: false,
              enableSuggestions: false,
              style: TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'Şifre (boş bırakılırsa otomatik üretilir)',
                helperText: 'Belirlerseniz en az 8 karakter olmalı.',
              ),
            ),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: _newRoleTemplate,
              dropdownColor: AppTheme.surfaceOlive,
              style: TextStyle(color: AppTheme.textCream),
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
              onChanged: _loading
                  ? null
                  : (value) =>
                        setState(() => _newRoleTemplate = value ?? _newRoleTemplate),
            ),
            const SizedBox(height: 8),
            Semantics(
              label: 'staff-create-real-agent',
              button: true,
              child: ElevatedButton(
                key: const Key('staff-create-real-agent'),
                onPressed: _loading ? null : _createRealStaff,
                child: const Text('Personel Oluştur'),
              ),
            ),
            const SizedBox(height: 12),
            Semantics(
              label: 'staff-create-sandbox-agent',
              button: true,
              child: OutlinedButton(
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
                        style: TextStyle(color: AppTheme.textCream),
                      ),
                      subtitle: Text(
                        '${StaffPermissionCatalog.roleLabels[item.roleTemplate] ?? item.roleTemplate} • ${item.employmentStatus}',
                        style: TextStyle(
                          color: AppTheme.textCream.withValues(alpha: 0.7),
                        ),
                      ),
                      trailing: Text(
                        '${item.permissionSummary} yetki',
                        style: TextStyle(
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
      return Card(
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
    // The server gives a changed role that role's own permissions; the switches
    // below still show the old role's, so they wait until the role is saved.
    final roleChangePending = _roleTemplate != detail.summary.roleTemplate;
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: ListView(
          children: [
            Text(
              detail.summary.displayName,
              style: TextStyle(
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
              Text(
                'Korumalı süper yönetici: askıya alma, sonlandırma ve yetki düşürme devre dışıdır.',
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 12),
              ),
            ] else if (_selectedIsSelf) ...[
              const SizedBox(height: 8),
              Text(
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
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Ad'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextField(
                    controller: _lastNameController,
                    enabled: !mutationsLocked,
                    style: TextStyle(color: AppTheme.textCream),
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
                    style: TextStyle(color: AppTheme.textCream),
                    decoration: const InputDecoration(labelText: 'Takım'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: TextField(
                    controller: _supervisorIdController,
                    enabled: !mutationsLocked,
                    style: TextStyle(color: AppTheme.textCream),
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
              style: TextStyle(color: AppTheme.textCream),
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
                  : (value) => setState(() {
                      _roleTemplate = value ?? _roleTemplate;
                      // No half-made switch change rides along with a new role.
                      _permissionToggles = Map<String, bool>.from(
                        detail.permissions,
                      );
                    }),
            ),
            if (roleChangePending) ...[
              const SizedBox(height: 8),
              Text(
                'Rol değişince yetkiler yeni rolün varsayılanlarına döner. '
                'Özel yetki vermek için önce rolü kaydedin.',
                key: const Key('staff-role-change-notice'),
                style: TextStyle(color: AppTheme.accentMustard, fontSize: 13),
              ),
            ],
            const SizedBox(height: 12),
            TextField(
              controller: _reasonController,
              style: TextStyle(color: AppTheme.textCream),
              decoration: const InputDecoration(
                labelText: 'İşlem gerekçesi',
                hintText: 'Denetim kaydı için zorunlu',
              ),
            ),
            const SizedBox(height: 12),
            ExpansionTile(
              key: const Key('staff-advanced-permissions'),
              title: Text(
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
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontSize: 13,
                        ),
                      ),
                      value: _permissionToggles[scope] == true,
                      onChanged: mutationsLocked || roleChangePending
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
                      child: Text(
                        detail.summary.employmentStatus == 'invited'
                            ? 'Aktifleştir'
                            : 'Yeniden etkinleştir',
                      ),
                    ),
                  ),
                if (!mutationsLocked)
                  OutlinedButton(
                    onPressed: _loading ? null : _revokeSessionsSelected,
                    child: const Text('Oturumları iptal et'),
                  ),
                if (!mutationsLocked)
                  Semantics(
                    label: 'staff-generate-reset-link',
                    button: true,
                    child: OutlinedButton(
                      key: const Key('staff-generate-reset-link'),
                      onPressed: _loading ? null : _generateResetLink,
                      child: const Text('Şifre Belirleme Linki Oluştur'),
                    ),
                  ),
                if (!mutationsLocked)
                  Semantics(
                    label: 'staff-set-password',
                    button: true,
                    child: OutlinedButton(
                      key: const Key('staff-set-password'),
                      onPressed: _loading ? null : _setPasswordDirectly,
                      child: const Text('Şifre Belirle'),
                    ),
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
            Text(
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
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 12,
                  ),
                ),
                subtitle: Text(
                  'Korelasyon: ${entry['correlationId']}',
                  style: TextStyle(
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
