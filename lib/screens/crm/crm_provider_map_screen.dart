import 'package:flutter/material.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

import '../../core/crm/provider_map_data.dart';
import '../../core/theme/app_theme.dart';
import '../../services/admin_operations_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmProviderMapScreen extends StatefulWidget {
  const CrmProviderMapScreen({super.key});

  @override
  State<CrmProviderMapScreen> createState() => _CrmProviderMapScreenState();
}

class _CrmProviderMapScreenState extends State<CrmProviderMapScreen> {
  final _service = AdminOperationsService();
  final _runController = TextEditingController();
  final _cityController = TextEditingController(text: 'İzmir');
  final _districtController = TextEditingController();
  final _neighborhoodController = TextEditingController();
  final _categoryController = TextEditingController();
  bool _availableOnly = false;
  bool _emergencyOnly = false;
  AdminProviderMapItem? _selected;
  Future<AdminProviderMapResult>? _result;

  @override
  void dispose() {
    _runController.dispose();
    _cityController.dispose();
    _districtController.dispose();
    _neighborhoodController.dispose();
    _categoryController.dispose();
    super.dispose();
  }

  void _load() {
    if (_runController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sandbox testRunId zorunludur.')),
      );
      return;
    }
    setState(() {
      _selected = null;
      _result = _service.providerMap(
        environment: 'sandbox',
        testRunId: _runController.text.trim(),
        city: _cityController.text.trim(),
        district: _districtController.text.trim(),
        neighborhood: _neighborhoodController.text.trim(),
        category: _categoryController.text.trim(),
        availableOnly: _availableOnly,
        emergencyOnly: _emergencyOnly,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        _filters(),
        Expanded(
          child: _result == null
              ? const CrmEmptyState(
                  message: 'İzole testRunId girip kapsamı yükleyin.',
                  icon: Icons.map_outlined,
                )
              : FutureBuilder<AdminProviderMapResult>(
                  future: _result,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    if (snapshot.hasError || !snapshot.hasData) {
                      return Center(
                        child: CrmQueryErrorCard(
                          queryName: 'Usta Haritası',
                          error: snapshot.error ?? 'Veri alınamadı',
                          onRetry: _load,
                        ),
                      );
                    }
                    return _mapAndList(snapshot.data!);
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
        child: Wrap(
          spacing: 8,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            SizedBox(
              width: 190,
              child: Semantics(
                label: 'Sandbox testRunId',
                textField: true,
                child: TextField(
                  controller: _runController,
                  decoration: decoration('Sandbox testRunId'),
                ),
              ),
            ),
            SizedBox(
              width: 130,
              child: TextField(
                controller: _cityController,
                decoration: decoration('Şehir'),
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
              label: const Text('Şimdi müsait'),
              selected: _availableOnly,
              onSelected: (v) => setState(() => _availableOnly = v),
            ),
            FilterChip(
              label: const Text('Acil yetkin'),
              selected: _emergencyOnly,
              onSelected: (v) => setState(() => _emergencyOnly = v),
            ),
            FilledButton.icon(
              onPressed: _load,
              icon: const Icon(Icons.search),
              label: const Text('Uygula'),
            ),
            OutlinedButton.icon(
              onPressed: _openEmergencyDispatch,
              icon: const Icon(Icons.emergency_outlined),
              label: const Text('Acil sevk'),
            ),
            OutlinedButton.icon(
              onPressed: _openOperationalLocation,
              icon: const Icon(Icons.location_searching),
              label: const Text('Operasyon konumu'),
            ),
          ],
        ),
      ),
    );
  }

  void _showEmergencyInvitationSnack(
    ScaffoldMessengerState messenger, {
    required bool success,
  }) {
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        content: Semantics(
          liveRegion: true,
          label: success
              ? 'Acil davet gönderildi.'
              : 'Davet yinelenemedi veya usta artık uygun değil.',
          child: Text(
            success
                ? 'Acil davet gönderildi.'
                : 'Davet yinelenemedi veya usta artık uygun değil.',
          ),
        ),
      ),
    );
  }

