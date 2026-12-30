import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'auth_provider.dart';
import '../../../core/auth/dashboard_access.dart';
import '../../../core/crm/crm_permission_guard.dart';
import '../../../models/staff_model.dart';
import '../../../core/crm/crm_staff_environment.dart';
import '../../../services/admin_operations_service.dart';
import '../../../services/firestore_service.dart';
import '../../../services/emergency_request_service.dart';
import '../../../models/job_card.dart';
import '../../../models/user_model.dart';
import '../../../models/message_model.dart';
import '../../../core/crm/admin_audit_service.dart';
import '../../../models/crm_task_model.dart';
import '../../../models/admin_audit_log_model.dart';
import '../../../models/review_model.dart';
import '../../../services/crm_admin_service.dart';

// Firestore Service Provider (singleton)
final firestoreServiceProvider = Provider<FirestoreService>((ref) {
  return FirestoreService();
});

final emergencyRequestServiceProvider = Provider<EmergencyRequestService>((
  ref,
) {
  return EmergencyRequestService(ref.watch(firestoreServiceProvider));
});

// Jobs Provider - Bekleyen işler (usta için)
final pendingJobsProvider = StreamProvider<List<JobCard>>((ref) {
  final access = ref.watch(providerDashboardAccessProvider);
  if (shouldSkipProviderDashboardQuery(access, 'pendingJobs')) {
    return const Stream.empty();
  }
  logProviderDashboardQueryStarted('pendingJobs', access.userId!);
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getPendingJobs(viewerUid: access.userId);
});

// Jobs Provider - Kategoriye göre
final jobsByCategoryProvider = StreamProvider.family<List<JobCard>, String>((
  ref,
  category,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  final viewerUid = FirebaseAuth.instance.currentUser?.uid;
  return firestoreService.getJobsByCategory(category, viewerUid: viewerUid);
});

// Jobs Provider - Acil işler
final urgentJobsProvider = StreamProvider<List<JobCard>>((ref) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  final viewerUid = FirebaseAuth.instance.currentUser?.uid;
  return firestoreService.getUrgentJobs(viewerUid: viewerUid);
});

// Customer Jobs Provider - Müşterinin işleri
final customerJobsProvider = StreamProvider.family<List<JobCard>, String>((
  ref,
  customerId,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getCustomerJobs(customerId);
});

// Provider Jobs Provider - Ustanın aldığı işler
final providerJobsProvider = StreamProvider.family<List<JobCard>, String>((
  ref,
  providerId,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getProviderJobs(providerId);
});

// Single Job Provider (real-time)
final jobByIdProvider = StreamProvider.family<JobCard?, String>((ref, jobId) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  final viewerUid = FirebaseAuth.instance.currentUser?.uid;
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  return firestoreService.watchJobById(
    jobId,
    viewerUid: viewerUid,
    isStaffViewer: staff != null,
  );
});

// User Provider
final userByIdProvider = FutureProvider.family<UserModel?, String>((
  ref,
  uid,
) async {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return await firestoreService.getUser(uid);
});

// User Stream Provider (real-time)
final userStreamProvider = StreamProvider.family<UserModel?, String>((
  ref,
  uid,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getUserStream(uid);
});

// All Providers (ustalar)
final allProvidersProvider = StreamProvider<List<UserModel>>((ref) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getAllProviders();
});

// Current staff profile (Cleanza CRM personnel)
final currentStaffProvider = StreamProvider<StaffModel?>((ref) {
  final authState = ref.watch(currentUserProvider);
  return authState.when(
    data: (authUser) {
      if (authUser == null) return Stream.value(null);
      return ref.watch(firestoreServiceProvider).watchStaff(authUser.uid);
    },
    loading: () => const Stream.empty(),
    error: (_, __) => Stream.value(null),
  );
});

// Pending provider applications (staff review)
final pendingProviderApplicationsProvider = StreamProvider<List<UserModel>>((
  ref,
) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getPendingProviderApplications();
});

/// Ustas who signed up but have not picked a category and city yet; they are
/// not "pending" and would otherwise be seen in no usta list.
final unfinishedProviderSignupsProvider = StreamProvider<List<UserModel>>((
  ref,
) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  return ref.watch(firestoreServiceProvider).getUnfinishedProviderSignups();
});

