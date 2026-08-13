import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/super_test/super_test_gate.dart';
import '../../core/super_test/super_test_persona.dart';
import '../../core/super_test/super_test_persona_registry.dart';
import '../../core/super_test/super_test_persona_service.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../screens/project_architecture_test_center_screen.dart';
import '../../screens/provider_auth_test_center_screen.dart';
import '../../screens/contract_engine_test_center_screen.dart';
import '../../screens/super_test_flow_screen.dart';
import '../../screens/teams/team_system_test_center_screen.dart';

/// Profil > Test Rolü — Auth oturumu değişmeden persona geçişi.
class SuperTestPersonaSection extends ConsumerWidget {
  const SuperTestPersonaSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    if (!SuperTestGate.isEligibleUser(user)) {
      return const SizedBox.shrink();
    }

    final persona =
        ref.watch(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user?.activeTestPersona) ??
        SuperTestPersona.customer;
    final workspace = user?.activeWorkspace?.trim().isNotEmpty == true
        ? user!.activeWorkspace!
        : SuperTestPersonaRegistry.workspaceFor(persona);
    final service = ref.read(superTestPersonaServiceProvider);
    final categories = ref.watch(categoriesProvider).valueOrNull ?? const [];
    final categoryFilter = ref.watch(superTestCategoryFilterProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Süper Test Modu',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.7),
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFF3D4F3C),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: AppTheme.accentMustard.withValues(alpha: 0.4),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Aktif Rol: ${persona.labelTr}',
                      style: const TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Çalışma Alanı: ${SuperTestPersonaRegistry.workspaceLabelTr(workspace)}',
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.85),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                'Test Rolü',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Firebase oturumu değişmez. Yalnızca görünüm / iş kuralı kişiliği değişir.',
                style: TextStyle(
                  color: AppTheme.textCream.withValues(alpha: 0.7),
                  fontSize: 12,
                ),
              ),
              if (SuperTestSession.activeSuperTestRunId != null) ...[
                const SizedBox(height: 6),
                Text(
                  'testRunId: ${SuperTestSession.activeSuperTestRunId}',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.65),
                    fontSize: 11,
                    fontFamily: 'monospace',
                  ),
                ),
                if (SuperTestSession.expectedAction != null)
                  Text(
                    'Beklenen: ${SuperTestSession.expectedAction}',
                    style: TextStyle(
                      color: AppTheme.accentMustard.withValues(alpha: 0.9),
                      fontSize: 12,
                    ),
                  ),
              ],
              const SizedBox(height: 10),
              for (final p in SuperTestPersonaRegistry.profileSwitchOrder) ...[
                _btn(
                  label: SuperTestPersonaRegistry.switchButtonLabel(p),
                  selected: persona == p,
                  onPressed: () async {
                    await service.routeToPersonaHome(context, ref, persona: p);
                  },
                ),
                const SizedBox(height: 8),
              ],
              OutlinedButton(
                onPressed: () async {
                  try {
                    final res = await service.repairRolesAndRoutes(ref);
                    if (!context.mounted) return;
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text(
                          'Onarıldı: ${res['repairedPersona']} → ${res['expectedRoute']}',
                        ),
                      ),
                    );
                  } catch (e) {
                    if (!context.mounted) return;
                    ScaffoldMessenger.of(
                      context,
                    ).showSnackBar(SnackBar(content: Text('$e')));
                  }
                },
                child: const Text('Süper Test Rollerini ve Rotaları Onar'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const TeamSystemTestCenterScreen(),
                    ),
                  );
                },
                child: const Text('Ekip Akışını Test Et'),
              ),
              if (persona == SuperTestPersona.providerNormal ||
                  persona == SuperTestPersona.providerBadged ||
                  persona == SuperTestPersona.providerEmergency) ...[
                const SizedBox(height: 16),
                const Text(
                  'Test Edilecek Usta Kategorisi',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String?>(
                  value: categoryFilter,
                  dropdownColor: AppTheme.surfaceOlive,
                  style: const TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 13,
                  ),
                  decoration: InputDecoration(
                    filled: true,
                    fillColor: AppTheme.backgroundOlive,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('Tüm kategoriler'),
                    ),
                    ...categories.map(
                      (c) => DropdownMenuItem<String?>(
                        value: c['id']?.toString(),
                        child: Text(
                          c['name']?.toString() ?? c['id']?.toString() ?? '',
                        ),
                      ),
                    ),
                  ],
                  onChanged: (v) {
                    ref.read(superTestCategoryFilterProvider.notifier).state =
                        v;
                    SuperTestSession.providerCategoryFilter = v;
                  },
                ),
              ],
              const SizedBox(height: 12),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const SuperTestFlowScreen(),
                    ),
                  );
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                ),
                child: const Text('Basit Akış Testi'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          const ProjectArchitectureTestCenterScreen(),
                    ),
                  );
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                ),
                child: const Text('Proje Akışını Test Et'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const TeamSystemTestCenterScreen(),
                    ),
                  );
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                ),
                child: const Text('Proje ve Ekip Akışını Test Et'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const ProviderAuthTestCenterScreen(),
                    ),
                  );
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                ),
                child: const Text('Yetki ve Ekip Üyeliklerini Test Et'),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const ContractEngineTestCenterScreen(),
                    ),
                  );
                },
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                ),
                child: const Text('Sözleşme Akışını Test Et'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _btn({
    required String label,
    required bool selected,
    required VoidCallback onPressed,
  }) {
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: selected
            ? AppTheme.accentMustard
            : const Color(0xFF25332A),
        foregroundColor: selected ? Colors.black : AppTheme.textCream,
        padding: const EdgeInsets.symmetric(vertical: 12),
      ),
      child: Text(label),
    );
  }
}
