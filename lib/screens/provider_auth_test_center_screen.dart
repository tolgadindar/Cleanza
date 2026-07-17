import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/authorization/provider_auth_context_factory.dart';
import '../core/authorization/provider_auth_models.dart';
import '../core/authorization/provider_authorization_service.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import '../core/super_test/super_test_gate.dart';
import '../core/super_test/super_test_persona.dart';
import '../core/super_test/super_test_persona_service.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/auth_provider.dart';

/// Usta Yetki ve Çoklu Ekip Test Merkezi.
class ProviderAuthTestCenterScreen extends ConsumerStatefulWidget {
  const ProviderAuthTestCenterScreen({super.key});

  @override
  ConsumerState<ProviderAuthTestCenterScreen> createState() =>
      _ProviderAuthTestCenterScreenState();
}

class _ProviderAuthTestCenterScreenState
    extends ConsumerState<ProviderAuthTestCenterScreen> {
  String? _diagnosis;
  ProviderAuthorizationDecision? _lastDecision;

  Future<void> _switch(SuperTestPersona p) async {
    try {
      await ref
          .read(superTestPersonaServiceProvider)
          .routeToPersonaHome(context, ref, persona: p);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  void _diagnose() {
    final user = ref.read(currentUserModelProvider).valueOrNull;
    if (user == null) {
      setState(() => _diagnosis = 'Kullanıcı yok.');
      return;
    }
    final ctx = ProviderAuthContextFactory.fromUser(user);
    final cats = user.categoryIds ?? const <String>[];
    final svcs = user.serviceIds ?? const <String>[];
    final decision = ProviderAuthorizationService.evaluate(
      request: ProviderAuthorizationRequest(
        userId: user.uid,
        requestedRole: ProviderRoleType.approvedProvider,
        categoryId: cats.isNotEmpty ? cats.first : null,
        serviceId: svcs.isNotEmpty ? svcs.first : null,
        city: user.city,
      ),
      context: ctx,
    );
    setState(() {
      _lastDecision = decision;
      _diagnosis = decision.isAuthorized
          ? 'Yetkilendirme başarılı (v${decision.decisionVersion}).'
          : decision.primaryTurkishReason;
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    if (!SuperTestGate.isEligibleUser(user)) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: AppBar(title: const Text('Yetki Testi')),
        body: const Center(
          child: Text(
            'Yalnızca Süper Test hesabı.',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final persona =
        ref.watch(activeSuperTestPersonaProvider) ??
        SuperTestPersonaX.tryParse(user?.activeTestPersona) ??
        SuperTestPersona.customer;
    final runId = SuperTestSession.activeSuperTestRunId;

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: AppBar(
        title: const Text('Usta Yetki ve Çoklu Ekip Test Merkezi'),
        backgroundColor: AppTheme.backgroundOlive,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          _info('Aktif persona', persona.labelTr),
          _info('Actor key', persona.actorKey),
          if (runId != null) _info('testRunId', runId),
          _info(
            'Rozet',
            ProviderPermissionResolver.isBadged(user!) ? 'Var' : 'Yok',
          ),
          _info(
            'Acil yetki',
            ProviderPermissionResolver.canHandleEmergency(user) ? 'Var' : 'Yok',
          ),
          _info('Keşif', user.isDiscoveryOperatorRole ? 'Operatör' : 'Yok'),
          _info(
            'Hizmetler',
            (user.serviceIds ?? const <String>[]).isEmpty
                ? '—'
                : user.serviceIds!.join(', '),
          ),
          const SizedBox(height: 12),
          if (_diagnosis != null)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFF252B21),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                _diagnosis!,
                style: const TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          if (_lastDecision != null) ...[
            const SizedBox(height: 8),
            Text(
              'reasonCodes: ${_lastDecision!.reasonCodes.join(', ')}',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
              ),
            ),
          ],
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _btn(
                'Normal Usta',
                () => _switch(SuperTestPersona.providerNormal),
              ),
              _btn(
                'Rozetli Usta',
                () => _switch(SuperTestPersona.providerBadged),
              ),
              _btn(
                'Acil Usta',
                () => _switch(SuperTestPersona.providerEmergency),
              ),
              _btn(
                'Keşif Operatörü',
                () => _switch(SuperTestPersona.discoveryOperator),
              ),
              _btn('Ekip Lideri', () => _switch(SuperTestPersona.teamLeader)),
              _btn('Ekip Üyesi', () => _switch(SuperTestPersona.teamMember)),
              _btn('Yetkilendirme Neden Başarısız?', _diagnose),
            ],
          ),
          const SizedBox(height: 16),
          const Text(
            'Not: Üyelik kaynağı teams/{teamId}/members. '
            'Tek teamId alanı kullanılmaz. Rozet ve acil yetki hizmete özgüdür.',
            style: TextStyle(color: AppTheme.textCream, fontSize: 12),
          ),
        ],
      ),
    );
  }

  Widget _info(String k, String v) => Padding(
    padding: const EdgeInsets.only(bottom: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 110,
          child: Text(
            k,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.65),
              fontSize: 12,
            ),
          ),
        ),
        Expanded(
          child: Text(
            v,
            style: const TextStyle(
              color: AppTheme.textCream,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
  );

  Widget _btn(String label, VoidCallback onPressed) => OutlinedButton(
    onPressed: onPressed,
    style: OutlinedButton.styleFrom(
      foregroundColor: AppTheme.accentMustard,
      side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.5)),
    ),
    child: Text(label),
  );
}