/// Ustas with documents waiting for review (Gelen Kutusu, menu badge, Kontrol
/// Paneli card). Same people the "Usta Belge Onayı" screen lists as pending.
final pendingProviderDocumentsProvider =
    StreamProvider<List<Map<String, dynamic>>>((ref) {
      final staff = ref.watch(currentStaffProvider).valueOrNull;
      if (staff == null ||
          !CrmPermissionGuard.canReviewProviderCapabilities(staff)) {
        return const Stream.empty();
      }
      return ref
          .watch(firestoreServiceProvider)
          .getProvidersWithPendingDocuments();
    });

final providerQuickLeadsProvider = StreamProvider<List<Map<String, dynamic>>>((
  ref,
) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getProviderQuickLeads();
});

final customerQuickLeadsProvider =
    StreamProvider<List<Map<String, dynamic>>>((ref) {
      final staff = ref.watch(currentStaffProvider).valueOrNull;
      if (staff == null || !staff.canAccessCrm) {
        return const Stream.empty();
      }
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getCustomerQuickLeads();
    });

// Admin CRM — canlı iş akışı (personel paneli)
final adminLiveJobsProvider = StreamProvider<List<JobCard>>((ref) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  return ref.watch(firestoreServiceProvider).watchAdminLiveJobs();
});

// Admin CRM — canlı teklifler
final adminLiveOffersProvider = StreamProvider<List<Map<String, dynamic>>>((
  ref,
) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  return ref.watch(firestoreServiceProvider).watchAdminLiveOffers();
});

// Admin CRM — acil işler (personel görünümü)
final adminLiveUrgentJobsProvider = StreamProvider<List<JobCard>>((ref) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  return ref.watch(firestoreServiceProvider).watchAdminLiveUrgentJobs();
});

// Admin CRM — aktif onaylı ustalar (callable; live staff never sandbox-filtered)
final adminLiveProvidersProvider = FutureProvider<List<UserModel>>((ref) async {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return [];
  }
  final rows = await AdminOperationsService().listApprovedProviders(
    environment: CrmStaffEnvironment.environmentFor(staff),
  );
  return rows
      .map(
        (row) => UserModel.fromMap({
          'uid': row['id'] ?? '',
          'email': row['email'] ?? row['maskedEmail'] ?? '',
          'displayName': row['displayName'],
          'userType': 'provider',
          'isProvider': true,
          'providerStatus': row['providerStatus'] ?? 'approved',
          'serviceCity': row['serviceCity'],
          'primaryCategory': row['primaryCategory'],
          'serviceCategories': row['serviceCategories'],
          'isLockedByActiveJob': row['currentlyAssigned'] == true,
          'createdAt': DateTime.now(),
        }),
      )
      .toList();
});

// Providers by Category
final providersByCategoryProvider =
    StreamProvider.family<List<UserModel>, String>((ref, category) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProvidersByCategory(category);
    });

// Job Offers Provider
final jobOffersProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((ref, jobId) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getJobOffers(jobId);
    });

class ProviderJobOfferKey {
  const ProviderJobOfferKey({required this.jobId, required this.providerId});

  final String jobId;
  final String providerId;

  @override
  bool operator ==(Object other) =>
      other is ProviderJobOfferKey &&
      other.jobId == jobId &&
      other.providerId == providerId;

  @override
  int get hashCode => Object.hash(jobId, providerId);
}

/// Provider's own pending offer for a job (reliable button state).
final providerPendingOfferProvider =
    StreamProvider.family<Map<String, dynamic>?, ProviderJobOfferKey>((
      ref,
      key,
    ) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.watchProviderPendingOffer(
        jobId: key.jobId,
        providerId: key.providerId,
      );
    });

// Provider Offers Provider (ustanın verdiği teklifler)
final providerOffersProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((
      ref,
      providerId,
    ) {
      final access = ref.watch(providerDashboardAccessProvider);
      if (shouldSkipProviderDashboardQuery(access, 'providerOffers') ||
          access.userId != providerId) {
        return const Stream.empty();
      }
      logProviderDashboardQueryStarted('providerOffers', providerId);
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderOffers(providerId);
    });

