import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/auth/controller/auth_provider.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/user_model.dart';
import '../../screens/corporate/corporate_workspace_screen.dart';
import '../../screens/customer_active_flow_screen.dart';
import '../../screens/customer/customer_team_offers_screen.dart';
import '../../screens/home_screen.dart';
import '../../screens/provider_home_screen.dart';
import '../../screens/provider_job_detail_screen.dart';
import '../../screens/teams/team_workspace_screen.dart';
import '../../services/team_service.dart';
import '../auth/app_mode.dart';
import '../legal/legal_action_gate.dart';
import '../routing/app_routes.dart';
import '../services/pest_control_catalog.dart';
import '../services/periodic_maintenance_catalog.dart';
import '../services/project_trade_registry.dart';
import '../services/service_catalog.dart';
import '../shell/shell_navigation.dart';
import '../test_center/workflow_test_session.dart';
import 'super_test_constants.dart';
import 'super_test_eligible_child.dart';
import 'super_test_gate.dart';
import 'super_test_persona.dart';
import 'super_test_persona_registry.dart';

/// Aktif süper-test oturum bağlamı (Auth değişmez).
class SuperTestSession {
  SuperTestSession._();

  static String? activeSuperTestRunId;
  static String? activeSuperTestScenario;
  static String? activeSuperTestStep;
  static String? activeSuperTestParentJobId;
  static String? activeSuperTestChildJobId;
  static String? expectedPersona;
  static String? expectedAction;
  static String? providerCategoryFilter; // null = tümü
  static String? activeSuperTestTeamId;
  static String? activeTeamPackageId;
  static SuperTestPersona? activePersona;

  static void saveRun({
    required String testRunId,
    String? scenario,
    String? step,
    String? parentJobId,
    String? childJobId,
    String? expectedRole,
    String? action,
    String? teamPackageId,
  }) {
    activeSuperTestRunId = testRunId;
    activeSuperTestScenario = scenario;
    activeSuperTestStep = step;
    activeSuperTestParentJobId = parentJobId;
    activeSuperTestChildJobId = childJobId;
    expectedPersona = expectedRole;
    expectedAction = action;
    if (teamPackageId != null && teamPackageId.isNotEmpty) {
      activeTeamPackageId = teamPackageId;
    }
    WorkflowTestSession.testRunId = testRunId;
    WorkflowTestSession.parentJobId = parentJobId;
    WorkflowTestSession.childJobId = childJobId;
  }

  static void clearRun() {
    activeSuperTestRunId = null;
    activeSuperTestScenario = null;
    activeSuperTestStep = null;
    activeSuperTestParentJobId = null;
    activeSuperTestChildJobId = null;
    expectedPersona = null;
    expectedAction = null;
    activeTeamPackageId = null;
    activePersona = null;
  }
}

final activeSuperTestPersonaProvider = StateProvider<SuperTestPersona?>(
  (ref) => null,
);

final superTestCategoryFilterProvider = StateProvider<String?>((ref) => null);

/// Persona değiştirme — Firebase Auth oturumu korunur.
class SuperTestPersonaService {
  SuperTestPersonaService({
    FirebaseFirestore? firestore,
    FirebaseFunctions? functions,
    FirebaseAuth? auth,
  }) : _db = firestore ?? FirebaseFirestore.instance,
       _functions =
           functions ?? FirebaseFunctions.instanceFor(region: 'us-central1'),
       _auth = auth ?? FirebaseAuth.instance;

  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;
  final FirebaseAuth _auth;

  List<SuperTestPersona> getAvailablePersonas() => SuperTestPersona.values;

  SuperTestPersona getActivePersona(WidgetRef ref) {
    return ref.read(activeSuperTestPersonaProvider) ??
        SuperTestPersona.customer;
  }

  void clearPersonaState(WidgetRef ref) {
    ref.read(activeSuperTestPersonaProvider.notifier).state = null;
    ref.read(superTestCategoryFilterProvider.notifier).state = null;
    ref.read(selectedAppModeProvider.notifier).state = null;
  }

  /// Aktif persona ile eligibility / visibility için Firebase’siz çözümleyici.
  ///
  /// `submitOffer` ham Firestore kullanıcısını kullanır; roller içinde
  /// `discovery_operator` kalırsa UI overlay’i olmadan teklif reddedilir.
  static UserModel resolveActiveActor(UserModel user) {
    if (!SuperTestGate.isEligibleUser(user)) return user;
    final persona =
        SuperTestSession.activePersona ??
        SuperTestPersonaX.tryParse(user.activeTestPersona);
    if (persona == null) return user;
    return applyPersonaOverlayTo(user, persona);
  }

  /// Persona katmanı — Auth UID değişmez. Firebase gerektirmez.
  UserModel applyPersonaOverlay(UserModel user, SuperTestPersona persona) {
    return applyPersonaOverlayTo(user, persona);
  }

