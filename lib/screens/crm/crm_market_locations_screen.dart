import 'package:flutter/material.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/crm/crm_staff_environment.dart';
import '../../core/crm/market_location_labels.dart';
import '../../core/services/service_catalog.dart';
import '../../core/theme/app_theme.dart';
import '../../models/staff_model.dart';
import '../../services/market_location_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmMarketLocationsScreen extends StatefulWidget {
  const CrmMarketLocationsScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  State<CrmMarketLocationsScreen> createState() =>
      _CrmMarketLocationsScreenState();
}

class _CrmMarketLocationsScreenState extends State<CrmMarketLocationsScreen> {
  final _service = MarketLocationService();
  final _searchController = TextEditingController();
  bool _loading = true;
  String? _error;
  List<MarketCitySummary> _cities = const [];
  List<MarketCitySummary> _filteredCities = const [];
  MarketCitySummary? _selectedCity;
  List<MarketDistrictSummary> _districts = const [];
  IzmirPilotStatus? _pilot;
  int _provinceCount = 0;

  String get _environment => CrmStaffEnvironment.environmentFor(widget.staff);
  String? get _testRunId => CrmStaffEnvironment.testRunIdFor(widget.staff);

  @override
  void initState() {
    super.initState();
    _loadCities();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _applySearch(String query) {
    final needle = query.trim().toLowerCase();
    setState(() {
      _filteredCities = needle.isEmpty
          ? _cities
          : _cities
                .where((c) => c.city.toLowerCase().contains(needle))
                .toList();
    });
  }

  Future<void> _loadCities() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final cities = await _service.listCities(
        environment: _environment,
        testRunId: _testRunId,
        query: _searchController.text.trim(),
      );
      final pilot = await _service.getIzmirPilotStatus(
        environment: _environment,
        testRunId: _testRunId,
      );
      if (!mounted) return;
      setState(() {
        _cities = cities;
        _filteredCities = cities;
        _provinceCount = cities.length;
        _pilot = pilot;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Pazar konumları yüklenemedi.';
        _loading = false;
      });
    }
  }

  Future<void> _openCity(MarketCitySummary city) async {
    setState(() {
      _selectedCity = city;
      _loading = true;
      _error = null;
    });
    try {
      final detail = await _service.loadCityDetail(
        city: city.city,
        environment: _environment,
        testRunId: _testRunId,
      );
      if (!mounted) return;
      setState(() {
        _districts = detail.districts;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Şehir detayı yüklenemedi.';
        _loading = false;
      });
    }
  }

  Future<void> _toggleDistrict(
    MarketDistrictSummary district, {
    required bool enableCustomers,
  }) async {
    if (!CrmPermissionGuard.canManageLocations(widget.staff)) return;
    if (_environment == 'sandbox' &&
        (_testRunId == null || _testRunId!.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox bölge değişikliği için testRun bağlamı gerekli.',
          ),
        ),
      );
      return;
    }
    final reason = await _promptReason(
      enableCustomers
          ? 'Bölge müşteri erişimi aç'
          : 'Bölge müşteri erişimi kapat',
    );
    if (reason == null) return;
    setState(() => _loading = true);
    try {
      await _service.updateDistrictSettings(
        city: district.city,
        district: district.district,
        reason: reason,
        consumerOnboarding: enableCustomers,
        corporateOnboarding: enableCustomers,
        providerOnboarding: true,
        normalJobs: enableCustomers,
        emergencyJobs: enableCustomers,
        marketState: enableCustomers ? 'customer_pilot' : 'provider_only',
        environment: _environment,
        testRunId: _testRunId,
      );
      if (_selectedCity != null) {
        await _openCity(_selectedCity!);
      }
      await _loadCities();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${district.district} güncellendi: ${enableCustomers ? 'açıldı' : 'kapatıldı'}',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('İlçe güncellenemedi: $e')));
    }
  }

  Future<void> _bulkOpenAllDistricts(MarketCitySummary city) async {
    if (!CrmPermissionGuard.canManageLocations(widget.staff)) return;
    if (_environment == 'sandbox' &&
        (_testRunId == null || _testRunId!.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox bölge değişikliği için testRun bağlamı gerekli.',
          ),
        ),
      );
      return;
    }
    final targets = _districts
        .where((d) => !(d.consumerOnboarding && d.corporateOnboarding))
        .toList();
    if (targets.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Tüm ilçeler zaten açık.')),
      );
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Tüm ilçelerde müşteri/kurumsal erişimi aç',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          '${city.city} iline bağlı ${targets.length} ilçede müşteri ve '
          'kurumsal erişim açılacak. Bu işlem geri alınamaz bir onay '
          'gerektirmez, her ilçe ayrı ayrı yine kapatılabilir. Devam '
          'edilsin mi?',
          style: const TextStyle(color: AppTheme.secondaryGrey),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Tümünü Aç'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final reason = await _promptReason(
      'Tüm ilçelerde müşteri erişimi aç (${targets.length} ilçe)',
    );
    if (reason == null) return;
    if (!mounted) return;
    setState(() => _loading = true);
    try {
      for (final district in targets) {
        await _service.updateDistrictSettings(
          city: district.city,
          district: district.district,
          reason: reason,
          consumerOnboarding: true,
          corporateOnboarding: true,
          providerOnboarding: true,
          normalJobs: true,
          emergencyJobs: true,
          marketState: 'customer_pilot',
          environment: _environment,
          testRunId: _testRunId,
        );
      }
      await _openCity(city);
      await _loadCities();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('${targets.length} ilçe açıldı.')),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Tümünü aç işlemi başarısız oldu: $e')),
      );
    }
  }

  Future<void> _bulkOpenAllCategories(MarketCitySummary city) async {
    if (!CrmPermissionGuard.canManageLocations(widget.staff)) return;
    if (_environment == 'sandbox' &&
        (_testRunId == null || _testRunId!.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox bölge değişikliği için testRun bağlamı gerekli.',
          ),
        ),
      );
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: const Text(
          'Tüm kategorileri kendi ekibimle kapsa',
          style: TextStyle(color: AppTheme.textCream),
        ),
        content: Text(
          '${city.city} iline bağlı tüm ilçelerde, tüm hizmet kategorileri '
          '"usta var" olarak işaretlenecek — kayıtlı usta olmasa bile '
          'müşteriler iş talebi oluşturabilecek. Bu talepler otomatik hiçbir '
          'ustaya gitmez; siz veya CRM ekibi bu işleri kendi ekibinize '
          '(Cleanza İç Ekip) manuel yönlendirmelisiniz. Devam edilsin mi?',
          style: const TextStyle(color: AppTheme.secondaryGrey),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Vazgeç'),
          ),
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Kapsa'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final reason = await _promptReason(
      'Tüm kategorileri iç ekiple kapsa (${city.city})',
    );
    if (reason == null) return;
    if (!mounted) return;
    setState(() => _loading = true);
    try {
      final result = await _service.bulkOpenCityAllCategories(
        city: city.city,
        reason: reason,
        environment: _environment,
        testRunId: _testRunId,
      );
      await _openCity(city);
      await _loadCities();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            '${result['districtCount']} ilçe, ${result['categoryCount']} '
            'kategori kapsandı.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _loading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('İşlem başarısız oldu: $e')),
      );
    }
  }

  Future<void> _setCategoryOverride({
    required MarketDistrictSummary district,
    required String categoryId,
    required bool? available,
  }) async {
    if (_environment == 'sandbox' &&
        (_testRunId == null || _testRunId!.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox bölge değişikliği için testRun bağlamı gerekli.',
          ),
        ),
      );
      return;
    }
    final label = available == true
        ? 'kategori aç'
        : available == false
        ? 'kategori kapat'
        : 'kategori otomatiğe döndür';
    final reason = await _promptReason('Manuel $label');
    if (reason == null) return;
    await _service.setCategoryAvailabilityOverride(
      city: district.city,
      district: district.district,
      categoryId: categoryId,
      available: available,
      reason: reason,
      environment: _environment,
      testRunId: _testRunId,
    );
    if (_selectedCity != null) {
      await _openCity(_selectedCity!);
    }
  }

  Future<void> _openCategoryOverrides(MarketDistrictSummary district) async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppTheme.surfaceOlive,
      isScrollControlled: true,
      builder: (ctx) {
        return DraggableScrollableSheet(
          initialChildSize: 0.75,
          maxChildSize: 0.92,
          expand: false,
          builder: (ctx, scrollController) {
            final categories = ServiceCatalog.all;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    '${district.district} — Kategori manuel kontrolü',
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.bold,
                      fontSize: 16,
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Text(
                    'Otomatik: usta varsa açık görünür. Açık/Kapalı seçilirse '
                    'usta durumundan bağımsız olarak sabitlenir.',
                    style: const TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 12,
                    ),
                  ),
                ),
                Expanded(
                  child: ListView.builder(
                    controller: scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: categories.length,
                    itemBuilder: (context, index) {
                      final category = categories[index];
                      final override =
                          district.categoryOverrides[category.serviceId];
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                category.serviceName,
                                style: const TextStyle(
                                  color: AppTheme.textCream,
                                ),
                              ),
                            ),
                            DropdownButton<bool?>(
                              value: override,
                              dropdownColor: AppTheme.surfaceOlive,
                              style: const TextStyle(
                                color: AppTheme.textCream,
                              ),
                              items: const [
                                DropdownMenuItem(
                                  value: null,
                                  child: Text('Otomatik'),
                                ),
                                DropdownMenuItem(
                                  value: true,
                                  child: Text('Açık'),
                                ),
                                DropdownMenuItem(
                                  value: false,
                                  child: Text('Kapalı'),
                                ),
                              ],
                              onChanged:
                                  CrmPermissionGuard.canManageLocations(
                                    widget.staff,
                                  )
                                  ? (value) async {
                                      Navigator.pop(ctx);
                                      await _setCategoryOverride(
                                        district: district,
                                        categoryId: category.serviceId,
                                        available: value,
                                      );
                                    }
                                  : null,
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ],
            );
          },
        );
      },
    );
  }

  Future<String?> _promptReason(String title) async {
    final ctrl = TextEditingController();
    String? errorText;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: AppTheme.surfaceOlive,
          title: Text(title, style: const TextStyle(color: AppTheme.textCream)),
          content: TextField(
            controller: ctrl,
            maxLines: 2,
            autofocus: true,
            style: const TextStyle(color: AppTheme.textCream),
            decoration: InputDecoration(
              labelText: 'Gerekçe / not',
              errorText: errorText,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Vazgeç'),
            ),
            TextButton(
              onPressed: () {
                if (ctrl.text.trim().length < 3) {
                  setDialogState(
                    () => errorText = 'En az 3 karakter girin',
                  );
                  return;
                }
                Navigator.pop(ctx, true);
              },
              child: const Text('Onayla'),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return null;
    return ctrl.text.trim();
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.sectionAllowed(widget.staff, 'marketLocations')) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu işlem için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }
    if (_loading && _cities.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      );
    }
    if (_error != null && _cities.isEmpty) {
      return Center(
        child: CrmQueryErrorCard(
          queryName: 'Lokasyon Yönetimi',
          error: Exception(_error ?? 'unknown'),
          onRetry: _loadCities,
        ),
      );
    }
    if (_selectedCity != null) {
      return _buildCityDetail();
    }
    return _buildCityList();
  }

  Widget _buildCityList() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_pilot?.pilotReviewRequired == true)
          Padding(
            padding: const EdgeInsets.all(12),
            child: CrmStatusChip(
              label:
                  _pilot!.pilotReviewMessage ??
                  'PİLOT HEDEFİ TAMAMLANDI — YÖNETİCİ İNCELEMESİ GEREKİYOR',
              color: Colors.orange,
            ),
          ),
        Padding(
          padding: const EdgeInsets.all(12),
          child: Text(
            'Türkiye il yönetimi: $_provinceCount il • İzmir pilotu: ${_pilot?.cleanJobsCompleted ?? 0} / ${_pilot?.targetCleanJobs ?? 20} temiz iş',
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: TextField(
            controller: _searchController,
            onChanged: _applySearch,
            decoration: const InputDecoration(
              labelText: 'İl veya ilçe ara',
              prefixIcon: Icon(Icons.search),
              border: OutlineInputBorder(),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: _filteredCities.length,
            separatorBuilder: (_, __) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final city = _filteredCities[index];
              return ListTile(
                tileColor: AppTheme.surfaceOlive,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
                title: Text(
                  city.city,
                  style: const TextStyle(color: AppTheme.textCream),
                ),
                subtitle: Text(
                  'Durum: ${MarketLocationLabels.marketStateFor(city.marketState)} • Müşteri ilçe: ${city.enabledConsumerDistrictCount} • Kurumsal ilçe: ${city.enabledCorporateDistrictCount}',
                  style: const TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 12,
                  ),
                ),
                trailing: const Icon(
                  Icons.chevron_right,
                  color: AppTheme.secondaryGrey,
                ),
                onTap: () => _openCity(city),
              );
            },
          ),
        ),
      ],
    );
  }

  Widget _buildCityDetail() {
    final city = _selectedCity!;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              IconButton(
                onPressed: () => setState(() => _selectedCity = null),
                icon: const Icon(Icons.arrow_back, color: AppTheme.textCream),
              ),
              Expanded(
                child: Text(
                  '${city.city} — İlçe kontrolleri',
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 16,
                  ),
                ),
              ),
              if (CrmPermissionGuard.canManageLocations(widget.staff))
                TextButton.icon(
                  onPressed: _loading ? null : () => _bulkOpenAllDistricts(city),
                  icon: const Icon(Icons.public, size: 18),
                  label: const Text('Tümünü Aç'),
                ),
              if (CrmPermissionGuard.canManageLocations(widget.staff))
                TextButton.icon(
                  onPressed: _loading ? null : () => _bulkOpenAllCategories(city),
                  icon: const Icon(Icons.groups_outlined, size: 18),
                  label: const Text('Ekibimle Kapsa'),
                ),
            ],
          ),
        ),
        if (_loading)
          const Expanded(
            child: Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
          )
        else
          Expanded(
            child: ListView.separated(
              padding: const EdgeInsets.all(12),
              itemCount: _districts.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final district = _districts[index];
                final enabled =
                    district.consumerOnboarding && district.corporateOnboarding;
                return Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: enabled
                          ? Colors.green.withValues(alpha: 0.35)
                          : AppTheme.secondaryGrey.withValues(alpha: 0.25),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        district.district,
                        style: const TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Müşteri: ${district.consumerOnboarding ? 'açık' : 'kapalı'} • Kurumsal: ${district.corporateOnboarding ? 'açık' : 'kapalı'} • Usta başvurusu: ${district.providerOnboarding ? 'açık' : 'kapalı'}',
                        style: const TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 12,
                        ),
                      ),
                      if (district.lastChangeReason != null) ...[
                        const SizedBox(height: 4),
                        Text(
                          'Son değişiklik: ${district.lastChangeReason}',
                          style: const TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 11,
                          ),
                        ),
                      ],
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        children: [
                          if (CrmPermissionGuard.canManageLocations(
                            widget.staff,
                          ))
                            Semantics(
                              label: 'market-district-enable',
                              button: true,
                              child: OutlinedButton(
                                onPressed: enabled
                                    ? null
                                    : () => _toggleDistrict(
                                        district,
                                        enableCustomers: true,
                                      ),
                                child: const Text('Müşteri/Kurumsal aç'),
                              ),
                            ),
                          if (CrmPermissionGuard.canManageLocations(
                            widget.staff,
                          ))
                            Semantics(
                              label: 'market-district-disable',
                              button: true,
                              child: OutlinedButton(
                                onPressed: !enabled
                                    ? null
                                    : () => _toggleDistrict(
                                        district,
                                        enableCustomers: false,
                                      ),
                                child: const Text('Müşteri/Kurumsal kapat'),
                              ),
                            ),
                          Semantics(
                            label: 'market-district-category-overrides',
                            button: true,
                            child: OutlinedButton(
                              onPressed: () => _openCategoryOverrides(district),
                              child: Text(
                                district.categoryOverrides.isEmpty
                                    ? 'Kategori kontrolü'
                                    : 'Kategori kontrolü (${district.categoryOverrides.length} manuel)',
                              ),
                            ),
                          ),
                        ],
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
