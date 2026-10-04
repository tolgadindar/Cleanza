import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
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
  final _quickFixEmailController = TextEditingController();
  final _recalcEmailController = TextEditingController();
  final _hoursEmailController = TextEditingController();
  final _kycEmailController = TextEditingController();
  final _kycFirstNameController = TextEditingController();
  final _kycLastNameController = TextEditingController();
  final _kycIdentityNumberController = TextEditingController();
  final _kycAddressController = TextEditingController();
  final _lockEmailController = TextEditingController();
  final _adminService = AdminOperationsService();
  final _academyService = AcademyService();
  bool _quickFixBusy = false;
  bool _recalcBusy = false;
  bool _hoursBusy = false;
  bool _kycBusy = false;
  bool _lockBusy = false;

  bool _searching = false;
  List<Map<String, dynamic>> _searchResults = const [];

  Map<String, dynamic>? _selectedProvider;
  bool _statusLoading = false;
  String? _statusError;
  Map<String, dynamic>? _status;

  bool get _authorized =>
      CrmPermissionGuard.canAcademyCertificationsManage(widget.staff);

  // Bu ekran gerçek (live) ustalara elle sertifika vermek için var — arama
  // personelin kendi staff.environment değerine kilitliyse gerçek ustalar
  // hiç bulunamaz (isTestData filtresi eşleşmez). Varsayılan 'live', ama
  // sandbox test ustaları için elle değiştirilebilir.
  String _environment = 'live';

  @override
  void dispose() {
    _searchController.dispose();
    _quickFixEmailController.dispose();
    _recalcEmailController.dispose();
    _hoursEmailController.dispose();
    _kycEmailController.dispose();
    _kycFirstNameController.dispose();
    _kycLastNameController.dispose();
    _kycIdentityNumberController.dispose();
    _kycAddressController.dispose();
    _lockEmailController.dispose();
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

  Future<void> _confirmRevertAccidentalProvider(
    Map<String, dynamic> provider,
  ) async {
    final providerId = '${provider['id'] ?? ''}';
    if (providerId.isEmpty) return;
    final reasonController = TextEditingController(
      text: 'Usta mülakat ekranına yanlışlıkla girildi, başvuru tamamlanmadı.',
    );
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Usta kaydını geri al'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Bu hesap incelemeye alınmış veya onaylanmış bir usta '
              'başvurusuysa reddedilir. Sadece kazara başlatılmış, '
              'incelenmemiş kayıtlar geri alınabilir.',
            ),
            const SizedBox(height: 12),
            TextField(
              controller: reasonController,
              decoration: const InputDecoration(labelText: 'Gerekçe'),
              maxLines: 2,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Geri Al'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await _adminService.revertAccidentalProviderRegistration(
        userId: providerId,
        reason: reasonController.text.trim(),
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Usta kaydı geri alındı.')),
      );
      await _loadStatus();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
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

  Future<void> _quickFixByEmail() async {
    final email = _quickFixEmailController.text.trim();
    if (email.isEmpty) return;
    setState(() => _quickFixBusy = true);
    try {
      await _adminService.revertAccidentalProviderRegistration(
        email: email,
        reason: 'Müşteri hesabı yanlışlıkla usta mülakatına girdi, başvuru tamamlanmadı.',
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Usta kaydı geri alındı.')),
      );
      _quickFixEmailController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    } finally {
      if (mounted) setState(() => _quickFixBusy = false);
    }
  }

  Future<void> _recalcTrustByEmail() async {
    final email = _recalcEmailController.text.trim();
    if (email.isEmpty) return;
    setState(() => _recalcBusy = true);
    try {
      await _adminService.recalculateProviderTrust(
        email: email,
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Güven profili yeniden hesaplandı.')),
      );
      _recalcEmailController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    } finally {
      if (mounted) setState(() => _recalcBusy = false);
    }
  }

  Future<void> _widenHoursByEmail() async {
    final email = _hoursEmailController.text.trim();
    if (email.isEmpty) return;
    setState(() => _hoursBusy = true);
    try {
      await _adminService.updateProviderAvailability(
        email: email,
        reason: 'Canlı test — usta çalışma saatleri gece dahil genişletildi.',
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Çalışma saatleri 00:00-23:59 olarak güncellendi.')),
      );
      _hoursEmailController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    } finally {
      if (mounted) setState(() => _hoursBusy = false);
    }
  }

  Future<void> _setCustomerPaymentIdentity() async {
    final email = _kycEmailController.text.trim();
    final firstName = _kycFirstNameController.text.trim();
    final lastName = _kycLastNameController.text.trim();
    final identityNumber = _kycIdentityNumberController.text.trim();
    final address = _kycAddressController.text.trim();
    if (email.isEmpty ||
        firstName.isEmpty ||
        lastName.isEmpty ||
        identityNumber.isEmpty ||
        address.isEmpty) {
      return;
    }
    setState(() => _kycBusy = true);
    try {
      await _adminService.setCustomerPaymentIdentity(
        email: email,
        firstName: firstName,
        lastName: lastName,
        identityNumber: identityNumber,
        verifiedAddress: address,
        reason: 'Canlı kart testi — müşteri KYC ekranı henüz yok, admin ile dolduruldu.',
        environment: _environment,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Müşteri ödeme kimlik bilgileri kaydedildi.')),
      );
      _kycEmailController.clear();
      _kycFirstNameController.clear();
      _kycLastNameController.clear();
      _kycIdentityNumberController.clear();
      _kycAddressController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    } finally {
      if (mounted) setState(() => _kycBusy = false);
    }
  }

  Future<void> _releaseProviderActiveJobLock() async {
    final email = _lockEmailController.text.trim();
    if (email.isEmpty) return;
    setState(() => _lockBusy = true);
    try {
      await _adminService.releaseProviderActiveJobLock(
        email: email,
        reason: 'Bozuk/eski test işi ustayı Aktif İş ekranına kilitledi — kilit temizlendi.',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Usta aktif iş kilidi temizlendi.')),
      );
      _lockEmailController.clear();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İşlem başarısız: $e')));
    } finally {
      if (mounted) setState(() => _lockBusy = false);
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
                // The quick-fix panels below grow with every new admin
                // tool added here; without this Expanded+ScrollView the
                // newest panel silently clips past the bottom of the
                // fixed-height sidebar in release web builds (no overflow
                // warning, no scrollbar — it's just gone).
                Expanded(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: AppTheme.accentMustard),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Yanlışlıkla Usta Olan Hesabı E-postayla Düzelt',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _quickFixEmailController,
                        decoration: const InputDecoration(
                          labelText: 'Müşteri e-postası',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      FilledButton(
                        onPressed: _quickFixBusy ? null : _quickFixByEmail,
                        child: _quickFixBusy
                            ? const SizedBox(
                                height: 16,
                                width: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Usta Kaydını Geri Al'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: AppTheme.accentMustard),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Usta Güven Profilini Yeniden Hesapla (belge/eğitim durumu takıldıysa)',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _recalcEmailController,
                        decoration: const InputDecoration(
                          labelText: 'Usta e-postası',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      FilledButton(
                        onPressed: _recalcBusy ? null : _recalcTrustByEmail,
                        child: _recalcBusy
                            ? const SizedBox(
                                height: 16,
                                width: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Güveni Yeniden Hesapla'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: AppTheme.accentMustard),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Usta Çalışma Saatlerini Genişlet (00:00-23:59)',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _hoursEmailController,
                        decoration: const InputDecoration(
                          labelText: 'Usta e-postası',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      FilledButton(
                        onPressed: _hoursBusy ? null : _widenHoursByEmail,
                        child: _hoursBusy
                            ? const SizedBox(
                                height: 16,
                                width: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Saatleri Genişlet'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: AppTheme.accentMustard),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Müşteri Ödeme Kimliği (KYC ekranı yok — geçici admin girişi)',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _kycEmailController,
                        decoration: const InputDecoration(
                          labelText: 'Müşteri e-postası',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _kycFirstNameController,
                        decoration: const InputDecoration(
                          labelText: 'Ad',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _kycLastNameController,
                        decoration: const InputDecoration(
                          labelText: 'Soyad',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _kycIdentityNumberController,
                        decoration: const InputDecoration(
                          labelText: 'TC Kimlik No',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _kycAddressController,
                        decoration: const InputDecoration(
                          labelText: 'Doğrulanmış tam adres',
                          isDense: true,
                        ),
                        minLines: 2,
                        maxLines: 3,
                      ),
                      const SizedBox(height: 6),
                      FilledButton(
                        onPressed: _kycBusy ? null : _setCustomerPaymentIdentity,
                        child: _kycBusy
                            ? const SizedBox(
                                height: 16,
                                width: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Kaydet'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    border: Border.all(color: AppTheme.accentMustard),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Usta Aktif İş Kilidini Temizle (bozuk/eski test işi)',
                        style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _lockEmailController,
                        decoration: const InputDecoration(
                          labelText: 'Usta e-postası',
                          isDense: true,
                        ),
                      ),
                      const SizedBox(height: 6),
                      FilledButton(
                        onPressed: _lockBusy ? null : _releaseProviderActiveJobLock,
                        child: _lockBusy
                            ? const SizedBox(
                                height: 16,
                                width: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : const Text('Kilidi Temizle'),
                      ),
                    ],
                  ),
                ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'live', label: Text('Canlı')),
                    ButtonSegment(value: 'sandbox', label: Text('Sandbox')),
                  ],
                  selected: {_environment},
                  onSelectionChanged: (selection) {
                    setState(() => _environment = selection.first);
                    if (_searchController.text.trim().length >= 2) _search();
                  },
                ),
                const SizedBox(height: 8),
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
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: () => _confirmRevertAccidentalProvider(provider),
          icon: const Icon(Icons.undo, size: 18),
          label: const Text('Yanlışlıkla Başlatılan Usta Kaydını Geri Al'),
        ),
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