// Categories Provider - loads Firestore catalog only after auth is ready.
final categoriesProvider = StreamProvider<List<Map<String, dynamic>>>((ref) {
  final authUser = ref.watch(currentUserProvider).valueOrNull;
  if (authUser == null) {
    return Stream.value(getDefaultCategories());
  }
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getAllCategories();
});

// Fallback kategoriler (giriş yapmamış ziyaretçi / Provider hata durumu).
// Tek kaynak: FirestoreService.defaultCategories() (15 kategori).
List<Map<String, dynamic>> getDefaultCategories() =>
    FirestoreService.defaultCategories();

// Service types (kategori > iş türü > detay) admin yönetimli
final serviceTypesProvider = StreamProvider<List<Map<String, dynamic>>>((ref) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getServiceTypes();
});

// Legal docs (contract/kvkk/mesafeli/faq)
final legalDocsProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String?>((ref, category) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getLegalDocs(category: category);
    });

// ==================== MESSAGES (MESAJLAŞMA) PROVIDERS ====================

// Chat Messages Provider - İki kullanıcı arasındaki mesajlar
final chatMessagesProvider = StreamProvider.family<List<MessageModel>, String>((
  ref,
  chatId,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getChatMessages(chatId);
});

// User Chats Provider - Kullanıcının tüm sohbetleri
final userChatsProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((ref, userId) {
      if (userId.isEmpty) return const Stream.empty();
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getUserChats(userId);
    });

// Unread Message Count Provider
final unreadMessageCountProvider = StreamProvider.family<int, String>((
  ref,
  userId,
) {
  if (userId.isEmpty) return const Stream.empty();
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getUnreadMessageCount(userId);
});

/// Unread messages per sender: the Mesajlar badge and the dot on each chat.
final unreadMessagesBySenderProvider =
    StreamProvider.family<Map<String, int>, String>((ref, userId) {
      if (userId.isEmpty) return const Stream.empty();
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.watchUnreadMessagesBySender(userId);
    });

// ==================== REVIEWS (YORUMLAR) PROVIDERS ====================

// Provider Reviews Provider - Usta için yorumlar
final providerReviewsProvider =
    StreamProvider.family<List<ReviewModel>, String>((ref, providerId) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderReviews(providerId);
    });

// Job Reviews Provider - Bir işe ait yorum (varsa tek kayıt) — müşterinin
// "Ustayı Değerlendir" butonunu daha önce kullanıp kullanmadığını görmek
// için, bkz. widgets/customer/customer_job_review_section.dart.
final jobReviewsProvider = StreamProvider.family<List<ReviewModel>, String>((
  ref,
  jobId,
) {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getJobReviews(jobId);
});

// Müşterinin daha önce değerlendirdiği işler. Ana sayfadaki değerlendirme
// çağrısı yalnızca henüz yorumlanmamış son tamamlanan işi göstermelidir.
final customerReviewsProvider =
    StreamProvider.family<List<ReviewModel>, String>((ref, customerId) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getCustomerReviews(customerId);
    });

// Provider Average Rating Provider
final providerAverageRatingProvider = FutureProvider.family<double, String>((
  ref,
  providerId,
) async {
  final firestoreService = ref.watch(firestoreServiceProvider);
  return await firestoreService.getProviderAverageRating(providerId);
});

// ==================== PORTFOLIO PROVIDERS ====================

// Provider Portfolio Items
final providerPortfolioProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((
      ref,
      providerId,
    ) {
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderPortfolio(providerId);
    });

// ==================== WITHDRAWAL PROVIDERS ====================

// Provider Withdrawal Requests
final providerWithdrawalRequestsProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((
      ref,
      providerId,
    ) {
      final access = ref.watch(providerDashboardAccessProvider);
      if (shouldSkipProviderDashboardQuery(access, 'providerWithdrawals') ||
          access.userId != providerId) {
        return const Stream.empty();
      }
      logProviderDashboardQueryStarted('providerWithdrawals', providerId);
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderWithdrawalRequests(providerId);
    });

