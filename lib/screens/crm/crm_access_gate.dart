import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/app_mode.dart';
import '../../core/firebase/firestore_bootstrap.dart';
import '../../core/routing/post_login_route_resolver.dart';
import '../../core/routing/staff_routing.dart';
import '../../core/test_accounts/test_account_routing.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../models/staff_model.dart';
import '../../models/user_model.dart';
import '../../services/auth_service.dart';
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
  }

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
        _syncStaffWatch(authUser);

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

            if (resolution.staffDocExists && !resolution.canAccessCrm) {
              return CrmAccessDeniedPanel(
                resolution: resolution,
                showDiagnostics: kDebugMode,
                title:
                    'Personel hesabınız aktif değil veya CRM erişiminiz yok.',
              );
            }

            return _CrmNonStaffRedirect(
              email: authUser.email,
              resolution: resolution,
            );
          },
        );
      },
    );
  }
}

class _CrmNonStaffRedirect extends StatefulWidget {
  const _CrmNonStaffRedirect({required this.email, required this.resolution});

  final String? email;
  final StaffRouteResolution resolution;

  @override
  State<_CrmNonStaffRedirect> createState() => _CrmNonStaffRedirectState();
}

class _CrmNonStaffRedirectState extends State<_CrmNonStaffRedirect> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _redirect());
  }

  Future<void> _redirect() async {
    final authUser = FirebaseAuth.instance.currentUser;
    if (authUser == null || !mounted) return;

    try {
      UserModel? userModel = await AuthService().getUserById(authUser.uid);
      if (!mounted) return;
      final testMode = TestAccountRouting.preferredModeForEmail(authUser.email);
      if (testMode != null) {
        await TestAccountRouting.navigateAfterSignIn(
          context,
          authUser: authUser,
          selectedMode: testMode,
        );
        return;
      }

      AppUserMode? selectedMode;
      if (userModel != null) {
        final modes = AppModeResolver.availableModes(userModel);
        if (modes.length == 1) {
          selectedMode = modes.first;
        } else if (userModel.userType == 'customer') {
          selectedMode = AppUserMode.customer;
        } else if (userModel.userType == 'provider' ||
            userModel.isProvider == true) {
          selectedMode = AppUserMode.provider;
        }
      }

      final decision = PostLoginRouteResolver.resolveNonStaffRoute(
        userModel,
        staffResolution: widget.resolution,
        selectedMode: selectedMode,
      );
      if (!mounted) return;
      await PostLoginRouteResolver.navigateToDecision(context, decision);
    } catch (e) {
      debugPrint('[CrmNonStaffRedirect] redirect failed: $e');
      if (!mounted) return;
      Navigator.of(
        context,
        rootNavigator: true,
      ).pushNamedAndRemoveUntil(PostLoginRoutes.customerHome, (_) => false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return const CrmAuthLoadingScaffold(
      message: 'Uygulama alanına yönlendiriliyor...',
    );
  }
}
