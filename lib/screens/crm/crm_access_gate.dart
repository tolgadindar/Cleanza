import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../core/routing/staff_routing.dart';
import '../../models/staff_model.dart';
import 'crm_access_denied_panel.dart';

/// Waits for Firebase Auth + server-only staff/{uid} before CRM access.
class CrmAccessGate extends ConsumerStatefulWidget {
  const CrmAccessGate({
    super.key,
    required this.builder,
  });

  final Widget Function(BuildContext context, StaffModel staff) builder;

  @override
  ConsumerState<CrmAccessGate> createState() => _CrmAccessGateState();
}

class _CrmAccessGateState extends ConsumerState<CrmAccessGate> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.invalidate(crmStaffAccessProvider);
      ref.invalidate(staffRouteResolutionProvider);
    });
  }

  @override
  Widget build(BuildContext context) {
    final authAsync = ref.watch(currentUserProvider);

    return authAsync.when(
      loading: () => const CrmAuthLoadingScaffold(
        message: 'Oturum durumu kontrol ediliyor...',
      ),
      error: (error, _) => CrmAccessDeniedPanel(
        resolution: StaffRouteResolution(
          uid: '',
          staffDocPath: 'staff/<auth-error>',
          staffDocExists: false,
          isStaff: false,
          canAccessCrm: false,
          finalRoute: 'auth-error',
          readSource: 'none',
          firestoreErrorMessage: error.toString(),
        ),
        title: 'Oturum doğrulanamadı.',
      ),
      data: (authUser) {
        if (authUser == null) {
          return const CrmStaffLoginRequiredPanel();
        }

        final accessAsync = ref.watch(staffRouteResolutionProvider);

        return accessAsync.when(
          loading: () => const CrmAuthLoadingScaffold(
            message: 'Personel kaydı sunucudan okunuyor...',
          ),
          error: (error, _) => CrmAccessDeniedPanel(
            resolution: StaffRouteResolution(
              uid: authUser.uid,
              email: authUser.email,
              staffDocPath: 'staff/${authUser.uid}',
              staffDocExists: false,
              isStaff: false,
              canAccessCrm: false,
              finalRoute: 'staff-read-error',
              readSource: 'server',
              firestoreErrorMessage: error.toString(),
            ),
            title: 'Personel kaydı okunamadı.',
          ),
          data: (resolution) {
            resolution.logDebug(source: 'CrmAccessGate');

            if (resolution.canAccessCrm && resolution.staff != null) {
              return widget.builder(context, resolution.staff!);
            }

            return CrmAccessDeniedPanel(resolution: resolution);
          },
        );
      },
    );
  }
}