  /// Persona katmanı — Auth UID değişmez.
  static UserModel applyPersonaOverlayTo(
    UserModel user,
    SuperTestPersona persona,
  ) {
    if (!SuperTestGate.isEligibleUser(user)) return user;
    switch (persona) {
      case SuperTestPersona.customer:
        return user.copyWith(
          // Müşteri görünümü — keşif operatörü bayraklarını kapat (UID aynı kalır).
          primaryRole: 'customer',
          providerRole: 'customer',
          isDiscoveryOperator: false,
          isDiscoveryProvider: false,
          canDoDiscovery: false,
          canSubmitDiscoveryOffers: false,
          canSubmitNormalOffers: false,
          canReceiveJobs: false,
          canSubmitOffers: false,
        );
      case SuperTestPersona.corporateRequester:
        return user.copyWith(
          primaryRole: 'corporate_requester',
          providerRole: 'customer',
          userType: 'corporate',
          isCustomer: true,
          isDiscoveryOperator: false,
          isDiscoveryProvider: false,
          canDoDiscovery: false,
          canSubmitDiscoveryOffers: false,
          canSubmitNormalOffers: false,
          canReceiveJobs: false,
          canSubmitOffers: false,
        );
      case SuperTestPersona.providerNormal:
        final tradeIds = ProjectTradeRegistry.allActiveTradeIds();
        final serviceIds = <String>{
          ...ProjectTradeRegistry.allActiveServiceIds(),
          ...ServiceCatalog.all.map((s) => s.serviceId),
          PestControlCatalog.categoryId,
          ...PestControlCatalog.subserviceIds,
        }.toList();
        final categoryIds = <String>{
          ...ProjectTradeRegistry.allActiveCategoryIds(),
          PestControlCatalog.categoryId,
          ...serviceIds,
        }.toList();
        final names = <String>{
          ...ProjectTradeRegistry.allActiveDisplayNames(),
          ...ServiceCatalog.all.map((s) => s.serviceName),
          PestControlCatalog.categoryNameTr,
        }.toList();
        final normalRoles = <String>{
          ...(user.roles ?? const <String>[]).where(
            (r) => r != 'discovery' && r != 'discovery_operator',
          ),
          'provider',
        }.toList();
        return user.copyWith(
          primaryRole: 'provider_normal',
          providerRole: 'normal',
          providerTier: ProviderTier.approved,
          roles: normalRoles,
          isDiscoveryOperator: false,
          isDiscoveryProvider: false,
          canDoDiscovery: false,
          canSubmitDiscoveryOffers: false,
          canSubmitNormalOffers: true,
          canPerformImplementationJobs: true,
          canReceiveJobs: true,
          canSubmitOffers: true,
          tradeIds: tradeIds,
          serviceIds: serviceIds,
          categoryIds: categoryIds,
          serviceCategories: names,
          serviceNames: names,
          categoryNames: names,
        );
      case SuperTestPersona.providerBadged:
        return applyPersonaOverlayTo(
          user,
          SuperTestPersona.providerNormal,
        ).copyWith(
          primaryRole: 'provider_badged',
          providerRole: 'badged',
          providerTier: ProviderTier.verified,
          isBadged: true,
          badgeLevel: 'verified',
          canHandleEmergency: false,
          isEmergencyProvider: false,
          canReceiveEmergencyJobs: false,
        );
      case SuperTestPersona.providerEmergency:
        return applyPersonaOverlayTo(
          user,
          SuperTestPersona.providerNormal,
        ).copyWith(
          primaryRole: 'provider_emergency',
          providerRole: 'emergency',
          providerTier: ProviderTier.emergency,
          isBadged: true,
          badgeLevel: 'emergency',
          canHandleEmergency: true,
          isEmergencyProvider: true,
          canReceiveEmergencyJobs: true,
        );
      case SuperTestPersona.providerPestControl:
        final base = applyPersonaOverlayTo(
          user,
          SuperTestPersona.providerNormal,
        );
        final pestIds = <String>{
          PestControlCatalog.categoryId,
          ...PestControlCatalog.subserviceIds,
          ...(base.serviceIds ?? const <String>[]),
        }.toList();
        final pestCats = <String>{
          PestControlCatalog.categoryId,
          ...(base.categoryIds ?? const <String>[]),
        }.toList();
        final pestDocs = <String, dynamic>{
          ...(base.providerDocuments ?? const <String, dynamic>{}),
          'documentsUploaded': true,
          'documentsApproved': true,
          for (final id in PestControlCatalog.requiredDocuments) id: true,
        };
        final pestVerification = <String, dynamic>{
          ...(base.providerVerification ?? const <String, dynamic>{}),
          'hasApplicationPermit': true,
          'applicationPermit': true,
          'permitExpiryDate': DateTime.now()
              .add(const Duration(days: 365))
              .toIso8601String(),
          'responsibleManager': 'Süper Test Sorumlu Müdür',
          'applicatorIdentity': 'Süper Test Uygulayıcı',
          'productAuthorizationRecords': const ['test-ürün-1', 'test-ürün-2'],
          'permittedServiceScope': pestIds,
          'approvedDocumentIds': PestControlCatalog.requiredDocuments,
          'isTestData': true,
          'testCredentialOnly': true,
        };
        return base.copyWith(
          primaryRole: 'provider_pest_control',
          providerRole: 'licensed_pest_control',
          roles: <String>{
            ...(base.roles ?? const <String>[]),
            'provider',
            'licensed_pest_control',
          }.toList(),
          serviceIds: pestIds,
          categoryIds: pestCats,
          providerDocuments: pestDocs,
          providerVerification: pestVerification,
        );
      case SuperTestPersona.providerPeriodicSpecialist:
        final base = applyPersonaOverlayTo(
          user,
          SuperTestPersona.providerNormal,
        );
        final maintIds = <String>{
          PeriodicMaintenanceCatalog.categoryId,
          PeriodicMaintenanceCatalog.specialistCapabilityId,
          ...(base.serviceIds ?? const <String>[]),
        }.toList();
        return base.copyWith(
          primaryRole: 'provider_periodic_specialist',
          providerRole: 'authorized_periodic_control_specialist',
          roles: <String>{
            ...(base.roles ?? const <String>[]),
            'provider',
            PeriodicMaintenanceCatalog.specialistCapabilityId,
          }.toList(),
          serviceIds: maintIds,
          categoryIds: <String>{
            PeriodicMaintenanceCatalog.categoryId,
            ...(base.categoryIds ?? const <String>[]),
          }.toList(),
          providerVerification: <String, dynamic>{
            ...(base.providerVerification ?? const <String, dynamic>{}),
            'specialistCapabilityIds': [
              PeriodicMaintenanceCatalog.specialistCapabilityId,
            ],
            'isTestData': true,
            'testCredentialOnly': true,
          },
        );
      case SuperTestPersona.discoveryOperator:
        final discoveryRoles = <String>{
          ...(user.roles ?? const <String>[]),
          'provider',
          'discovery_operator',
        }.toList();
        return user.copyWith(
          primaryRole: 'discovery_operator',
          providerRole: 'discovery_operator',
          providerTier: ProviderTier.discovery,
          roles: discoveryRoles,
          isDiscoveryOperator: true,
          isDiscoveryProvider: true,
          canDoDiscovery: true,
          canSubmitDiscoveryOffers: true,
          canSubmitNormalOffers: false,
          canPerformImplementationJobs: false,
          canReceiveJobs: true,
          canSubmitOffers: true,
        );
      case SuperTestPersona.teamOwner:
        final tradeIds = ProjectTradeRegistry.allActiveTradeIds();
        final serviceIds = <String>{
          ...ProjectTradeRegistry.allActiveServiceIds(),
          ...ServiceCatalog.all.map((s) => s.serviceId),
        }.toList();
        final categoryIds = <String>{
          ...ProjectTradeRegistry.allActiveCategoryIds(),
          ...serviceIds,
        }.toList();
        final names = <String>{
          ...ProjectTradeRegistry.allActiveDisplayNames(),
          ...ServiceCatalog.all.map((s) => s.serviceName),
        }.toList();
        final teamRoles = <String>{
          ...(user.roles ?? const <String>[]).where(
            (r) => r != 'discovery' && r != 'discovery_operator',
          ),
          'provider',
          'team_owner',
        }.toList();
        return user.copyWith(
          primaryRole: 'team_owner',
          providerRole: 'team',
          providerTier: ProviderTier.approved,
          roles: teamRoles,
          isDiscoveryOperator: false,
          isDiscoveryProvider: false,
          canDoDiscovery: false,
          canSubmitDiscoveryOffers: false,
          canSubmitNormalOffers: false,
          canPerformImplementationJobs: false,
          canReceiveJobs: false,
          canSubmitOffers: false,
          tradeIds: tradeIds,
          serviceIds: serviceIds,
          categoryIds: categoryIds,
          serviceCategories: names,
          serviceNames: names,
          categoryNames: names,
        );
      case SuperTestPersona.teamManager:
        return applyPersonaOverlayTo(user, SuperTestPersona.teamOwner).copyWith(
          primaryRole: 'team_manager',
          roles: [
            ...(user.roles ?? const <String>[]).where(
              (r) => r != 'discovery' && r != 'discovery_operator',
            ),
            'provider',
            'team_manager',
          ],
        );
      case SuperTestPersona.teamLeader:
        return applyPersonaOverlayTo(user, SuperTestPersona.teamOwner).copyWith(
          primaryRole: 'team_leader',
          roles: [
            ...(user.roles ?? const <String>[]).where(
              (r) => r != 'discovery' && r != 'discovery_operator',
            ),
            'provider',
            'team_leader',
          ],
        );
      case SuperTestPersona.teamMember:
        return applyPersonaOverlayTo(user, SuperTestPersona.teamOwner).copyWith(
          primaryRole: 'team_member',
          roles: [
            ...(user.roles ?? const <String>[]).where(
              (r) =>
                  r != 'discovery' &&
                  r != 'discovery_operator' &&
                  r != 'team_owner' &&
                  r != 'team_manager' &&
                  r != 'team_leader',
            ),
            'provider',
            'team_member',
          ],
        );
    }
  }