  Future<void> _openEmergencyDispatch() async {
    final messenger = ScaffoldMessenger.of(context);
    final jobController = TextEditingController();
    final dispatch = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Acil sevk adayları'),
        content: TextField(
          controller: jobController,
          decoration: const InputDecoration(labelText: 'Acil iş kimliği'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Vazgeç'),
          ),
          FilledButton(
            onPressed: () async {
              try {
                final result = await _service.emergencyCandidates(
                  jobId: jobController.text.trim(),
                  testRunId: _runController.text.trim(),
                );
                if (dialogContext.mounted) Navigator.pop(dialogContext, result);
              } catch (_) {
                if (dialogContext.mounted) {
                  ScaffoldMessenger.of(dialogContext).showSnackBar(
                    const SnackBar(
                      content: Text('Acil adaylar güvenli biçimde alınamadı.'),
                    ),
                  );
                }
              }
            },
            child: const Text('Sırala'),
          ),
        ],
      ),
    );
    final emergencyJobId = jobController.text.trim();
    jobController.dispose();
    if (!mounted || dispatch == null) return;
    final candidates = (dispatch['candidates'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    final exclusions = (dispatch['exclusions'] as List? ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    await showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            const ListTile(
              title: Text('Acil sevk sıralaması'),
              subtitle: Text(
                'Yaklaşık servis alanı konumu kullanılır; özel adres gösterilmez.',
              ),
            ),
            for (final row in exclusions)
              Semantics(
                label:
                    '${row['displayName'] ?? 'Usta'} exclusion ${row['exclusionReason'] ?? ''}',
                child: ListTile(
                  leading: const Icon(Icons.block, color: Colors.orange),
                  title: Text(row['displayName']?.toString() ?? 'Usta'),
                  subtitle: Text(
                    'Hariç tutuldu: ${row['exclusionReason'] ?? '—'}',
                  ),
                  isThreeLine: true,
                ),
              ),
            for (final row in candidates)
              Semantics(
                label:
                    '${row['displayName'] ?? 'Usta'} rank ${row['rank'] ?? '—'}',
                child: ListTile(
                  leading: CircleAvatar(child: Text('${row['rank'] ?? '—'}')),
                  title: Text(row['displayName']?.toString() ?? 'Usta'),
                  subtitle: Text(
                    '${row['approximateDistanceKm'] ?? '—'} km • ${row['estimatedArrivalMinutes'] ?? '—'} dk • kapasite ${row['capacityRemaining'] ?? 0}\n${(row['eligibilityReasons'] as List? ?? const []).join(', ')}',
                  ),
                  isThreeLine: true,
                  trailing: FilledButton(
                    onPressed: () async {
                      try {
                        await _service.sendEmergencyInvitation(
                          jobId: emergencyJobId,
                          providerId: row['id']?.toString() ?? '',
                          testRunId: _runController.text.trim(),
                          approximateDistanceKm:
                              (row['approximateDistanceKm'] as num?)
                                  ?.toDouble() ??
                              999,
                        );
                        if (sheetContext.mounted) {
                          Navigator.pop(sheetContext);
                        }
                        if (mounted) {
                          _showEmergencyInvitationSnack(
                            messenger,
                            success: true,
                          );
                        }
                      } catch (_) {
                        if (sheetContext.mounted) {
                          Navigator.pop(sheetContext);
                        }
                        if (mounted) {
                          _showEmergencyInvitationSnack(
                            messenger,
                            success: false,
                          );
                        }
                      }
                    },
                    child: const Text('Davet et'),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _openOperationalLocation() async {
    if (_runController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Sandbox testRunId zorunludur.')),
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
        testRunId: _runController.text.trim(),
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Denetimli iş konumu'),
          content: Text(
            'Operasyon konumu: ${result['operationalLocation'] ?? '—'}\n'
            'Kayıtlı iş adresi: ${result['exactAddress'] ?? '—'}\n'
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
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Operasyon konumu erişimi reddedildi.')),
        );
      }
    }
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
    return LayoutBuilder(
      builder: (context, constraints) {
        final horizontal = constraints.maxWidth >= 900;
        final map = Stack(
          children: [
            GoogleMap(
              initialCameraPosition: const CameraPosition(
                target: LatLng(38.4237, 27.1428),
                zoom: 10,
              ),
              markers: markers,
              myLocationEnabled: false,
              myLocationButtonEnabled: false,
              mapToolbarEnabled: false,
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
              'Aktif iş: ${provider.activeJobCount} • Kapasite: ${provider.capacityRemaining} • Tahmini yanıt: ${provider.avgResponseMinutes} dk',
            ),
            Text(
              'Belgeler: ${provider.documentsValid ? "geçerli" : "uygun değil"}',
            ),
          ],
        ),
      ),
    );
  }
}
