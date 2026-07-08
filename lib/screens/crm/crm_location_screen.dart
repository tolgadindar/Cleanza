import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/crm/crm_permission_guard.dart';
import '../../core/locality/locality_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../../services/crm_admin_service.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmLocationScreen extends ConsumerStatefulWidget {
  const CrmLocationScreen({super.key, required this.staff});

  final StaffModel staff;

  @override
  ConsumerState<CrmLocationScreen> createState() => _CrmLocationScreenState();
}

class _CrmLocationScreenState extends ConsumerState<CrmLocationScreen> {
  String _search = '';
  String? _city;
  String? _district;
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    await LocalityService.ensureLoaded();
    await ref.read(crmAdminServiceProvider).seedDefaultLocationsIfEmpty();
    if (mounted) setState(() => _loaded = true);
  }

  @override
  Widget build(BuildContext context) {
    if (!CrmPermissionGuard.canManageLocations(widget.staff)) {
      return const Center(
        child: CrmEmptyState(
          message: 'Bu işlem için yetkiniz yok.',
          icon: Icons.lock_outline,
        ),
      );
    }

    if (!_loaded) {
      return const Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      );
    }

    final locationsAsync = ref.watch(crmServiceLocationsProvider);
    final providersAsync = ref.watch(adminLiveProvidersProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const CrmStatusChip(
                label: 'Tam Türkiye mahalle verisi import bekliyor.',
                color: Colors.orange,
              ),
              const SizedBox(height: 8),
              TextField(
                onChanged: (v) => setState(() => _search = v.trim().toLowerCase()),
                style: const TextStyle(color: AppTheme.textCream),
                decoration: InputDecoration(
                  hintText: 'İl, ilçe veya mahalle ara…',
                  hintStyle: const TextStyle(color: AppTheme.secondaryGrey),
                  filled: true,
                  fillColor: AppTheme.surfaceOlive,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                  prefixIcon: const Icon(Icons.search, color: AppTheme.secondaryGrey),
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: locationsAsync.when(
            loading: () => const Center(
              child: CircularProgressIndicator(color: AppTheme.accentMustard),
            ),
            error: (e, _) => Center(
              child: CrmQueryErrorCard(
                queryName: 'Konumlar',
                error: e,
                onRetry: () => ref.invalidate(crmServiceLocationsProvider),
              ),
            ),
            data: (locations) {
              final providers = providersAsync.valueOrNull ?? const <UserModel>[];
              var list = locations;
              if (_search.isNotEmpty) {
                list = list
                    .where(
                      (l) =>
                          l.city.toLowerCase().contains(_search) ||
                          l.district.toLowerCase().contains(_search) ||
                          l.neighborhood.toLowerCase().contains(_search),
                    )
                    .toList();
              }
              if (_city != null) {
                list = list.where((l) => l.city == _city).toList();
              }
              if (_district != null) {
                list = list.where((l) => l.district == _district).toList();
              }
              if (list.isEmpty) {
                return const CrmEmptyState(message: 'Kayıt bulunamadı.');
              }
              return ListView.separated(
                padding: const EdgeInsets.all(12),
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (context, i) {
                  final loc = list[i];
                  final count = _providerCountFor(loc, providers);
                  return Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: loc.isActive
                            ? Colors.green.withValues(alpha: 0.35)
                            : AppTheme.secondaryGrey.withValues(alpha: 0.25),
                      ),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${loc.city} / ${loc.district} / ${loc.neighborhood}',
                                style: const TextStyle(
                                  color: AppTheme.textCream,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 13,
                                ),
                              ),
                              Text(
                                'Aktif usta: $count',
                                style: const TextStyle(
                                  color: AppTheme.secondaryGrey,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Switch(
                          value: loc.isActive,
                          activeThumbColor: AppTheme.accentMustard,
                          onChanged: (v) => _toggleLocation(loc, v),
                        ),
                      ],
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }

  int _providerCountFor(ServiceLocationEntry loc, List<UserModel> providers) {
    return providers.where((p) {
      final city = p.serviceCity ?? '';
      final districts = p.serviceDistricts ?? const <String>[];
      final neighborhoods = p.serviceNeighborhoods ?? const <String>[];
      if (city != loc.city) return false;
      if (districts.isNotEmpty && !districts.contains(loc.district)) return false;
      if (neighborhoods.isNotEmpty && !neighborhoods.contains(loc.neighborhood)) {
        return false;
      }
      return true;
    }).length;
  }

  Future<void> _toggleLocation(ServiceLocationEntry loc, bool active) async {
    final reason = await _promptReason(
      active ? 'Bölge aktifleştirme' : 'Bölge devre dışı',
    );
    if (reason == null) return;
    await ref.read(crmAdminServiceProvider).setLocationActive(
          actor: widget.staff,
          location: loc,
          isActive: active,
          reason: reason,
        );
  }

  Future<String?> _promptReason(String title) async {
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: Text(title, style: const TextStyle(color: AppTheme.textCream)),
        content: TextField(
          controller: ctrl,
          maxLines: 2,
          style: const TextStyle(color: AppTheme.textCream),
          decoration: const InputDecoration(labelText: 'Gerekçe / not'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Vazgeç')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Onayla')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return null;
    return ctrl.text.trim();
  }
}