  /// Lightweight login-time persona align — no team ensure, no provider
  /// invalidation wait (avoids AuthGate race during email sign-in).
  Future<void> alignPublicLoginPersona(
    WidgetRef ref,
    SuperTestPersona persona,
  ) async {
    persona = SuperTestPersonaX.canonicalize(persona);
    final user = _auth.currentUser;
    if (user == null) return;

    final workspace = SuperTestPersonaRegistry.workspaceFor(persona);
    ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
    SuperTestSession.activePersona = persona;
    final mode = switch (persona) {
      SuperTestPersona.customer => AppUserMode.customer,
      SuperTestPersona.corporateRequester => AppUserMode.corporate,
      _ => AppUserMode.provider,
    };
    ref.read(selectedAppModeProvider.notifier).state = mode;

    try {
      await _db.collection('users').doc(user.uid).update({
        'activeTestPersona': persona.storageValue,
        'activeWorkspace': workspace,
        'updatedAt': FieldValue.serverTimestamp(),
      });
      debugPrint(
        '[SuperTestLogin] soft_align persona=${persona.storageValue} '
        'workspace=$workspace uid=${user.uid}',
      );
    } catch (e) {
      debugPrint('[SuperTestLogin] soft_align persist skipped: $e');
    }
  }

  Future<void> switchPersona(
    WidgetRef ref,
    SuperTestPersona persona, {
    bool persist = true,
  }) async {
    persona = SuperTestPersonaX.canonicalize(persona);
    final user = _auth.currentUser;
    if (user == null) {
      throw Exception('Oturum bulunamadı');
    }

    final path = 'users/${user.uid}';
    final userSnap = await _db.collection('users').doc(user.uid).get();
    if (!userSnap.exists) {
      throw Exception('Süper Test profili bulunamadı.');
    }
    final userData = userSnap.data() ?? {};

    final isTest = userData['isTestAccount'] == true;
    final isSuper = userData['isSuperTestAccount'] == true;
    final emailOk = SuperTestConstants.isSuperTestEmail(user.email);
    if (!(isTest && isSuper) && !emailOk) {
      throw Exception('Bu işlem yalnızca Süper Test hesabı içindir');
    }
    if (!(isTest && isSuper)) {
      throw Exception(
        'Süper Test hesabı eksik yapılandırılmış. Admin Test Araçları üzerinden hesabı onarın.',
      );
    }

    // Registry is the allowlist — do not block on stale availableTestPersonas.
    if (!SuperTestPersonaRegistry.isAllowedStorageValue(persona.storageValue)) {
      throw Exception('Geçersiz test rolü seçildi.');
    }

    final runId =
        (SuperTestSession.activeSuperTestRunId ??
                userData['activeSuperTestRunId']?.toString())
            ?.trim();
    final workspace = SuperTestPersonaRegistry.workspaceFor(persona);

    debugPrint(
      'SUPER_TEST_PERSONA_SWITCH uid=${user.uid} email=${user.email} '
      'path=$path persona=${persona.storageValue} workspace=$workspace '
      'runId=$runId NO_AUTH_CHANGE',
    );

    String? teamId =
        (userData['activeTestTeamId'] ?? userData['activeSuperTestTeamId'])
            ?.toString()
            .trim();

    if (persona.isTeamWorkspace) {
      try {
        final ensured = await TeamService().ensureSuperTestTeam();
        final ensuredId = ensured['teamId']?.toString().trim();
        if (ensuredId != null && ensuredId.isNotEmpty) {
          teamId = ensuredId;
          SuperTestSession.activeSuperTestTeamId = ensuredId;
        }
      } catch (e) {
        debugPrint('SUPER_TEST_TEAM_ENSURE_FAILED: $e');
        throw Exception(
          'Süper Test ekibi hazırlanamadı. “Süper Test Rollerini ve Rotaları Onar” çalıştırın.',
        );
      }
    }

    if (persist) {
      final payload = <String, dynamic>{
        'activeTestPersona': persona.storageValue,
        'activeWorkspace': workspace,
        'updatedAt': FieldValue.serverTimestamp(),
      };
      if (runId != null && runId.isNotEmpty) {
        payload['activeSuperTestRunId'] = runId;
      }
      if (persona.isTeamWorkspace && teamId != null && teamId.isNotEmpty) {
        payload['activeTestTeamId'] = teamId;
      }

      debugPrint(
        'SUPER_TEST_PERSONA_UPDATE_PAYLOAD path=$path keys=${payload.keys.toList()} '
        'activeTestPersona=${persona.storageValue} activeWorkspace=$workspace',
      );

      try {
        await _db.collection('users').doc(user.uid).update(payload);
      } on FirebaseException catch (e) {
        debugPrint(
          'SUPER_TEST_PERSONA_UPDATE_DENIED path=$path code=${e.code} '
          'message=${e.message} payloadKeys=${payload.keys.toList()}',
        );
        if (e.code == 'permission-denied') {
          throw Exception(
            'Test rolü değiştirme yetkisi reddedildi. Süper Test hesabını onarın veya Firestore kurallarını kontrol edin.',
          );
        }
        throw Exception(
          'Test rolüne geçilemedi. Teknik ayrıntı konsola kaydedildi.',
        );
      } catch (e) {
        debugPrint('SUPER_TEST_PERSONA_UPDATE_FAILED path=$path error=$e');
        throw Exception(
          'Test rolüne geçilemedi. Teknik ayrıntı konsola kaydedildi.',
        );
      }

      // Wait until profile reflects new values (server read).
      final verify = await _db
          .collection('users')
          .doc(user.uid)
          .get(const GetOptions(source: Source.server));
      final stored = (verify.data()?['activeTestPersona'] ?? '')
          .toString()
          .trim();
      final storedWs = (verify.data()?['activeWorkspace'] ?? '')
          .toString()
          .trim();
      if (stored != persona.storageValue) {
        debugPrint(
          'SUPER_TEST_PERSONA_VERIFY_FAILED expected=${persona.storageValue} '
          'stored=$stored',
        );
        throw Exception('Rol kaydedildi ancak doğrulanamadı.');
      }
      if (storedWs.isNotEmpty && storedWs != workspace) {
        throw Exception('Çalışma alanı kaydedildi ancak doğrulanamadı.');
      }
      if (runId != null && runId.isNotEmpty) {
        SuperTestSession.activeSuperTestRunId = runId;
      }
    }

    // Yerel durum yalnızca Firestore onayı sonrası.
    ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
    SuperTestSession.activePersona = persona;
    final mode = persona == SuperTestPersona.customer
        ? AppUserMode.customer
        : AppUserMode.provider;
    ref.read(selectedAppModeProvider.notifier).state = mode;

    // Persona-özel UI cache temizliği (Auth / runId / parentJobId korunur).
    ref.invalidate(pendingJobsProvider);
    ref.invalidate(urgentJobsProvider);
    ref.invalidate(currentUserModelProvider);

    await reloadSuperTestContext(user.uid);

    if (persona == SuperTestPersona.discoveryOperator ||
        persona == SuperTestPersona.customer) {
      await _resolveParentJobByRunId(user.uid);
    }

    // Wait briefly for stream to catch up.
    try {
      await ref.read(currentUserModelProvider.future);
    } catch (_) {}

    ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
    SuperTestSession.activePersona = persona;
  }

