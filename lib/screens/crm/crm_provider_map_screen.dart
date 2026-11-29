import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

import '../../core/crm/crm_staff_environment.dart';
import '../../core/crm/provider_map_data.dart';
import '../../core/theme/app_theme.dart';
import '../../features/job_create/job_intake_config.dart';
import '../../models/staff_model.dart';
import '../../services/admin_operations_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

enum CrmProviderMapMode { map, emergency }

class CrmProviderMapScreen extends StatefulWidget {
  const CrmProviderMapScreen({
    super.key,
    required this.staff,
    this.mode = CrmProviderMapMode.map,
  });

  final StaffModel staff;
  final CrmProviderMapMode mode;

  @override
  State<CrmProviderMapScreen> createState() => _CrmProviderMapScreenState();
}

class _CrmProviderMapScreenState extends State<CrmProviderMapScreen> {
  final _service = AdminOperationsService();
  final _cityController = TextEditingController();
  final _districtController = TextEditingController();
  final _neighborhoodController = TextEditingController();
  final _categoryController = TextEditingController();
  bool _availableOnly = false;
  bool _emergencyOnly = false;
  bool _showTechnical = false;
  late String _environment;
  AdminProviderMapItem? _selected;
  Future<AdminProviderMapResult>? _result;
  final _emergencyJobIdController = TextEditingController();
  Future<Map<String, dynamic>>? _emergencyCandidatesResult;

  bool get _isEmergency => widget.mode == CrmProviderMapMode.emergency;

  @override
  void initState() {
    super.initState();
    _environment = CrmStaffEnvironment.environmentFor(widget.staff);
    if (_isEmergency) _emergencyOnly = true;
  }

  @override
  void dispose() {
    _cityController.dispose();
    _districtController.dispose();
    _neighborhoodController.dispose();
    _categoryController.dispose();
    _emergencyJobIdController.dispose();
    super.dispose();
  }

  String? get _testRunId => CrmStaffEnvironment.testRunIdFor(widget.staff);