// Provider Released Jobs (per-job earnings/payout cards)
final providerReleasedJobsProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((
      ref,
      providerId,
    ) {
      final access = ref.watch(providerDashboardAccessProvider);
      if (shouldSkipProviderDashboardQuery(access, 'providerReleasedJobs') ||
          access.userId != providerId) {
        return const Stream.empty();
      }
      logProviderDashboardQueryStarted('providerReleasedJobs', providerId);
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderReleasedJobs(providerId);
    });

// Provider Withdrawable Balance
final providerWithdrawableBalanceProvider =
    FutureProvider.family<double, String>((ref, providerId) async {
      final access = ref.watch(providerDashboardAccessProvider);
      if (shouldSkipProviderDashboardQuery(
            access,
            'providerWithdrawableBalance',
          ) ||
          access.userId != providerId) {
        return 0;
      }
      logProviderDashboardQueryStarted(
        'providerWithdrawableBalance',
        providerId,
      );
      final firestoreService = ref.watch(firestoreServiceProvider);
      return firestoreService.getProviderWithdrawableBalance(providerId);
    });

// Provider Lifetime Earnings (gross total, never reduced by withdrawals)
final providerLifetimeEarningsProvider = FutureProvider.family<double, String>((
  ref,
  providerId,
) async {
  final access = ref.watch(providerDashboardAccessProvider);
  if (shouldSkipProviderDashboardQuery(access, 'providerLifetimeEarnings') ||
      access.userId != providerId) {
    return 0;
  }
  logProviderDashboardQueryStarted('providerLifetimeEarnings', providerId);
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getProviderLifetimeEarnings(providerId);
});

// Provider Completed Jobs Count
final providerCompletedJobsCountProvider = FutureProvider.family<int, String>((
  ref,
  providerId,
) async {
  final access = ref.watch(providerDashboardAccessProvider);
  if (shouldSkipProviderDashboardQuery(access, 'providerCompletedJobsCount') ||
      access.userId != providerId) {
    return 0;
  }
  logProviderDashboardQueryStarted('providerCompletedJobsCount', providerId);
  final firestoreService = ref.watch(firestoreServiceProvider);
  return firestoreService.getProviderCompletedJobsCount(providerId);
});

final crmAdminServiceProvider = Provider<CrmAdminService>((ref) {
  return CrmAdminService();
});

final adminAuditServiceProvider = Provider<AdminAuditService>((ref) {
  return AdminAuditService();
});

final crmTasksProvider = StreamProvider<List<CrmTaskModel>>((ref) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  final service = ref.watch(crmAdminServiceProvider);
  if (staff.isAdminRole || staff.permissions.canAssignTasks) {
    return service.watchTasks();
  }
  return service.watchTasks(assignedAgentId: staff.uid);
});

final crmAuditLogsProvider = StreamProvider<List<AdminAuditLogEntry>>((ref) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.isAdminRole) {
    return const Stream.empty();
  }
  return ref.watch(adminAuditServiceProvider).watchRecent(limit: 150);
});

final crmServiceLocationsProvider = StreamProvider<List<ServiceLocationEntry>>((
  ref,
) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.canAccessCrm) {
    return const Stream.empty();
  }
  return ref.watch(crmAdminServiceProvider).watchServiceLocations();
});

final crmStaffDirectoryProvider = StreamProvider<List<StaffModel>>((ref) {
  final staff = ref.watch(currentStaffProvider).valueOrNull;
  if (staff == null || !staff.isAdminRole) {
    return const Stream.empty();
  }
  return ref.watch(crmAdminServiceProvider).watchStaffDirectory();
});

final jobAuditLogsProvider =
    StreamProvider.family<List<AdminAuditLogEntry>, String>((ref, jobId) {
      final staff = ref.watch(currentStaffProvider).valueOrNull;
      if (staff == null || !staff.canAccessCrm) {
        return const Stream.empty();
      }
      return ref
          .watch(adminAuditServiceProvider)
          .watchForEntity(entityType: 'job', entityId: jobId);
    });

final jobTaskLogsProvider =
    StreamProvider.family<List<Map<String, dynamic>>, String>((ref, jobId) {
      final staff = ref.watch(currentStaffProvider).valueOrNull;
      if (staff == null || !staff.canAccessCrm) {
        return const Stream.empty();
      }
      return ref.watch(crmAdminServiceProvider).watchJobTaskLogs(jobId);
    });