  Future<void> _resolveParentJobByRunId(String uid) async {
    final runId = SuperTestSession.activeSuperTestRunId?.trim();
    if (runId == null || runId.isEmpty) return;
    try {
      final snap = await _db
          .collection('jobs')
          .where('testRunId', isEqualTo: runId)
          .where('isTestData', isEqualTo: true)
          .limit(10)
          .get();
      QueryDocumentSnapshot<Map<String, dynamic>>? best;
      for (final doc in snap.docs) {
        final d = doc.data();
        final requires =
            d['requiresDiscovery'] == true || d['discoveryRequired'] == true;
        final parentRef = (d['parentDiscoveryJobId']?.toString() ?? '').trim();
        final isParent =
            d['isProjectParent'] == true ||
            d['parentDiscoveryJobId'] == null ||
            parentRef.isEmpty;
        if (requires && isParent) {
          best = doc;
          break;
        }
        best ??= doc;
      }
      if (best != null) {
        // Yalnızca oturum belleği — users/{uid} güvenlik alanlarına yazılmaz.
        SuperTestSession.activeSuperTestParentJobId = best.id;
        debugPrint(
          'SUPER_TEST_PARENT_RESOLVED jobId=${best.id} testRunId=$runId',
        );
      }
    } catch (e) {
      debugPrint('SUPER_TEST_PARENT_RESOLVE_FAILED: $e');
    }
  }