  void _load() {
    if (_environment == 'sandbox' &&
        (_testRunId == null || _testRunId!.isEmpty)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox acil sevk için izole test oturumu gerekli. Personel testRun bağlamı bulunamadı.',
          ),
        ),
      );
      return;
    }
    setState(() {
      _selected = null;
      _result = _service.providerMap(
        environment: _environment,
        testRunId: _testRunId ?? '',
        city: _cityController.text.trim(),
        district: _districtController.text.trim(),
        neighborhood: _neighborhoodController.text.trim(),
        category: _categoryController.text.trim(),
        availableOnly: _availableOnly,
        emergencyOnly: _emergencyOnly,
      );
    });
  }

  void _loadEmergencyCandidatesForJob() {
    final jobId = _emergencyJobIdController.text.trim();
    if (jobId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Aday listesi için iş kimliği girin.')),
      );
      return;
    }
    if (_testRunId == null || _testRunId!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Sandbox acil sevk için izole test oturumu gerekli. Personel testRun bağlamı bulunamadı.',
          ),
        ),
      );
      return;
    }
    setState(() {
      _emergencyCandidatesResult = _service.emergencyCandidates(
        jobId: jobId,
        testRunId: _testRunId!,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _filters(),
        if (_environment == 'sandbox' &&
            (_testRunId == null || _testRunId!.isEmpty))
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 12),
            child: CrmEmptyState(
              message:
                  'Sandbox ortamında izole testRun oturumu seçilmedi. Sonuçlar yüklenemez.',
              icon: Icons.science_outlined,
            ),
          ),
        if (_isEmergency && _emergencyCandidatesResult != null)
          Expanded(
            flex: 2,
            child: FutureBuilder<Map<String, dynamic>>(
              future: _emergencyCandidatesResult,
              builder: (context, snapshot) {
                if (snapshot.connectionState != ConnectionState.done) {
                  return Center(
                    child: CircularProgressIndicator(
                      color: AppTheme.accentMustard,
                    ),
                  );
                }
                if (snapshot.hasError || !snapshot.hasData) {
                  return Center(
                    child: CrmQueryErrorCard(
                      queryName: 'Sıralı Acil Adaylar',
                      error: snapshot.error ?? 'Veri alınamadı',
                      onRetry: _loadEmergencyCandidatesForJob,
                    ),
                  );
                }
                return _emergencyCandidatesPanel(snapshot.data!);
              },
            ),
          ),
        Expanded(
          child: _result == null
              ? CrmEmptyState(
                  message: _isEmergency
                      ? 'Filtreleri seçip acil sevk adaylarını yükleyin.'
                      : 'Filtreleri seçip usta haritasını yükleyin.',
                  icon: _isEmergency
                      ? Icons.emergency_outlined
                      : Icons.map_outlined,
                )
              : FutureBuilder<AdminProviderMapResult>(
                  future: _result,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return Center(
                        child: CircularProgressIndicator(
                          color: AppTheme.accentMustard,
                        ),
                      );
                    }
                    if (snapshot.hasError || !snapshot.hasData) {
                      return Center(
                        child: CrmQueryErrorCard(
                          queryName: _isEmergency
                              ? 'Acil Sevk'
                              : 'Usta Haritası',
                          error: snapshot.error ?? 'Veri alınamadı',
                          onRetry: _load,
                        ),
                      );
                    }
                    return _isEmergency
                        ? _emergencyList(snapshot.data!)
                        : _mapAndList(snapshot.data!);
                  },
                ),
        ),
      ],
    );
  }

  Widget _filters() {
    InputDecoration decoration(String label) => InputDecoration(
      labelText: label,
      isDense: true,
      border: const OutlineInputBorder(),
    );
    return Material(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                SizedBox(
                  width: 120,
                  child: DropdownButtonFormField<String>(
                    value: _environment,
                    decoration: decoration('Ortam'),
                    items: const [
                      DropdownMenuItem(value: 'live', child: Text('Canlı')),
                      DropdownMenuItem(value: 'sandbox', child: Text('Test')),
                    ],
                    onChanged: (value) {
                      if (value == null) return;
                      setState(() => _environment = value);
                    },
                  ),
                ),
                SizedBox(
                  width: 130,
                  child: TextField(
                    controller: _cityController,
                    decoration: decoration('İl'),
                  ),
                ),
                SizedBox(
                  width: 130,
                  child: TextField(
                    controller: _districtController,
                    decoration: decoration('İlçe'),
                  ),
                ),
                SizedBox(
                  width: 140,
                  child: TextField(
                    controller: _neighborhoodController,
                    decoration: decoration('Mahalle'),
                  ),
                ),
                SizedBox(
                  width: 140,
                  child: TextField(
                    controller: _categoryController,
                    decoration: decoration('Kategori'),
                  ),
                ),
                FilterChip(
                  label: const Text('Müsaitlik'),
                  selected: _availableOnly,
                  onSelected: (v) => setState(() => _availableOnly = v),
                ),
                FilterChip(
                  label: const Text('Acil yetki'),
                  selected: _emergencyOnly,
                  onSelected: (v) => setState(() => _emergencyOnly = v),
                ),
                FilledButton.icon(
                  onPressed: _load,
                  icon: const Icon(Icons.search),
                  label: const Text('Uygula'),
                ),
                if (_isEmergency)
                  OutlinedButton.icon(
                    onPressed: _openOperationalLocation,
                    icon: const Icon(Icons.location_searching),
                    label: const Text('Operasyon konumu'),
                  ),
              ],
            ),
            if (_isEmergency) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  SizedBox(
                    width: 200,
                    child: TextField(
                      controller: _emergencyJobIdController,
                      decoration: decoration('İş kimliği ile sıralı adaylar'),
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: _loadEmergencyCandidatesForJob,
                    icon: const Icon(Icons.priority_high),
                    label: const Text('Adayları Getir'),
                  ),
                ],
              ),
            ],
            TextButton.icon(
              onPressed: () => setState(() => _showTechnical = !_showTechnical),
              icon: Icon(
                _showTechnical ? Icons.expand_less : Icons.expand_more,
              ),
              label: const Text('Gelişmiş / Teknik bilgiler'),
            ),
            if (_showTechnical)
              Text(
                'Ortam: $_environment'
                '${_testRunId != null && _testRunId!.isNotEmpty ? ' • testRun bağlamı aktif' : ' • testRun bağlamı yok'}',
                style: TextStyle(
                  color: AppTheme.secondaryGrey,
                  fontSize: 11,
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _emergencyList(AdminProviderMapResult result) {
    if (result.providers.isEmpty) {
      return const CrmEmptyState(
        message: 'Seçilen filtrelere uygun acil sevk adayı bulunamadı.',
        icon: Icons.person_off_outlined,
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(12),
      itemCount: result.providers.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (context, index) => _emergencyCard(result.providers[index]),
    );
  }

  Widget _emergencyCard(AdminProviderMapItem provider) {
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              provider.displayName.isEmpty
                  ? 'İsimsiz usta'
                  : provider.displayName,
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '${provider.primaryCategory} • ${provider.serviceCity} • ${provider.serviceDistricts.join(', ')}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Müsaitlik: ${provider.availableNow ? 'Müsait' : 'Meşgul'} • '
              'Acil yetki: ${provider.emergencyCapable ? 'Var' : 'Yok'} • '
              'Aktif iş: ${provider.activeJobCount}',
              style: TextStyle(
                color: AppTheme.secondaryGrey,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () => _openEmergencyDispatchForProvider(provider),
                  child: const Text('Sevk et'),
                ),
                OutlinedButton(
                  onPressed: () => setState(() => _selected = provider),
                  child: const Text('Profil'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _emergencyCandidatesPanel(Map<String, dynamic> data) {
    final candidates = (data['candidates'] as List? ?? const [])
        .cast<Map<String, dynamic>>();
    final exclusions = (data['exclusions'] as List? ?? const [])
        .cast<Map<String, dynamic>>();
    return ListView(
      padding: const EdgeInsets.all(12),
      children: [
        Text(
          'Sıralı Adaylar',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        if (candidates.isEmpty)
          const CrmEmptyState(
            message: 'Bu iş için uygun aday bulunamadı.',
            icon: Icons.person_off_outlined,
          ),
        for (final candidate in candidates) _candidateCard(candidate),
        const SizedBox(height: 16),
        Text(
          'Hariç Tutulan Ustalar (${exclusions.length})',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        for (final exclusion in exclusions) _exclusionCard(exclusion),
      ],
    );
  }

  Widget _candidateCard(Map<String, dynamic> candidate) {
    final eligibilityReasons = (candidate['eligibilityReasons'] as List? ?? const [])
        .map((e) => e.toString())
        .toList();
    return Card(
      color: AppTheme.surfaceOlive,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(
                  '#${candidate['rank']} ${candidate['rankLabel'] ?? ''}',
                  style: TextStyle(
                    color: AppTheme.accentMustard,
                    fontWeight: FontWeight.w700,
                    fontSize: 12,
                  ),
                ),
                const Spacer(),
                Text(
                  '${candidate['estimatedArrivalMinutes'] ?? '—'} dk tahmini varış',
                  style: TextStyle(
                    color: AppTheme.secondaryGrey,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              (candidate['displayName'] as String?)?.isNotEmpty == true
                  ? candidate['displayName'] as String
                  : 'İsimsiz usta',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: eligibilityReasons
                  .map(
                    (reason) => Chip(
                      label: Text(reason, style: const TextStyle(fontSize: 11)),
                      visualDensity: VisualDensity.compact,
                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: () => _dispatchCandidate(candidate),
              child: const Text('Davet et'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _exclusionCard(Map<String, dynamic> exclusion) {
    return Card(
      color: AppTheme.surfaceOlive,
      child: ListTile(
        dense: true,
        title: Text(
          (exclusion['displayName'] as String?)?.isNotEmpty == true
              ? exclusion['displayName'] as String
              : 'İsimsiz usta',
          style: TextStyle(color: AppTheme.textCream),
        ),
        subtitle: Text(
          'Hariç tutulma nedeni: ${exclusion['exclusionReason'] ?? 'belirtilmedi'} • '
          'Aktif iş: ${exclusion['activeJobCount'] ?? '—'}',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
        ),
      ),
    );
  }

  Future<void> _dispatchCandidate(Map<String, dynamic> candidate) async {
    final jobId = _emergencyJobIdController.text.trim();
    final providerId = candidate['id']?.toString();
    if (jobId.isEmpty || providerId == null || providerId.isEmpty) return;
    if (_testRunId == null || _testRunId!.isEmpty) return;
    try {
      await _service.sendEmergencyInvitation(
        jobId: jobId,
        providerId: providerId,
        testRunId: _testRunId!,
        approximateDistanceKm:
            (candidate['approximateDistanceKm'] as num?)?.toDouble() ?? 0,
      );
      _showEmergencyInvitationSnack(success: true);
    } on FirebaseFunctionsException catch (e) {
      _showEmergencyInvitationSnack(
        success: false,
        duplicateOrIneligible:
            e.code == 'already-exists' || e.code == 'failed-precondition',
      );
    } catch (_) {
      _showEmergencyInvitationSnack(success: false);
    }
  }

  /// Single feedback point for both the legacy provider-card dialog and the
  /// ranked-candidate panel — announced via [Semantics.liveRegion] so screen
  /// readers pick up the outcome of a time-sensitive emergency dispatch.
  void _showEmergencyInvitationSnack({
    required bool success,
    bool duplicateOrIneligible = false,
  }) {
    if (!mounted) return;
    final message = success
        ? 'Acil davet gönderildi.'
        : duplicateOrIneligible
        ? 'Davet yinelenemedi veya usta artık uygun değil.'
        : 'Acil davet gönderilemedi.';
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Semantics(liveRegion: true, child: Text(message))),
    );
  }

  Future<void> _openEmergencyDispatchForProvider(
    AdminProviderMapItem provider,
  ) async {
    final jobController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Acil sevk'),
        content: TextField(
          controller: jobController,
          decoration: const InputDecoration(labelText: 'Acil iş kimliği'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Davet gönder'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) {
      jobController.dispose();
      return;
    }
    final jobId = jobController.text.trim();
    jobController.dispose();
    if (jobId.isEmpty || _testRunId == null) return;
    try {
      await _service.sendEmergencyInvitation(
        jobId: jobId,
        providerId: provider.id,
        testRunId: _testRunId!,
        approximateDistanceKm: 0,
      );
      _showEmergencyInvitationSnack(success: true);
    } on FirebaseFunctionsException catch (e) {
      _showEmergencyInvitationSnack(
        success: false,
        duplicateOrIneligible:
            e.code == 'already-exists' || e.code == 'failed-precondition',
      );
    } catch (_) {
      _showEmergencyInvitationSnack(success: false);
    }
  }

  Future<void> _openOperationalLocation() async {
    if (_testRunId == null || _testRunId!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Operasyon konumu için sandbox test bağlamı gerekli.'),
        ),
      );
      return;
    }
    final jobController = TextEditingController();
    final jobId = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Yetkili operasyon konumu'),
        content: TextField(
          controller: jobController,
          decoration: const InputDecoration(labelText: 'İş kimliği'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () =>
                Navigator.pop(dialogContext, jobController.text.trim()),
            child: const Text('Yetkili erişim'),
          ),
        ],
      ),
    );
    jobController.dispose();
    if (!mounted || jobId == null || jobId.isEmpty) return;
    try {
      final result = await _service.operationalLocation(
        jobId: jobId,
        testRunId: _testRunId!,
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Denetimli iş konumu'),
          content: Text(
            'Operasyon konumu: ${result['operationalLocation'] ?? '—'}\n'
            'Erişim denetim kaydı oluşturuldu.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Kapat'),
            ),
          ],
        ),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Operasyon konumu alınamadı: $e')),
        );
      }
    }
  }

  /// Kaç usta hangi kategoriyi kapsıyor — her zaman 15 kanonik kategoriye
  /// göre (JobIntakeConfig.mainCategoryLabels), 0 ustalı kategoriler de
  /// dahil, en zayıftan en güçlüye sıralı. Reklam planlaması için "hangi
  /// kategoride usta yok" sorusuna doğrudan cevap (2026-10-28).
  Widget _categoryCoverageStrip(AdminProviderMapResult result) {
    // Category strings aren't always written in the exact canonical
    // spelling ("Kapı / Pencere" vs. JobIntakeConfig's "Kapı/Pencere") —
    // compare with whitespace stripped so a usta with the data-entry
    // variant still counts toward their real category (2026-10-28).
    String normalize(String s) => s.replaceAll(' ', '');
    final counts = <String, int>{
      for (final label in JobIntakeConfig.mainCategoryLabels) label: 0,
    };
    final normalizedToLabel = {
      for (final label in JobIntakeConfig.mainCategoryLabels)
        normalize(label): label,
    };
    for (final provider in result.providers) {
      final covered = <String>{
        provider.primaryCategory,
        ...provider.serviceCategories,
      };
      for (final category in covered) {
        final label = normalizedToLabel[normalize(category)];
        if (label != null) counts[label] = counts[label]! + 1;
      }
    }
    final sorted = counts.entries.toList()
      ..sort((a, b) => a.value.compareTo(b.value));

    Color colorFor(int count) {
      if (count == 0) return Colors.redAccent;
      if (count <= 2) return Colors.orangeAccent;
      return Colors.greenAccent;
    }

    return Container(
      width: double.infinity,
      color: AppTheme.surfaceOlive,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final entry in sorted)
            Chip(
              backgroundColor: colorFor(entry.value).withValues(alpha: 0.18),
              side: BorderSide(color: colorFor(entry.value)),
              label: Text(
                '${entry.key}: ${entry.value}',
                style: TextStyle(
                  color: colorFor(entry.value),
                  fontWeight: FontWeight.w700,
                  fontSize: 12,
                ),
              ),
              visualDensity: VisualDensity.compact,
              materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
        ],
      ),
    );
  }

  Widget _mapAndList(AdminProviderMapResult result) {
    final markers = result.providers
        .where((p) => p.hasSafeCentroid)
        .map(
          (provider) => Marker(
            markerId: MarkerId(provider.id),
            position: LatLng(provider.centroidLat!, provider.centroidLng!),
            onTap: () => setState(() => _selected = provider),
          ),
        )
        .toSet();
    return Column(
      children: [
        _categoryCoverageStrip(result),
        Expanded(child: _mapAndListBody(result, markers)),
      ],
    );
  }

  Widget _mapAndListBody(AdminProviderMapResult result, Set<Marker> markers) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final horizontal = constraints.maxWidth >= 900;
        final map = Stack(
          children: [
            // Positioned.fill + a stable key: without them the map's
            // platform view can mount before this Stack/LayoutBuilder has
            // settled a non-zero size (common right after the FutureBuilder
            // flips to "done"), which crashes the Maps JS SDK's own
            // IntersectionObserver setup on web ("parameter 1 is not of
            // type 'Element'") and leaves the whole map+list area blank —
            // not an empty-data state, a silent render failure (2026-10-28).
            Positioned.fill(
              child: GoogleMap(
                key: const ValueKey('crm-provider-map'),
                initialCameraPosition: const CameraPosition(
                  target: LatLng(38.4237, 27.1428),
                  zoom: 10,
                ),
                markers: markers,
                myLocationEnabled: false,
                myLocationButtonEnabled: false,
                mapToolbarEnabled: false,
              ),
            ),
            if (_selected != null)
              Positioned(
                left: 12,
                right: 12,
                bottom: 12,
                child: _providerCard(_selected!),
              ),
          ],
        );
        final list = ListView.builder(
          itemCount: result.providers.length,
          itemBuilder: (context, index) {
            final provider = result.providers[index];
            return ListTile(
              selected: _selected?.id == provider.id,
              title: Text(
                provider.displayName.isEmpty
                    ? 'İsimsiz usta'
                    : provider.displayName,
              ),
              subtitle: Text(
                '${provider.primaryCategory} • ${provider.serviceNeighborhoods.join(', ')}',
              ),
              trailing: Text(provider.availableNow ? 'Müsait' : 'Meşgul'),
              onTap: () => setState(() => _selected = provider),
            );
          },
        );
        if (horizontal) {
          return Row(
            children: [
              Expanded(flex: 3, child: map),
              Expanded(flex: 2, child: list),
            ],
          );
        }
        return Column(
          children: [
            Expanded(flex: 3, child: map),
            Expanded(flex: 2, child: list),
          ],
        );
      },
    );
  }

  Widget _providerCard(AdminProviderMapItem provider) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              provider.displayName,
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
            Text('${provider.maskedPhone} • ${provider.maskedEmail}'),
            Text(
              '${provider.primaryCategory} • ${provider.providerTier} • ${provider.rating.toStringAsFixed(1)} ★',
            ),
            Text(
              'Aktif iş: ${provider.activeJobCount} • Kapasite: ${provider.capacityRemaining}',
            ),
          ],
        ),
      ),
    );
  }
}
