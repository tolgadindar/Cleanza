import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../admin_provider_review_screen.dart';
import 'crm_provider_360_screen.dart';
import 'widgets/crm_dashboard_widgets.dart';

class CrmProvidersSection extends ConsumerWidget {
  const CrmProvidersSection({super.key, required this.staff});

  final StaffModel staff;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pendingAsync = ref.watch(pendingProviderApplicationsProvider);
    final activeAsync = ref.watch(adminLiveProvidersProvider);

    return RefreshIndicator(
      color: AppTheme.accentMustard,
      onRefresh: () async {
        ref.invalidate(pendingProviderApplicationsProvider);
        ref.invalidate(adminLiveProvidersProvider);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          CrmSectionCard(
            title: 'Bekleyen başvurular',
            subtitle: 'Onay / red işlemleri',
            trailing: TextButton(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const AdminProviderReviewScreen(),
                  ),
                );
              },
              child: const Text(
                'Tümünü gör',
                style: TextStyle(color: AppTheme.accentMustard),
              ),
            ),
            child: pendingAsync.when(
              loading: () => const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
              ),
              error: (error, _) => CrmQueryErrorCard(
                queryName: 'Başvurular',
                error: error,
                onRetry: () =>
                    ref.invalidate(pendingProviderApplicationsProvider),
              ),
              data: (pending) {
                if (pending.isEmpty) {
                  return const CrmEmptyState(message: 'Henüz kayıt yok.');
                }
                return Column(
                  children: pending
                      .take(8)
                      .map((p) => _providerTile(context, p))
                      .toList(),
                );
              },
            ),
          ),
          const SizedBox(height: 16),
          CrmSectionCard(
            title: 'Onaylı ustalar',
            child: activeAsync.when(
              loading: () => const Center(
                child: Padding(
                  padding: EdgeInsets.all(24),
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                ),
              ),
              error: (error, _) => CrmQueryErrorCard(
                queryName: 'Ustalar',
                error: error,
                onRetry: () => ref.invalidate(adminLiveProvidersProvider),
              ),
              data: (providers) {
                if (providers.isEmpty) {
                  return const CrmEmptyState(message: 'Henüz kayıt yok.');
                }
                return Column(
                  children: providers
                      .take(12)
                      .map((p) => _providerTile(context, p))
                      .toList(),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _providerTile(BuildContext context, UserModel provider) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      title: Text(
        provider.displayName ?? provider.email,
        style: const TextStyle(
          color: AppTheme.textCream,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: Text(
        '${provider.primaryCategory ?? "—"} • ${provider.serviceCity ?? "—"} • ${provider.providerStatus ?? "—"}',
        style: const TextStyle(color: AppTheme.secondaryGrey, fontSize: 11),
      ),
      trailing: provider.isLockedByActiveJob == true
          ? const CrmStatusChip(label: 'Kilitli', color: Colors.orange)
          : const Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
      onTap: () {
        Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) => CrmProvider360Screen(
              staff: staff,
              providerId: provider.uid,
              initialName: provider.displayName,
            ),
          ),
        );
      },
    );
  }
}