  /// Aktif test run / iş bağlamını Firestore'dan yeniler (Auth değişmez).
  Future<void> reloadSuperTestContext(String uid) async {
    try {
      final snap = await _db.collection('users').doc(uid).get();
      final data = snap.data();
      if (data != null) {
        final runId = data['activeSuperTestRunId']?.toString();
        final parentId = data['activeSuperTestParentJobId']?.toString();
        if (runId != null && runId.isNotEmpty) {
          SuperTestSession.activeSuperTestRunId = runId;
        }
        if (parentId != null && parentId.isNotEmpty) {
          SuperTestSession.activeSuperTestParentJobId = parentId;
        }
        final state = data['superTestState'];
        if (state is Map) {
          debugPrint('SUPER_TEST_STATE_PRESENT keys=${state.keys.toList()}');
        }
      }
      if (SuperTestSession.activeSuperTestRunId != null) {
        final runSnap = await _db
            .collection('testRuns')
            .doc(SuperTestSession.activeSuperTestRunId)
            .get();
        if (runSnap.exists) {
          final run = runSnap.data()!;
          SuperTestSession.activeSuperTestParentJobId =
              run['parentJobId']?.toString() ??
              SuperTestSession.activeSuperTestParentJobId;
          SuperTestSession.activeSuperTestStep = run['currentStepId']
              ?.toString();
          SuperTestSession.expectedPersona = run['currentExpectedRole']
              ?.toString();
          SuperTestSession.expectedAction = run['currentExpectedAction']
              ?.toString();
          // childJobIds.first kullanma — eligible resolver.
          final eligible = run['eligibleChildJobId']?.toString().trim();
          if (eligible != null && eligible.isNotEmpty) {
            SuperTestSession.activeSuperTestChildJobId = eligible;
          } else {
            final resolved = await SuperTestEligibleChild.resolveId(
              db: _db,
              runId: SuperTestSession.activeSuperTestRunId,
              parentJobId: SuperTestSession.activeSuperTestParentJobId,
            );
            if (resolved != null) {
              SuperTestSession.activeSuperTestChildJobId = resolved;
            }
          }
        }
      }
    } catch (e) {
      debugPrint('SUPER_TEST_CONTEXT_RELOAD_FAILED: $e');
    }
  }

