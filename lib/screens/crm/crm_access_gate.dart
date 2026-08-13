import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/firebase/firestore_bootstrap.dart';
import '../../core/routing/staff_routing.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/staff_model.dart';
import 'crm_access_denied_panel.dart';

/// Waits for Firebase Auth + server-only staff/{uid} before CRM access.
class CrmAccessGate extends ConsumerStatefulWidget {
  const CrmAccessGate({super.key, required this.builder});

  final Widget Function(BuildContext context, StaffModel staff) builder;

  @override
  ConsumerState<CrmAccessGate> createState() => _CrmAccessGateState();
}

class _CrmAccessGateState extends ConsumerState<CrmAccessGate> {
  StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? _staffWatch;
  int? _sessionVersion;
  int? _permissionsVersion;
  String? _watchedUid;

  @override
  void dispose() {
    _staffWatch?.cancel();
    super.dispose();
  }

  void _syncStaffWatch(User authUser) {
    if (_watchedUid == authUser.uid) return;
    _staffWatch?.cancel();
    _watchedUid = authUser.uid;
    _sessionVersion = null;
    _permissionsVersion = null;
    try {
      _staffWatch = FirestoreBootstrap.productionFirestore
          .collection('staff')
          .doc(authUser.uid)
          .snapshots(includeMetadataChanges: false)
          .listen((snapshot) {
            if (!snapshot.exists) {
              ref.invalidate(staffRouteResolutionProvider);
              return;
            }
            final staff = StaffModel.fromMap(authUser.uid, snapshot.data()!);
            if (!staff.canAccessCrm) {
              ref.invalidate(staffRouteResolutionProvider);
              return;
            }
            final sessionVersion = staff.sessionVersion;
            final permissionsVersion = staff.permissionsVersion;
            if (_sessionVersion != null &&
                (sessionVersion > _sessionVersion! ||
                    permissionsVersion > _permissionsVersion!)) {
              ref.invalidate(staffRouteResolutionProvider);
            }
            _sessionVersion = sessionVersion;
            _permissionsVersion = permissionsVersion;
          });
    } catch (e) {
      debugPrint('[CrmAccessGate] staff watch skipped: ${e.runtimeType}');
    }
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
          return const CrmStaffLoginEntryScreen(
            requestedRoute: '/crm/dashboard',
          );
        }
        _syncStaffWatch(authUser);

        final accessAsync = ref.watch(staffRouteResolutionProvider);

        return accessAsync.when(
          loading: () => const CrmAuthLoadingScaffold(
            message: 'Personel kaydı sunucudan okunuyor...',
          ),
          error: (error, _) => CrmStaffResolutionErrorPanel(
            error: error,
            onRetry: () {
              ref.invalidate(crmStaffAccessProvider);
              ref.invalidate(staffRouteResolutionProvider);
            },
          ),
          data: (resolution) {
            resolution.logDebug(source: 'CrmAccessGate');

            if (resolution.canAccessCrm && resolution.staff != null) {
              return widget.builder(context, resolution.staff!);
            }

            if (resolution.staffDocExists && !resolution.canAccessCrm) {
              return CrmAccessDeniedPanel(
                resolution: resolution,
                showDiagnostics: kDebugMode,
                title:
                    'Personel hesabınız aktif değil veya CRM erişiminiz yok.',
              );
            }

            return CrmAccessDeniedPanel(
              resolution: resolution,
              title: 'Bu alan yalnızca aktif Cleanza personeli içindir.',
            );
          },
        );
      },
    );
  }
}
