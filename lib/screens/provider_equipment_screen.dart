import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/services/service_catalog.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../utils/feedback_utils.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

/// Ustanın kendi hizmet kategorilerine göre filtrelenmiş, sahip olduğu
/// ekipmanı işaretleyebileceği form. Ekipman bilgisi yumuşak bir
/// eşleştirme sinyalidir (bkz. ServiceTypeConfig.requiredEquipment) —
/// katı bir filtre değildir, müşteri tarafında sıralama artışı ve
/// "Ekipmanlı" rozeti için kullanılır.
class ProviderEquipmentScreen extends ConsumerStatefulWidget {
  const ProviderEquipmentScreen({super.key});

  @override
  ConsumerState<ProviderEquipmentScreen> createState() =>
      _ProviderEquipmentScreenState();
}

class _ProviderEquipmentScreenState
    extends ConsumerState<ProviderEquipmentScreen> {
  final Set<String> _selected = {};
  bool _initialized = false;
  bool _saving = false;

  void _initSelectionOnce(List<String>? owned) {
    if (_initialized) return;
    _initialized = true;
    _selected.addAll(owned ?? const []);
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final user = await ref.read(currentUserModelProvider.future);
      if (user == null) {
        if (mounted) {
          showThemedSnackBar(
            context,
            'Profil bilgileri yüklenemedi.',
            type: FeedbackType.error,
          );
        }
        return;
      }
      final updated = user.copyWith(
        equipmentCapabilities: _selected.toList(),
      );
      await ref.read(firestoreServiceProvider).updateUser(updated);
      if (mounted) {
        showThemedSnackBar(
          context,
          'Ekipman bilgileriniz kaydedildi.',
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          'Kaydedilemedi: $e',
          type: FeedbackType.error,
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final userAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Ekipmanlarım'),
      body: userAsync.when(
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (e, _) => Center(
          child: Text(
            'Profil yüklenemedi: $e',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
        data: (user) {
          if (user == null) {
            return const Center(
              child: Text(
                'Giriş yapmalısınız',
                style: TextStyle(color: AppTheme.textCream),
              ),
            );
          }
          _initSelectionOnce(user.equipmentCapabilities);

          final categoryIds = (user.categoryIds?.isNotEmpty ?? false)
              ? user.categoryIds!
              : (user.serviceCategories ?? const <String>[]);

          final groups = <(ServiceTypeConfig, List<String>)>[];
          final seen = <String>{};
          for (final id in categoryIds) {
            final config = ServiceCatalog.byServiceId(id);
            if (config == null) continue;
            if (!seen.add(config.serviceId)) continue;
            if (config.requiredEquipment.isEmpty) continue;
            groups.add((config, config.requiredEquipment));
          }

          if (groups.isEmpty) {
            return Padding(
              padding: EdgeInsets.all(24.w),
              child: Text(
                'Hizmet kategorilerinizde ekipman farkı gözetilen bir '
                'kategori bulunmuyor.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.85),
                ),
              ),
            );
          }

          return SingleChildScrollView(
            padding: EdgeInsets.all(20.w),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Sahip olduğunuz ekipmanı işaretleyin. Ekipmanlı '
                  'ustaların teklifleri müşteri tarafında öne çıkar ve '
                  '"Ekipmanlı" rozeti gösterilir.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.8),
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
                SizedBox(height: 20.h),
                for (final (config, equipment) in groups) ...[
                  Text(
                    config.serviceName,
                    style: const TextStyle(
                      color: AppTheme.textCream,
                      fontWeight: FontWeight.w700,
                      fontSize: 15,
                    ),
                  ),
                  ...equipment.map(
                    (item) => CheckboxListTile(
                      value: _selected.contains(item),
                      onChanged: (checked) => setState(() {
                        if (checked == true) {
                          _selected.add(item);
                        } else {
                          _selected.remove(item);
                        }
                      }),
                      title: Text(
                        item,
                        style: const TextStyle(color: AppTheme.textCream),
                      ),
                      activeColor: AppTheme.accentMustard,
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                    ),
                  ),
                  SizedBox(height: 12.h),
                ],
                SizedBox(height: 12.h),
                ElevatedButton(
                  onPressed: _saving ? null : _save,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.accentMustard,
                    foregroundColor: AppTheme.backgroundOlive,
                    padding: EdgeInsets.symmetric(vertical: 14.h),
                  ),
                  child: _saving
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Kaydet'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