  Future<void> routeToPersonaHome(
    BuildContext context,
    WidgetRef ref, {
    SuperTestPersona? persona,
  }) async {
    final p = persona ?? getActivePersona(ref);
    try {
      await switchPersona(ref, p);
    } catch (e) {
      if (!context.mounted) return;
      final msg = e.toString().replaceFirst('Exception: ', '');
      debugPrint(
        'SUPER_TEST_ROUTE_PERSONA_FAILED persona=${p.storageValue} $e',
      );
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
      return;
    }
    if (!context.mounted) return;

    final activationAction = LegalActionGate.activationActionForPersona(p);
    final legalOk = await LegalActionGate.ensureAllowed(
      context,
      ref,
      actionKey: activationAction,
      personaRole: p.storageValue,
      workspace: SuperTestPersonaRegistry.workspaceFor(p),
      placeholderData: {
        'user.fullName':
            ref.read(currentUserModelProvider).value?.legalFullName ??
            'Süper Test',
        'customer.fullName':
            ref.read(currentUserModelProvider).value?.legalFullName ??
            'Süper Test',
        'provider.fullName':
            ref.read(currentUserModelProvider).value?.legalFullName ??
            'Süper Test',
        'team.legalPartyName': 'Cleanza Süper Test Ekibi',
      },
    );
    if (!legalOk) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Workspace aktivasyonu için gerekli sözleşmeleri kabul edin.',
          ),
        ),
      );
      return;
    }
    if (!context.mounted) return;

    // Keşif kabuğu yalnızca doğrulanmış discovery_operator persona ile.
    if (p == SuperTestPersona.discoveryOperator &&
        SuperTestSession.activePersona != SuperTestPersona.discoveryOperator) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Rol kaydedildi ancak doğrulanamadı.')),
      );
      return;
    }

    final Widget screen;
    switch (p) {
      case SuperTestPersona.customer:
        final parentId = SuperTestSession.activeSuperTestParentJobId;
        final hasActiveProject = parentId != null && parentId.isNotEmpty;
        screen = HomeScreen(
          key: ValueKey(
            hasActiveProject
                ? 'customer_shell_active_$parentId'
                : 'customer_shell_home',
          ),
          initialDestinationId: hasActiveProject ? 'active_job' : 'home',
          openNestedOnStart: hasActiveProject
              ? const WorkspaceNestedOpen(
                  title: 'Aktif İşim',
                  selectDestinationId: 'active_job',
                  page: CustomerActiveFlowScreen(embedded: true),
                )
              : null,
        );
        AppRoutes.replaceBrowserRoute(AppRoutes.customerHomeRoute);
        break;
      case SuperTestPersona.corporateRequester:
        screen = CorporateWorkspaceScreen(
          key: ValueKey('super_test_shell_${p.storageValue}'),
        );
        AppRoutes.replaceBrowserRoute(AppRoutes.corporateHomeRoute);
        break;
      case SuperTestPersona.discoveryOperator:
        screen = ProviderHomeScreen(
          key: ValueKey('super_test_shell_${p.storageValue}'),
        );
        AppRoutes.replaceBrowserRoute(AppRoutes.providerHomeRoute);
        break;
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerBadged:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPestControl:
      case SuperTestPersona.providerPeriodicSpecialist:
        final eligibleId = await SuperTestEligibleChild.resolveId(db: _db);
        if (eligibleId != null && eligibleId.isNotEmpty) {
          screen = ProviderJobDetailScreen(
            key: ValueKey('super_test_child_$eligibleId'),
            jobId: eligibleId,
          );
        } else {
          screen = ProviderHomeScreen(
            key: ValueKey('super_test_shell_${p.storageValue}'),
          );
        }
        AppRoutes.replaceBrowserRoute(AppRoutes.providerHomeRoute);
        break;
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
      case SuperTestPersona.teamLeader:
      case SuperTestPersona.teamMember:
        String? teamId = SuperTestSession.activeSuperTestTeamId;
        try {
          final ensured = await TeamService().ensureSuperTestTeam();
          teamId = ensured['teamId']?.toString() ?? teamId;
          SuperTestSession.activeSuperTestTeamId = teamId;
        } catch (_) {}
        screen = TeamWorkspaceScreen(
          key: ValueKey('super_test_shell_${p.storageValue}'),
          teamId: teamId,
          persona: p,
        );
        AppRoutes.replaceBrowserRoute(AppRoutes.teamWorkspaceRoute);
        break;
    }

    if (!context.mounted) return;
    await Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => screen),
      (_) => false,
    );
  }

  /// Basit Akış "Aktif İşe Git" — kesin eligible child.
  Future<void> routeToActiveTestJob(BuildContext context, WidgetRef ref) async {
    final persona = getActivePersona(ref);
    await switchPersona(ref, persona);
    if (!context.mounted) return;

    if (persona == SuperTestPersona.customer) {
      await routeToPersonaHome(context, ref, persona: persona);
      return;
    }
    if (persona == SuperTestPersona.discoveryOperator) {
      await routeToPersonaHome(context, ref, persona: persona);
      return;
    }

    final expectedId = await SuperTestEligibleChild.resolveId(db: _db);
    if (!context.mounted) return;
    if (expectedId == null || expectedId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Aktif testte teklife açık child iş bulunamadı. Önce iş planını onarın.',
          ),
        ),
      );
      await routeToPersonaHome(context, ref, persona: persona);
      return;
    }

    debugPrint(
      'SUPER_TEST_ROUTE_ACTIVE_JOB expectedChildJobId=$expectedId '
      'openedChildJobId=$expectedId idsMatch=true',
    );
    SuperTestSession.activeSuperTestChildJobId = expectedId;
    AppRoutes.replaceBrowserRoute(AppRoutes.providerHomeRoute);
    await Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
      MaterialPageRoute(
        builder: (_) => ProviderJobDetailScreen(
          key: ValueKey('super_test_child_$expectedId'),
          jobId: expectedId,
        ),
      ),
      (_) => false,
    );
  }

  Future<void> openPersonaHomeOnly(
    BuildContext context,
    WidgetRef ref,
    SuperTestPersona persona,
  ) async {
    // Same navigation as routeToPersonaHome — never collapse team → provider.
    await routeToPersonaHome(context, ref, persona: persona);
  }

  /// Opens the exact active team package for the current test run.
  Future<void> routeToActiveTeamPackage(
    BuildContext context,
    WidgetRef ref,
  ) async {
    await switchPersona(ref, SuperTestPersona.teamLeader);
    if (!context.mounted) return;

    String? teamId = SuperTestSession.activeSuperTestTeamId;
    try {
      final ensured = await TeamService().ensureSuperTestTeam();
      teamId = ensured['teamId']?.toString() ?? teamId;
      SuperTestSession.activeSuperTestTeamId = teamId;
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Ekip hazırlanamadı: $e')));
      return;
    }

    final packageId = await _resolveActiveTeamPackageId();
    if (!context.mounted) return;
    if (packageId == null || packageId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Aktif test run ile eşleşen ekip paketi bulunamadı.'),
        ),
      );
      await routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.teamLeader,
      );
      return;
    }

    SuperTestSession.activeTeamPackageId = packageId;
    AppRoutes.replaceBrowserRoute(AppRoutes.teamWorkspaceRoute);
    await Navigator.of(context, rootNavigator: true).pushAndRemoveUntil(
      MaterialPageRoute(
        builder: (_) => TeamWorkspaceScreen(
          key: ValueKey('super_test_package_$packageId'),
          teamId: teamId,
          persona: SuperTestPersona.teamOwner,
          openPackageId: packageId,
        ),
      ),
      (_) => false,
    );
  }

  Future<String?> _resolveActiveTeamPackageId() async {
    final cached = SuperTestSession.activeTeamPackageId?.trim();
    final runId = SuperTestSession.activeSuperTestRunId?.trim();
    final parentId = SuperTestSession.activeSuperTestParentJobId?.trim();

    if (cached != null && cached.isNotEmpty && runId != null) {
      final doc = await _db.collection('teamProjectPackages').doc(cached).get();
      if (doc.exists) {
        final d = doc.data() ?? {};
        final pkgRun = d['testRunId']?.toString();
        if (d['isTestData'] == true && pkgRun == runId) return cached;
      }
    }

    if (parentId != null && parentId.isNotEmpty) {
      final job = await _db.collection('jobs').doc(parentId).get();
      final fromJob = job.data()?['teamProjectPackageId']?.toString().trim();
      if (fromJob != null && fromJob.isNotEmpty) {
        SuperTestSession.activeTeamPackageId = fromJob;
        return fromJob;
      }
    }

    if (runId == null || runId.isEmpty) return null;
    final snap = await _db
        .collection('teamProjectPackages')
        .where('isTestData', isEqualTo: true)
        .where('testRunId', isEqualTo: runId)
        .limit(5)
        .get();
    for (final doc in snap.docs) {
      final status = doc.data()['status']?.toString();
      if (status == 'open_for_team_offers' || status == 'offer_selected') {
        SuperTestSession.activeTeamPackageId = doc.id;
        return doc.id;
      }
    }
    if (snap.docs.isNotEmpty) {
      SuperTestSession.activeTeamPackageId = snap.docs.first.id;
      return snap.docs.first.id;
    }
    return null;
  }

  /// Routes by expected action from the test center.
  Future<void> routeToExpectedAction(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final action = (SuperTestSession.expectedAction ?? '').toLowerCase();
    final expected = SuperTestPersonaX.tryParse(
      SuperTestSession.expectedPersona,
    );

    if (action.contains('ekip proje teklifi') ||
        action.contains('teklif gönder')) {
      await routeToActiveTeamPackage(context, ref);
      return;
    }
    if (action.contains('ekip teklifini incele') ||
        action.contains('teklif kabul') ||
        action.contains('ekip tekliflerini incele')) {
      final packageId = SuperTestSession.activeTeamPackageId?.trim();
      final parentId = SuperTestSession.activeSuperTestParentJobId?.trim();
      if (packageId != null &&
          packageId.isNotEmpty &&
          parentId != null &&
          parentId.isNotEmpty) {
        await routeToPersonaHome(
          context,
          ref,
          persona: SuperTestPersona.customer,
        );
        if (!context.mounted) return;
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => CustomerTeamOffersScreen(
              projectId: parentId,
              packageId: packageId,
            ),
          ),
        );
        return;
      }
      await routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.customer,
      );
      return;
    }
    if (action.contains('ödeme')) {
      await routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.customer,
      );
      return;
    }
    if (action.contains('milestone') || action.contains('atama')) {
      await routeToPersonaHome(
        context,
        ref,
        persona: expected ?? SuperTestPersona.teamOwner,
      );
      return;
    }
    if (action.contains('kanıt')) {
      await routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.teamMember,
      );
      return;
    }
    if (action.contains('lider')) {
      await routeToPersonaHome(
        context,
        ref,
        persona: SuperTestPersona.teamLeader,
      );
      return;
    }

    await routeToPersonaHome(
      context,
      ref,
      persona: expected ?? getActivePersona(ref),
    );
  }

  /// Repairs Super Test persona/workspace/team pointers without creating projects.
  Future<Map<String, dynamic>> repairRolesAndRoutes(WidgetRef ref) async {
    final user = _auth.currentUser;
    if (user == null) throw Exception('Oturum bulunamadı');
    final before = await _db.collection('users').doc(user.uid).get();
    final prev = before.data() ?? {};
    final previousPersona = prev['activeTestPersona']?.toString();
    final repaired = <String>[];
    final skipped = <String>[];

    await ensureAccount();
    repaired.add('ensureSuperTestAccount');

    String? teamId;
    try {
      final ensured = await TeamService().ensureSuperTestTeam();
      teamId = ensured['teamId']?.toString();
      SuperTestSession.activeSuperTestTeamId = teamId;
      repaired.add('ensureSuperTestTeam');
    } catch (e) {
      skipped.add('ensureSuperTestTeam:$e');
    }

    var persona = SuperTestPersonaX.tryParse(previousPersona);
    if (persona == null ||
        !SuperTestPersonaRegistry.isAllowedStorageValue(persona.storageValue)) {
      persona = SuperTestPersona.customer;
      repaired.add('persona_fallback_customer');
    }

    final workspace = SuperTestPersonaRegistry.workspaceFor(persona);
    final runId =
        (SuperTestSession.activeSuperTestRunId ??
                prev['activeSuperTestRunId']?.toString())
            ?.trim();

    final payload = <String, dynamic>{
      'activeTestPersona': persona.storageValue,
      'activeWorkspace': workspace,
      'updatedAt': FieldValue.serverTimestamp(),
    };
    if (runId != null && runId.isNotEmpty) {
      payload['activeSuperTestRunId'] = runId;
    }
    if (teamId != null && teamId.isNotEmpty) {
      payload['activeTestTeamId'] = teamId;
    }
    await _db.collection('users').doc(user.uid).update(payload);
    repaired.addAll(payload.keys);

    ref.read(activeSuperTestPersonaProvider.notifier).state = persona;
    SuperTestSession.activePersona = persona;
    ref.invalidate(currentUserModelProvider);

    final packageId = await _resolveActiveTeamPackageId();
    final route = SuperTestPersonaRegistry.routePathFor(persona);

    return {
      'uid': user.uid,
      'previousPersona': previousPersona,
      'repairedPersona': persona.storageValue,
      'activeWorkspace': workspace,
      'activeTeamId': teamId,
      'membershipPath': teamId == null
          ? null
          : 'teams/$teamId/members/${user.uid}',
      'expectedRoute': route,
      'packageId': packageId,
      'testRunId': runId,
      'testRunIdMatch': runId != null && runId.isNotEmpty,
      'repairedFields': repaired,
      'skippedUnsafeRecords': skipped,
    };
  }

  Future<Map<String, dynamic>> ensureAccount() async {
    final callable = _functions.httpsCallable('ensureSuperTestAccount');
    final res = await callable.call(<String, dynamic>{});
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> startScenario(String scenarioType) async {
    final callable = _functions.httpsCallable('startSuperTestRun');
    final res = await callable.call({'scenarioType': scenarioType});
    final data = Map<String, dynamic>.from(res.data as Map);
    final testRunId = data['testRunId']?.toString() ?? '';
    SuperTestSession.saveRun(
      testRunId: testRunId,
      scenario: data['scenarioName']?.toString() ?? scenarioType,
      step: data['currentStepId']?.toString(),
      parentJobId: data['parentJobId']?.toString(),
      expectedRole: data['currentExpectedRole']?.toString(),
      action: data['currentExpectedAction']?.toString(),
    );
    // Authoritative pointer is on users/{uid}; session is a cache only.
    debugPrint(
      '[SuperTest] startScenario ok testRunId=${testRunId.isEmpty ? "empty" : "${testRunId.substring(0, testRunId.length.clamp(0, 4))}…"}',
    );
    return data;
  }

  Future<Map<String, dynamic>> cleanupAllTestData() async {
    final callable = _functions.httpsCallable('cleanupSuperTestData');
    final res = await callable.call(<String, dynamic>{});
    SuperTestSession.clearRun();
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> diagnose({String? testRunId}) async {
    final callable = _functions.httpsCallable('diagnoseSuperTestRun');
    final res = await callable.call({
      'testRunId': testRunId ?? SuperTestSession.activeSuperTestRunId,
    });
    return Map<String, dynamic>.from(res.data as Map);
  }

  /// Onar: seed + org + credentials + job metadata. Yeni testRunId üretmez.
  Future<Map<String, dynamic>> repairActiveRun({String? testRunId}) async {
    final callable = _functions.httpsCallable('repairSuperTestRun');
    final res = await callable.call({
      'testRunId': testRunId ?? SuperTestSession.activeSuperTestRunId,
    });
    final data = Map<String, dynamic>.from(res.data as Map);
    final run = data['testRunId']?.toString().trim();
    if (run != null && run.isNotEmpty) {
      SuperTestSession.activeSuperTestRunId = run;
    }
    try {
      final team = await TeamService().ensureSuperTestTeam();
      data['teamId'] = team['teamId'] ?? team['id'];
      data['teamRepaired'] = true;
    } catch (e) {
      data['teamRepaired'] = false;
      data['teamError'] = e.toString();
    }
    return data;
  }

  Future<Map<String, dynamic>> repairStuckImplementationWorkplan({
    String? parentJobId,
  }) async {
    final callable = _functions.httpsCallable(
      'repairStuckImplementationWorkplan',
    );
    final res = await callable.call({
      'parentJobId': parentJobId ?? SuperTestSession.activeSuperTestParentJobId,
    });
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> repairCustomerProjectFlow({
    String? parentJobId,
  }) async {
    final callable = _functions.httpsCallable('repairCustomerProjectFlow');
    final res = await callable.call({
      'parentJobId': parentJobId ?? SuperTestSession.activeSuperTestParentJobId,
    });
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> resetActiveRun({String? testRunId}) async {
    final id = testRunId ?? SuperTestSession.activeSuperTestRunId;
    if (id == null || id.isEmpty) {
      return {'ok': true, 'deleted': []};
    }
    final callable = _functions.httpsCallable('resetSuperTestRun');
    final res = await callable.call({'testRunId': id});
    SuperTestSession.clearRun();
    return Map<String, dynamic>.from(res.data as Map);
  }

  /// Canonical admin pre-launch transactional wipe (dry-run default on server).
  Future<Map<String, dynamic>> resetPrelaunchTransactionalData({
    required bool dryRun,
    String? confirmationToken,
    String? idempotencyKey,
    bool mintFreshRun = true,
  }) async {
    final callable = _functions.httpsCallable(
      'resetPrelaunchTransactionalData',
    );
    final res = await callable.call({
      'dryRun': dryRun,
      if (!dryRun && (confirmationToken ?? '').isNotEmpty)
        'confirmationToken': confirmationToken,
      if ((idempotencyKey ?? '').isNotEmpty) 'idempotencyKey': idempotencyKey,
      'mintFreshRun': mintFreshRun,
    });
    if (!dryRun) {
      SuperTestSession.clearRun();
    }
    return Map<String, dynamic>.from(res.data as Map? ?? {});
  }

  Future<void> hydratePersonaFromUser(WidgetRef ref, UserModel? user) async {
    if (!SuperTestGate.isEligibleUser(user)) return;
    final parsed =
        SuperTestPersonaX.tryParse(user!.activeTestPersona) ??
        SuperTestPersona.customer;
    final existing = ref.read(activeSuperTestPersonaProvider);
    // Yerel persona varsa koru; yalnızca boşsa Firestore'dan doldur.
    // (AuthWrapper post-frame yarışı customer'a geri yazmasın.)
    if (existing == null) {
      ref.read(activeSuperTestPersonaProvider.notifier).state = parsed;
    }
    SuperTestSession.activePersona =
        ref.read(activeSuperTestPersonaProvider) ?? existing ?? parsed;
    final runId = user.activeSuperTestRunId?.trim();
    if (runId != null && runId.isNotEmpty) {
      SuperTestSession.activeSuperTestRunId = runId;
    }
    final parentId = user.activeSuperTestParentJobId?.trim();
    if (parentId != null && parentId.isNotEmpty) {
      SuperTestSession.activeSuperTestParentJobId = parentId;
    }
    ref
        .read(selectedAppModeProvider.notifier)
        .state = SuperTestSession.activePersona == SuperTestPersona.customer
        ? AppUserMode.customer
        : AppUserMode.provider;
    await reloadSuperTestContext(user.uid);
  }
}

final superTestPersonaServiceProvider = Provider<SuperTestPersonaService>((
  ref,
) {
  return SuperTestPersonaService();
});
