import 'dart:async';

import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'provider_job_detail_screen.dart'; // Detay ekranı
import 'provider_profile_screen.dart'; // Usta Profili
import 'provider_offers_screen.dart'; // Teklifler Sayfası
import 'provider_earnings_screen.dart'; // Kazanç Sayfası
import 'chat_detail_screen.dart'; // Mesaj Detay
import '../features/fixed_prices/fixed_price_reminder_card.dart';
import '../features/products/product_marketplace_models.dart';
import '../features/products/screens/seller_products_screen.dart';
import '../features/products/widgets/provider_sell_promo_card.dart';
import '../features/products/widgets/seller_pending_orders.dart';
import 'teams/provider_ekipler_hub_screen.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/cleanza_quotes/provider_quotes_banner.dart';
import '../features/fixed_prices/provider_fixed_orders_screen.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../core/errors/safe_user_error.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/workspace_legal_activation_gate.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/provider_home_routing.dart';
import '../core/marketplace/provider_permission_resolver.dart';
import '../core/marketplace/usta_tier.dart';
import '../core/services/provider_document_status.dart';
import 'provider_documents_screen.dart';
import 'provider_portfolio_screen.dart';
import 'tax_settings_screen.dart';
import '../services/provider_finance_service.dart';
import '../core/shell/android_app_promo_banner.dart';
import '../core/shell/shell_back_scope.dart';
import '../core/marketplace/provider_job_match_helpers.dart';
import 'provider_service_areas_screen.dart';
import '../core/locality/district_from_location.dart';
import '../core/marketplace/job_list_sorting.dart';
import '../core/marketplace/provider_job_matcher.dart';
import '../core/time/turkish_relative_time.dart';
import '../widgets/provider/job_listing_card.dart';
import '../widgets/provider/nearby_jobs_panel.dart';
import '../widgets/provider/provider_empty_state_card.dart';
import '../widgets/provider/provider_home_guide.dart';
import '../widgets/support/company_facts_card.dart';
import 'provider/provider_schedule_screen.dart';
import 'provider/provider_academy_screen.dart';
import 'provider/provider_leaderboard_screen.dart';
import '../widgets/assistant/cleanza_assistant_launcher.dart';
import '../widgets/assistant/cleanza_assistant_role.dart';
import '../widgets/provider/provider_permission_grid.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/auth/dashboard_access.dart';
import '../core/routing/staff_routing.dart';
import '../core/roles/cleanza_roles.dart';
import '../services/provider_trust_service.dart';
import '../widgets/notification_bell_button.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import '../services/academy_service.dart';

/// Usta açık iş listesi — provider filtreli canlı feed.
///
/// Görünürlük kuralları: [CLEANZA_CORE_SPEC.md](../../CLEANZA_CORE_SPEC.md)
/// — Bölüm 3, AT-02, AT-03, AT-08.
class ProviderHomeScreen extends ConsumerStatefulWidget {
  const ProviderHomeScreen({super.key, this.emphasizeBadged = false});

  final bool emphasizeBadged;

  @override
  ConsumerState<ProviderHomeScreen> createState() => _ProviderHomeScreenState();
}

class _ProviderHomeScreenState extends ConsumerState<ProviderHomeScreen>
    with WorkspaceLegalGateMixin {
  int _selectedIndex = 0; // Alt menü kontrolü
  String _selectedFilter = "Tümü";
  static const _nearbyFilter = 'Yakınımdaki İşler';
  // Where the phone is, kept only while this page is open.
  NearbyDistricts? _nearby;

  static Color get _panelBg => AppTheme.backgroundOlive;
  static Color get _cardBg => AppTheme.surfaceOlive;
  static const double _maxContentWidth = 1100;

  final _trustService = ProviderTrustService();
  bool _trustProfileScheduled = false;
  bool _jobAcceptanceSuspended = false;
  // Kapatma durumu oturum içi (kalıcı değil) — her girişte tekrar gösterilir.
  bool _documentReminderDismissed = false;

  final _academyService = AcademyService();
  // null = henüz bilinmiyor (rozet gösterme); true = zorunlu eğitim eksik.
  bool? _academyMandatoryMissing;

  final _financeService = ProviderFinanceService();
  // null = henüz yüklenmedi (checklist maddesi "eksik" gösterilir, veri
  // gelince günceller) — vergi/IBAN bilgisi providerFinancePrivate'ta,
  // UserModel'da değil, bu yüzden diğer checklist maddeleri gibi senkron
  // hesaplanamıyor (2026-10-12: bu madde "Profilini tamamla" listesinde hiç
  // yoktu — ustalar vergi/IBAN'ı tamamlamadan ödeme alamıyor ama bunu
  // görmüyorlardı).
  ProviderFinanceProfile? _financeProfile;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      StaffRouteGuard.redirectIfActiveStaff(
        context,
        ref,
        source: 'ProviderHomeScreen',
      );
      unawaited(
        checkWorkspaceLegalGate(
          ref: ref,
          actionKey: LegalProtectedAction.providerWorkspaceActivate,
          workspace: 'provider',
          personaRole: 'provider',
        ),
      );
      unawaited(_loadAcademyBadgeState());
      unawaited(_loadFinanceProfileState());
    });
  }

  /// Checklist maddesi için: profil kaydedilmiş VE ödeme alabilir durumda mı.
  /// Sessizce yok sayar — madde "eksik" görünür kalır, akışı engellemez.
  Future<void> _loadFinanceProfileState() async {
    try {
      final profile = await _financeService.loadMaskedProfile();
      if (!mounted) return;
      setState(() => _financeProfile = profile);
    } catch (_) {
      // Checklist ipucu — sessizce yok say.
    }
  }

  /// Teklif vermeden önce ustanın zorunlu Akademi eğitimini bitirip
  /// bitirmediğini rozet olarak gösterebilmek için sessizce kontrol eder.
  /// Sadece bir ipucu rozetidir — hata durumunda rozet gizli kalır, akışı
  /// engellemez.
  Future<void> _loadAcademyBadgeState() async {
    try {
      final profile = ref.read(providerDashboardAccessProvider).profile;
      final superTestRunId = (profile?.activeSuperTestRunId ?? '').trim();
      final String environment;
      final String? testRunId;
      if (superTestRunId.isNotEmpty) {
        environment = 'sandbox';
        testRunId = superTestRunId;
      } else if (profile?.isTestData == true) {
        environment = 'sandbox';
        final ownRunId = (profile?.testRunId ?? '').trim();
        testRunId = ownRunId.isEmpty ? null : ownRunId;
      } else {
        environment = 'live';
        testRunId = null;
      }
      final status = await _academyService.getProviderAcademyStatus(
        environment: environment,
        testRunId: testRunId,
      );
      final summary = Map<String, dynamic>.from(
        status['summary'] as Map? ?? const {},
      );
      if (!mounted) return;
      setState(() {
        _academyMandatoryMissing =
            summary['catalogConfigured'] == true &&
            summary['allMandatoryCompleted'] != true;
      });
    } catch (_) {
      // Rozet ipucu — sessizce yok say, akışı engelleme.
    }
  }

  String _getTimeAgo(DateTime dateTime) => TurkishRelativeTime.format(dateTime);

  // Filtreleme mantığı (Firebase'den gelen veriler için)
  List<JobCard> _applyUiFilter(List<JobCard> jobs) {
    if (_selectedFilter == "Tümü") {
      return jobs;
    } else if (_selectedFilter == "Bugün") {
      return jobs.where((job) {
        final date = job.preferredDateType?.toLowerCase();
        return date == 'today' ||
            date == 'bugun' ||
            job.urgency == JobUrgency.bugun ||
            job.urgency == JobUrgency.hemen;
      }).toList();
    } else if (_selectedFilter == "Acil") {
      return jobs
          .where((job) => job.isUrgent || job.urgency == JobUrgency.hemen)
          .toList();
    } else if (_selectedFilter == _nearbyFilter) {
      final nearby = _nearby;
      if (nearby != null) return NearbyJobsPanel.sortByDistance(jobs, nearby);
      return jobs;
    }
    return jobs;
  }

  /// Every open job in the usta's city (so the feed is never empty); jobs in
  /// the usta's own category/area are flagged in `ownAreaIds` and listed first.
  ({List<JobCard> jobs, Set<String> ownAreaIds}) _visibleJobsForProvider(
    List<JobCard> rawJobs,
    UserModel? provider,
  ) {
    final feed = ProviderJobMatcher.filterBrowsableJobs(
      provider: provider,
      rawJobs: rawJobs,
    );
    final filtered = _applyUiFilter(feed.jobs);
    final sorted = _selectedFilter == 'Acil'
        ? JobListSorting.sortUrgentThenNewest(filtered)
        : _selectedFilter == _nearbyFilter && _nearby != null
        ? filtered
        : JobListSorting.sortNewestFirst(filtered);
    // Own-area jobs first (stable), then the rest - each group keeps its order.
    final own = [
      for (final job in sorted)
        if (feed.ownAreaJobIds.contains(job.id)) job,
    ];
    final others = [
      for (final job in sorted)
        if (!feed.ownAreaJobIds.contains(job.id)) job,
    ];
    return (jobs: [...own, ...others], ownAreaIds: feed.ownAreaJobIds);
  }

  // --- NAVBAR TIKLAMA FONKSİYONU ---
  void _onItemTapped(int index) {
    setState(() {
      _selectedIndex = index;
    });
  }

  /// Real suspension status — [UserModel.isBadged] is a static profile flag
  /// that never reflects a later trust-review suspension
  /// (`provider_trust_profiles/{uid}.operationalRestrictions.suspendJobAcceptance`).
  /// `getProviderTrustProfile` allows self-lookup (providerId defaults to the
  /// caller's own uid, no staff permission required) — see
  /// `provider_trust_system.ts:getProviderTrustProfileHandler`.
  Future<void> _loadTrustProfile(String uid) async {
    try {
      final result = await _trustService.getProviderTrustProfile(
        providerId: uid,
      );
      final profile = result['profile'] as Map<String, dynamic>?;
      final restrictions =
          profile?['operationalRestrictions'] as Map<String, dynamic>?;
      final suspended = restrictions?['suspendJobAcceptance'] == true;
      if (!mounted) return;
      setState(() => _jobAcceptanceSuspended = suspended);
    } catch (e, st) {
      debugPrint('[ProviderHomeScreen] trust profile fetch failed: $e\n$st');
    }
  }

  @override
  Widget build(BuildContext context) {
    final access = ref.watch(providerDashboardAccessProvider);
    final routeState = ref.watch(providerHomeRouteProvider);
    final userModel = access.profile;

    if (userModel != null && !_trustProfileScheduled) {
      _trustProfileScheduled = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        unawaited(_loadTrustProfile(userModel.uid));
      });
    }

    // A registered-but-unapproved usta now gets the real usta shell (alt sekmeler:
    // İlanlar / Onay / Profil). The "Onay" tab disappears on its own once the
    // account is approved (shouldShowProviderPendingScreen turns false).
    final pending =
        userModel != null && userModel.shouldShowProviderPendingScreen;
    // 7 = Ürünlerim (ürün + montaj satıcılığı; yalnız onaylı usta).
    final navIndexes = pending ? const [0, 6, 5] : const [0, 1, 2, 3, 4, 7, 5];
    if (!navIndexes.contains(_selectedIndex)) _selectedIndex = 0;

    if (routeState.decision == ProviderHomeRouteDecision.loading) {
      return Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        body: Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
      );
    }

    if (routeState.decision == ProviderHomeRouteDecision.missingActiveJob) {
      return Scaffold(
        backgroundColor: _panelBg,
        appBar: const CleanzaWorkspaceAppBar(
          workspace: WorkspaceKind.provider,
          title: 'Aktif İş',
          showBack: false,
        ),
        body: Column(
          children: [
            ProviderHomeRoutingDebugPanel(routeState: routeState),
            Expanded(
              child: Center(
                child: Padding(
                  padding: EdgeInsets.all(24.w),
                  child: Text(
                    'Aktif iş kaydı bulunamadı. Lütfen destek ile iletişime geçin.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppTheme.textCream, fontSize: 16),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    }

    if (routeState.decision == ProviderHomeRouteDecision.activeJob &&
        routeState.activeJobId != null) {
      return ProviderJobDetailScreen(
        jobId: routeState.activeJobId!,
        activeJobMode: true,
      );
    }

    final unreadCount = access.canRunQueries
        ? ref.watch(unreadMessageCountProvider(access.userId!)).value ?? 0
        : 0;

    final tabs = Scaffold(
      backgroundColor: _panelBg,
      appBar: CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: _tabTitle(_selectedIndex),
        showBack: false,
        onHome: () => setState(() => _selectedIndex = 0),
        onOpenAccount: () => setState(() => _selectedIndex = 5),
        actions: [
          IconButton(
            tooltip: 'Cleanza Ligi',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const ProviderLeaderboardScreen(),
                ),
              );
            },
            icon: const Icon(Icons.emoji_events_outlined),
          ),
          IconButton(
            tooltip: _academyMandatoryMissing == true
                ? 'Cleanza Akademi — zorunlu eğitim tamamlanmadı'
                : 'Cleanza Akademi',
            onPressed: () async {
              await Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const ProviderAcademyScreen(),
                ),
              );
              unawaited(_loadAcademyBadgeState());
            },
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(Icons.school_outlined),
                if (_academyMandatoryMissing == true)
                  Positioned(
                    right: -2,
                    top: -2,
                    child: Container(
                      width: 10,
                      height: 10,
                      decoration: const BoxDecoration(
                        color: Colors.redAccent,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Müsaitlik',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => const ProviderScheduleScreen(),
                ),
              );
            },
            icon: const Icon(Icons.calendar_month_outlined),
          ),
          const NotificationBellButton(),
        ],
      ),
      body: CleanzaAssistantOverlay(
        role: CleanzaAssistantRole.provider,
        child: ProviderDashboardGate(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const AndroidAppPromoBanner(
                message:
                    "Yeni işlerden anında haberdar olmak için Cleanza Usta'yı Android'e indir.",
              ),
              if (_showDocumentReminderBanner(userModel))
                _documentReminderBanner(userModel!),
              if (_showBadgedBanner(userModel))
                _badgedProviderBanner(UstaTier.fromId(userModel?.ustaTier)),
              if (_showSuspendedBanner(userModel)) _suspendedProviderBanner(),
              Expanded(child: _buildBody(ref, userModel)),
            ],
          ),
        ),
      ),

      // ALT MENÜ
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: _cardBg,
          border: Border(
            top: BorderSide(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.25),
            ),
          ),
        ),
        child: BottomNavigationBar(
          backgroundColor: _cardBg,
          currentIndex: navIndexes.indexOf(_selectedIndex),
          onTap: (i) => _onItemTapped(navIndexes[i]),
          selectedItemColor: AppTheme.accentMustard,
          unselectedItemColor: AppTheme.secondaryGrey,
          type: BottomNavigationBarType.fixed,
          selectedLabelStyle: const TextStyle(
            fontWeight: FontWeight.bold,
            fontSize: 11,
          ),
          unselectedLabelStyle: const TextStyle(fontSize: 11),
          items: _navItems(navIndexes, [
            const BottomNavigationBarItem(
              icon: Icon(Icons.list_alt),
              label: "İlanlar",
            ),
            const BottomNavigationBarItem(
              icon: Icon(Icons.groups_outlined),
              label: "Ekipler",
            ),
            const BottomNavigationBarItem(
              icon: Icon(Icons.check_circle_outline),
              label: "Teklifler",
            ),

            // Mesajlar (Rozetli)
            BottomNavigationBarItem(
              icon: unreadCount > 0
                  ? Badge(
                      label: Text('$unreadCount'),
                      backgroundColor: Colors.red,
                      child: const Icon(Icons.chat_bubble_outline),
                    )
                  : const Icon(Icons.chat_bubble_outline),
              activeIcon: unreadCount > 0
                  ? Badge(
                      label: Text('$unreadCount'),
                      backgroundColor: Colors.red,
                      child: const Icon(Icons.chat_bubble),
                    )
                  : const Icon(Icons.chat_bubble),
              label: "Mesajlar",
            ),

            const BottomNavigationBarItem(
              icon: Icon(Icons.account_balance_wallet_outlined),
              label: "Kazanç",
            ),
            const BottomNavigationBarItem(
              icon: Icon(Icons.person_outline),
              label: "Profil",
            ),
          ]),
        ),
      ),
    );
    // Bottom tabs are state, not routes: system back returns to the tab
    // opened before this one, then to İlanlar.
    return ShellBackScope<int>(
      current: _selectedIndex,
      home: 0,
      onSelect: _onItemTapped,
      child: tabs,
    );
  }

  /// Bottom-nav entries for the given tab indexes. [all] is the approved usta's
  /// six tabs (0-5); index 6 is the "Onay" tab shown only while the application
  /// is pending.
  List<BottomNavigationBarItem> _navItems(
    List<int> indexes,
    List<BottomNavigationBarItem> all,
  ) {
    return [
      for (final i in indexes)
        if (i == 6)
          const BottomNavigationBarItem(
            icon: Icon(Icons.hourglass_top_rounded),
            label: 'Onay',
          )
        else if (i == 7)
          const BottomNavigationBarItem(
            icon: SellerPendingOrdersBadge(child: Icon(Icons.storefront_outlined)),
            activeIcon: SellerPendingOrdersBadge(child: Icon(Icons.storefront)),
            label: 'Ürünlerim',
          )
        else
          all[i],
    ];
  }

  // --- SAYFA YÖNETİCİSİ ---
  Widget _buildBody(WidgetRef ref, UserModel? user) {
    switch (_selectedIndex) {
      case 0:
        return _buildJobFeed(ref); // İlanlar
      case 1:
        return const ProviderEkiplerHubScreen(embedded: true);
      case 2:
        return const ProviderOffersScreen(); // Teklifler
      case 3:
        return _buildMessagesScreen(); // Mesajlar
      case 4:
        return const ProviderEarningsScreen(); // Kazanç
      case 5:
        return const ProviderProfileScreen(); // Profil
      case 7:
        return const SellerProductsScreen(embedded: true); // Ürünlerim
      case 6:
        return user == null
            ? _buildJobFeed(ref)
            : _buildApprovalTab(
                context,
                user,
              ); // Onay (yalnızca onay beklerken)
      default:
        return _buildJobFeed(ref);
    }
  }

  // --- 1. İLANLAR SAYFASI ---
  Widget _buildJobFeed(WidgetRef ref) {
    final access = ref.watch(providerDashboardAccessProvider);
    final provider = access.profile;
    if (ProviderHomeRouting.shouldBlockOpenJobs(provider)) {
      return Center(
        child: Padding(
          padding: EdgeInsets.all(24.w),
          child: Text(
            'Aktif işiniz var. Diğer ilanlar kilit süresince gizlendi.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
          ),
        ),
      );
    }
    if (provider != null && provider.shouldShowProviderPendingScreen) {
      return _buildPendingJobFeed(ref, provider);
    }
    final pendingJobsAsync = ref.watch(pendingJobsProvider);

    if (access.isLoading) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: AppTheme.accentMustard),
            SizedBox(height: 16),
            Text(
              'Yetkiler kontrol ediliyor...',
              style: TextStyle(color: AppTheme.textCream),
            ),
          ],
        ),
      );
    }

    return pendingJobsAsync.when(
      data: (rawJobs) {
        final visible = _visibleJobsForProvider(rawJobs, provider);
        final visibleJobs = visible.jobs;
        final ownAreaIds = visible.ownAreaIds;
        ProviderJobMatcher.logFeedDiagnostics(
          provider: provider,
          rawJobs: rawJobs,
          visibleJobs: visibleJobs,
        );

        return CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: _maxContentWidth),
                  // Sabit ölçüler: `.sp/.w/.h` ekran genişliğiyle çarpıldığı için
                  // (375 tasarım genişliği) geniş tarayıcıda bu başlık ve
                  // filtreler ~5 kat büyüyordu. Altındaki ilan kartları da sabit
                  // ölçü kullanır.
                  // Tam genişlik: yoksa sütun en uzun satır kadar daralıp ortaya
                  // gelir, başlık alttaki kartla aynı hizada durmaz.
                  child: Container(
                    key: const Key('provider_feed_header'),
                    width: double.infinity,
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Cleanza'nın fiyat istediği işler her şeyden önce.
                        if (provider != null)
                          ProviderQuotesBanner(uid: provider.uid),
                        if (provider != null && provider.isApprovedProvider)
                          const ProviderFixedOrdersBanner(),
                        if (provider != null && provider.isApprovedProvider)
                          FixedPriceReminderCard(uid: provider.uid),
                        // Eğitim videosu + neden güvenilir + iş nasıl ilerler.
                        ProviderHomeGuide(
                          isApprovedProvider:
                              provider?.isApprovedProvider ?? false,
                        ),
                        const SizedBox(height: 16),
                        // Hiç ürünü olmayan onaylı ustaya Ürünlerim daveti.
                        if (provider != null)
                          ProviderSellPromoCard(
                            uid: provider.uid,
                            isApprovedProvider: provider.isApprovedProvider,
                          ),
                        Text(
                          'Yeni teklifler',
                          style: TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 13,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Sıradaki işler',
                          key: const Key('provider_feed_title'),
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w700,
                            fontSize: 18,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Şehrindeki tüm işleri görebilirsin. Turuncu '
                          'işaretliler senin alanında; yalnızca onlara teklif verebilirsin.',
                          style: TextStyle(
                            color: AppTheme.secondaryGrey,
                            fontSize: 12,
                            height: 1.35,
                          ),
                        ),
                        if (provider != null &&
                            !ProviderJobMatcher.hasServiceAreaConfigured(
                              provider,
                            )) ...[
                          const SizedBox(height: 8),
                          ProviderEmptyStateCard(
                            message:
                                'Hizmet bölgen tanımlı değil. İlan eşleşmesi için profilden il/ilçe bilgini güncelle.',
                            devHints: ProviderJobMatcher.devEmptyStateHints(
                              provider: provider,
                              rawJobs: rawJobs,
                            ),
                          ),
                        ],
                        const SizedBox(height: 10),
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              _filterChip('Tümü'),
                              _filterChip('Bugün'),
                              _filterChip('Acil'),
                              _filterChip(_nearbyFilter),
                            ],
                          ),
                        ),
                        if (provider != null)
                          NearbyJobsPanel(
                            provider: provider,
                            searching: _selectedFilter == _nearbyFilter,
                            onLocated: (nearby) =>
                                setState(() => _nearby = nearby),
                            openTravelCity: () async => ref
                                .read(firestoreServiceProvider)
                                .openProviderTravelCity(
                                  await DistrictFromLocation.position(),
                                ),
                            closeTravelCity: () => ref
                                .read(firestoreServiceProvider)
                                .closeProviderTravelCity(),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            if (visibleJobs.isEmpty)
              SliverFillRemaining(
                hasScrollBody: false,
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      maxWidth: _maxContentWidth,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: ProviderEmptyStateCard(
                        message: ProviderJobMatcher.emptyStateMessage(
                          provider: provider,
                          rawJobs: rawJobs,
                        ),
                        devHints: ProviderJobMatcher.devEmptyStateHints(
                          provider: provider,
                          rawJobs: rawJobs,
                        ),
                      ),
                    ),
                  ),
                ),
              )
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                sliver: SliverList(
                  delegate: SliverChildBuilderDelegate((context, index) {
                    final job = visibleJobs[index];
                    return JobListingCard(
                      job: job,
                      viewerUid: provider?.uid,
                      timeAgo: _getTimeAgo(job.createdAt),
                      ownArea: ownAreaIds.contains(job.id),
                      distanceLabel: _selectedFilter == _nearbyFilter
                          ? NearbyJobsPanel.distanceLabel(job, _nearby)
                          : null,
                      onOpenDetail: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              ProviderJobDetailScreen(jobId: job.id),
                        ),
                      ),
                      onOfferTap: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              ProviderJobDetailScreen(jobId: job.id),
                        ),
                      ),
                    );
                  }, childCount: visibleJobs.length),
                ),
              ),
            // Sayfanın en altı: Cleanza'yı işleten şirketin bilgileri.
            SliverToBoxAdapter(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(
                    maxWidth: _maxContentWidth,
                  ),
                  child: const Padding(
                    padding: EdgeInsets.fromLTRB(20, 4, 20, 24),
                    child: CompanyFactsCard(),
                  ),
                ),
              ),
            ),
          ],
        );
      },
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (err, _) {
        final message = err.toString().contains('permission-denied')
            ? 'Veriler yükleniyor, lütfen bekleyin...'
            : 'İlanlar yüklenemedi. Firestore indeks veya bağlantı sorunu olabilir.';
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: ProviderEmptyStateCard(
              message: message,
              devHints: [err.toString()],
            ),
          ),
        );
      },
    );
  }

  // --- 2. MESAJLAR SAYFASI (Firestore'dan çekiliyor) ---
  Widget _buildMessagesScreen() {
    final access = ref.watch(providerDashboardAccessProvider);
    if (access.isLoading) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: AppTheme.accentMustard),
            SizedBox(height: 16),
            Text(
              'Yetkiler kontrol ediliyor...',
              style: TextStyle(color: AppTheme.textCream),
            ),
          ],
        ),
      );
    }

    if (!access.canRunQueries) {
      return Center(
        child: Text(
          'Bu alanı görüntüleme yetkiniz yok.',
          style: TextStyle(color: AppTheme.textCream),
        ),
      );
    }

    final chatsAsync = ref.watch(userChatsProvider(access.userId!));

    return chatsAsync.when(
      data: (rawChats) {
        // 'Call Center' mesajlarını gizle
        final chats = rawChats.where((chat) {
          final name = chat['otherUserName'] as String? ?? '';
          return !name.toLowerCase().contains('call center');
        }).toList();

        if (chats.isEmpty) {
          return Center(
            child: Padding(
              padding: EdgeInsets.all(40.w),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.chat_bubble_outline,
                    size: 60,
                    color: AppTheme.secondaryGrey,
                  ),
                  SizedBox(height: 16),
                  Text(
                    "Henüz mesaj yok",
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 16,
                    ),
                  ),
                  SizedBox(height: 8),
                  Text(
                    "Mesajlarınız burada görünecek",
                    style: TextStyle(
                      color: AppTheme.secondaryGrey,
                      fontSize: 12,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          );
        }

        return ListView.builder(
          padding: EdgeInsets.all(16.w),
          itemCount: chats.length,
          itemBuilder: (context, index) {
            final chat = chats[index];
            final otherUserId = chat['otherUserId'] as String?;
            final otherUserName = chat['otherUserName'] as String? ?? 'İsimsiz';
            final lastMessage = chat['lastMessage'] as String? ?? '';
            final lastMessageTime = chat['lastMessageTime'] as Timestamp?;
            final unreadCount = chat['unreadCount'] as int? ?? 0;

            String timeText = '';
            if (lastMessageTime != null) {
              timeText = TurkishRelativeTime.format(lastMessageTime.toDate());
            }

            return ListTile(
              leading: CircleAvatar(
                backgroundColor: Colors.grey[200],
                child: Text(
                  otherUserName.isNotEmpty
                      ? otherUserName[0].toUpperCase()
                      : '?',
                  style: const TextStyle(
                    fontWeight: FontWeight.bold,
                    color: Colors.black,
                  ),
                ),
              ),
              title: Text(
                otherUserName,
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              subtitle: Text(
                lastMessage,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              trailing: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    timeText,
                    style: TextStyle(
                      fontSize: 12,
                      color: AppTheme.secondaryGrey,
                    ),
                  ),
                  if (unreadCount > 0)
                    Container(
                      margin: const EdgeInsets.only(top: 4),
                      padding: EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: const BoxDecoration(
                        color: Colors.red,
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        unreadCount > 9 ? '9+' : unreadCount.toString(),
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 10,
                        ),
                      ),
                    ),
                ],
              ),
              onTap: () {
                if (otherUserId != null) {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) =>
                          ChatDetailScreen(receiverId: otherUserId),
                    ),
                  );
                }
              },
            );
          },
        );
      },
      loading: () =>
          Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
      error: (err, stack) => Center(
        child: Padding(
          padding: EdgeInsets.all(40.w),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                Icons.error_outline,
                size: 60,
                color: AppTheme.accentMustard,
              ),
              SizedBox(height: 16.h),
              Text(
                'Mesajlar yüklenemedi',
                style: TextStyle(color: AppTheme.textCream, fontSize: 16),
              ),
              SizedBox(height: 8.h),
              Text(
                SafeUserError.messageFor(err),
                style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }

  bool _isBadgedProvider(UserModel? user) {
    if (widget.emphasizeBadged) return true;
    if (user == null) return false;
    if (UserModel.parseBool(user.isBadged) == true) return true;
    return user.resolvedProviderRoleKey == CleanzaRoles.providerBadged;
  }

  bool _showDocumentReminderBanner(UserModel? user) {
    if (user == null || _documentReminderDismissed) return false;
    return computeProviderDocumentStatus(user).hasAnyMissingDocuments;
  }

  Widget _documentReminderBanner(UserModel user) {
    final status = computeProviderDocumentStatus(user);
    final missingLabels = [
      ...status.missingGeneralDocuments.map(ProviderDocumentType.label),
      for (final entry in status.missingCategoryDocuments.entries)
        ...entry.value.map(ProviderDocumentType.label),
    ];
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: AppTheme.accentMustard.withValues(alpha: 0.18),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.badge_outlined, color: AppTheme.accentMustard, size: 20),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Gerekli belgeleriniz şunlardır, '
                  'lütfen tamamlayınız:',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w600,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  missingLabels.join(', '),
                  style: TextStyle(color: AppTheme.textCream, fontSize: 12),
                ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    style: TextButton.styleFrom(
                      padding: EdgeInsets.zero,
                      minimumSize: const Size(0, 32),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    onPressed: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const ProviderDocumentsScreen(),
                        ),
                      );
                    },
                    child: const Text('Belgelerim'),
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            icon: Icon(Icons.close, color: AppTheme.textCream, size: 18),
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(),
            onPressed: () => setState(() => _documentReminderDismissed = true),
          ),
        ],
      ),
    );
  }

  bool _showBadgedBanner(UserModel? user) =>
      user != null &&
      UstaTier.fromId(user.ustaTier) != UstaTier.usta &&
      !_jobAcceptanceSuspended;

  bool _showSuspendedBanner(UserModel? user) =>
      _isBadgedProvider(user) && _jobAcceptanceSuspended;

  Widget _badgedProviderBanner(UstaTier tier) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: AppTheme.accentMustard.withValues(alpha: 0.18),
      child: Row(
        children: [
          Icon(Icons.verified, color: AppTheme.accentMustard, size: 20),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              '${tier.badge}: müşteriler rozetinizi görüyor',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _suspendedProviderBanner() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: Colors.redAccent.withValues(alpha: 0.18),
      child: Row(
        children: [
          Icon(Icons.pause_circle_outline, color: Colors.redAccent, size: 20),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Rozetiniz askıya alındı — yeni iş kabulü geçici olarak durduruldu',
              style: TextStyle(
                color: AppTheme.textCream,
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _tabTitle(int index) {
    switch (index) {
      case 0:
        return 'İlanlar';
      case 1:
        return 'Ekipler';
      case 2:
        return 'Tekliflerim';
      case 3:
        return 'Mesajlar';
      case 4:
        return 'Kazanç';
      case 5:
        return 'Profil';
      case 6:
        return 'Onay';
      case 7:
        return 'Ürünlerim';
      default:
        return 'Usta Paneli';
    }
  }

  Widget _filterChip(String label) {
    final isSelected = _selectedFilter == label;
    return GestureDetector(
      onTap: () => setState(() => _selectedFilter = label),
      child: Container(
        margin: const EdgeInsets.only(right: 8),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppTheme.accentMustard : _cardBg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected
                ? AppTheme.accentMustard
                : AppTheme.secondaryGrey.withValues(alpha: 0.35),
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            color: isSelected ? Colors.white : AppTheme.secondaryGrey,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }

  /// "Onay" tab: application status, profile checklist and documents. Shown only
  /// while the application is pending (bottom nav entry 6).
  Widget _buildApprovalTab(BuildContext context, UserModel userModel) {
    final colorScheme = Theme.of(context).colorScheme;
    final statusLabel = userModel.providerStatus == 'pending_review'
        ? 'Ön incelemede'
        : 'Onay bekleniyor';

    return ColoredBox(
      color: colorScheme.background,
      child: SingleChildScrollView(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(20.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppTheme.accentMustard.withOpacity(0.45),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        Icons.hourglass_top_rounded,
                        color: AppTheme.accentMustard,
                        size: 28.sp,
                      ),
                      SizedBox(width: 10.w),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              statusLabel,
                              style: TextStyle(
                                color: AppTheme.accentMustard,
                                fontWeight: FontWeight.bold,
                                fontSize: 18.sp,
                              ),
                            ),
                            SizedBox(height: 6.h),
                            _buildTierBadge(userModel, compact: true),
                          ],
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 14.h),
                  Text(
                    'Başvurun ön incelemeye alındı. Cleanza yetkilisi belge, referans ve hizmet kalitesi kontrolünden sonra hesabını onaylar.',
                    style: TextStyle(
                      color: colorScheme.onBackground.withOpacity(0.9),
                      fontSize: 14.sp,
                      height: 1.5,
                    ),
                  ),
                  SizedBox(height: 12.h),
                  Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(12.w),
                    decoration: BoxDecoration(
                      color: Colors.red.withOpacity(0.1),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: Colors.red.withOpacity(0.35)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.block,
                          color: Colors.red.shade300,
                          size: 20.sp,
                        ),
                        SizedBox(width: 8.w),
                        Expanded(
                          child: Text(
                            'Yetkili onayı olmadan teklif veremezsin.',
                            style: TextStyle(
                              color: Colors.red.shade200,
                              fontSize: 13.sp,
                              fontWeight: FontWeight.w600,
                              height: 1.4,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            SizedBox(height: 20.h),
            _buildPermissionsPanel(userModel, pending: true),
            SizedBox(height: 20.h),
            _buildProfileChecklist(context, userModel),
            SizedBox(height: 24.h),
            Text(
              'Onay sürecinde',
              style: TextStyle(
                color: colorScheme.onBackground,
                fontWeight: FontWeight.bold,
                fontSize: 16.sp,
              ),
            ),
            SizedBox(height: 12.h),
            _pendingInfoRow(
              Icons.work_off_outlined,
              'İlanları görebilirsin ama teklif vermek için onay gerekir.',
            ),
            _pendingInfoRow(
              Icons.verified_user_outlined,
              'Yetkili görüşmesi, belge ve referans kontrolü tamamlanacak.',
            ),
            _pendingInfoRow(
              Icons.notifications_active_outlined,
              'Onaylandığında bildirim alacaksın.',
            ),
            _pendingInfoRow(
              Icons.storefront_outlined,
              ProductMarketplace.pendingSellerNote,
            ),
            if (userModel.primaryCategory != null ||
                userModel.profession != null) ...[
              SizedBox(height: 24.h),
              Text(
                'Başvuru özeti',
                style: TextStyle(
                  color: colorScheme.onBackground,
                  fontWeight: FontWeight.bold,
                  fontSize: 16.sp,
                ),
              ),
              SizedBox(height: 8.h),
              Text(
                'Ana uzmanlık: ${userModel.primaryCategory ?? userModel.profession}',
                style: TextStyle(
                  color: colorScheme.onSurface.withOpacity(0.85),
                  fontSize: 14.sp,
                ),
              ),
              if (userModel.serviceCategories != null &&
                  userModel.serviceCategories!.length > 1)
                Text(
                  'Ek uzmanlıklar: ${userModel.serviceCategories!.where((c) => c != (userModel.primaryCategory ?? userModel.profession)).join(', ')}',
                  style: TextStyle(
                    color: colorScheme.onSurface.withOpacity(0.85),
                    fontSize: 14.sp,
                  ),
                ),
              if (userModel.serviceCity != null)
                Text(
                  'Hizmet ili: ${userModel.serviceCity}',
                  style: TextStyle(
                    color: colorScheme.onSurface.withOpacity(0.85),
                    fontSize: 14.sp,
                  ),
                ),
              if (userModel.serviceDistricts != null &&
                  userModel.serviceDistricts!.isNotEmpty)
                Text(
                  'Hizmet ilçeleri: ${userModel.serviceDistricts!.join(', ')}',
                  style: TextStyle(
                    color: colorScheme.onSurface.withOpacity(0.85),
                    fontSize: 14.sp,
                  ),
                ),
            ],
            SizedBox(height: 24.h),
            _buildPendingDocumentsCard(context, userModel),
            SizedBox(height: 20.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => AppModeNavigation.openCustomerMode(
                  context,
                  ref,
                  user: userModel,
                ),
                icon: const Icon(Icons.home_outlined),
                label: const Text('Müşteri olarak devam et'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(
                    color: AppTheme.accentMustard.withValues(alpha: 0.6),
                  ),
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                ),
              ),
            ),
            SizedBox(height: 12.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => AuthSessionService.confirmSignOut(
                  context: context,
                  ref: ref,
                ),
                icon: const Icon(Icons.logout),
                label: const Text('Çıkış Yap'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.textCream,
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _pendingInfoRow(IconData icon, String text) {
    return Padding(
      padding: EdgeInsets.only(bottom: 10.h),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: AppTheme.secondaryGrey, size: 20.sp),
          SizedBox(width: 10.w),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: Theme.of(
                  context,
                ).colorScheme.onSurface.withOpacity(0.85),
                fontSize: 14.sp,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// İlanlar tab for a registered-but-unapproved usta: every open job in their
  /// city (so the app visibly "has work"), own-category/area jobs starred in
  /// orange, bidding locked until approval (enforced server-side as well).
  Widget _buildPendingJobFeed(WidgetRef ref, UserModel user) {
    final jobsAsync = ref.watch(pendingJobsProvider);
    bool isOwn(JobCard job) =>
        ProviderJobMatchHelpers.doesProviderServeCategory(user, job) &&
        ProviderJobMatchHelpers.doesProviderCoverJob(user, job);

    return jobsAsync.when(
      data: (rawJobs) {
        final jobs = ProviderJobMatcher.previewJobsForPendingProvider(
          provider: user,
          rawJobs: rawJobs,
        );
        final ordered = [
          for (final job in jobs)
            if (isOwn(job)) job,
          for (final job in jobs)
            if (!isOwn(job)) job,
        ];
        final ownCount = jobs.where(isOwn).length;
        return CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: _maxContentWidth),
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(16.w, 12.h, 16.w, 8.h),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        InkWell(
                          onTap: () => setState(() => _selectedIndex = 6),
                          borderRadius: BorderRadius.circular(12),
                          child: Container(
                            width: double.infinity,
                            padding: EdgeInsets.all(12.w),
                            decoration: BoxDecoration(
                              color: AppTheme.accentMustard.withOpacity(0.12),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppTheme.accentMustard.withOpacity(0.45),
                              ),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  Icons.hourglass_top_rounded,
                                  color: AppTheme.accentMustard,
                                  size: 22.sp,
                                ),
                                SizedBox(width: 10.w),
                                Expanded(
                                  child: Text(
                                    'Başvurun inceleniyor. Onaylanınca teklif '
                                    'verebilirsin. Belgelerini tamamlamak için '
                                    '"Onay" sekmesine dokun.',
                                    style: TextStyle(
                                      color: AppTheme.textCream,
                                      fontSize: 12.5.sp,
                                      height: 1.4,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        SizedBox(height: 12.h),
                        Text(
                          jobs.isEmpty
                              ? 'Şu an şehrinde açık ilan yok'
                              : 'Şehrinde ${jobs.length} açık ilan var',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w700,
                            fontSize: 18.sp,
                          ),
                        ),
                        if (ownCount > 0) ...[
                          SizedBox(height: 4.h),
                          Text(
                            'Turuncu işaretli $ownCount ilan senin alanında.',
                            style: TextStyle(
                              color: AppTheme.secondaryGrey,
                              fontSize: 12.sp,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
            if (jobs.isEmpty)
              SliverFillRemaining(
                hasScrollBody: false,
                child: Center(
                  child: Padding(
                    padding: EdgeInsets.all(20.w),
                    child: const ProviderEmptyStateCard(
                      message:
                          'Şu anda şehrinde açık ilan yok. Yeni ilanlar geldikçe burada görünecek.',
                    ),
                  ),
                ),
              )
            else
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                sliver: SliverList(
                  delegate: SliverChildBuilderDelegate((context, index) {
                    final job = ordered[index];
                    return JobListingCard(
                      job: job,
                      viewerUid: user.uid,
                      timeAgo: _getTimeAgo(job.createdAt),
                      ownArea: isOwn(job),
                      bidLocked: true,
                      onOpenDetail: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              ProviderJobDetailScreen(jobId: job.id),
                        ),
                      ),
                      onOfferTap: () => setState(() => _selectedIndex = 6),
                    );
                  }, childCount: ordered.length),
                ),
              ),
          ],
        );
      },
      loading: () => Center(
        child: CircularProgressIndicator(color: AppTheme.accentMustard),
      ),
      error: (err, _) => Center(
        child: Padding(
          padding: EdgeInsets.all(24.w),
          child: Text(
            'İlanlar yüklenemedi. Lütfen daha sonra tekrar deneyin.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.85)),
          ),
        ),
      ),
    );
  }

  /// "Profilini tamamla": what an usta can do while waiting for approval, one
  /// tap each, with done-state where the profile data tells us. Reuses the
  /// existing screens (no new data model): bölge, belgeler, portfolyo, profil.
  Widget _buildProfileChecklist(BuildContext context, UserModel user) {
    final docsDone = !computeProviderDocumentStatus(
      user,
    ).hasAnyMissingDocuments;
    final areasDone = ProviderJobMatcher.hasServiceAreaConfigured(user);
    final hasPhoto = (user.profilePhotoUrl ?? user.photoUrl ?? '')
        .trim()
        .isNotEmpty;
    final hasBio = (user.bio ?? '').trim().isNotEmpty;
    final profileDone = hasPhoto && hasBio;

    void open(Widget screen) =>
        Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

    final items =
        <
          ({
            IconData icon,
            String title,
            String hint,
            bool done,
            VoidCallback onTap,
          })
        >[
          (
            icon: Icons.map_outlined,
            title: 'Hizmet bölgelerin',
            hint: 'Hangi ilçe ve mahallelerde çalışacağını seç.',
            done: areasDone,
            onTap: () => open(const ProviderServiceAreasScreen()),
          ),
          (
            icon: Icons.badge_outlined,
            title: 'Belgelerin',
            hint: 'Kimlik, ikamet adresi ve adli sicil kaydı.',
            done: docsDone,
            onTap: () => open(const ProviderDocumentsScreen()),
          ),
          (
            icon: Icons.photo_library_outlined,
            title: 'Portfolyon',
            hint: 'Yaptığın işlerin fotoğraflarını ekle; müşteriler güvenir.',
            done: false,
            onTap: () => open(const ProviderPortfolioScreen()),
          ),
          (
            icon: Icons.person_outline,
            title: 'Profil fotoğrafı ve kısa tanıtım',
            hint: 'Kendini tanıt: tecrübe, uzmanlık, çalışma şeklin.',
            done: profileDone,
            onTap: () => open(const ProviderProfileScreen()),
          ),
          (
            icon: Icons.account_balance_outlined,
            title: 'Vergi ve IBAN bilgilerin',
            hint: 'Bunlar olmadan kazancını hesabına aktaramayız.',
            done: _financeProfile?.paymentEligible == true,
            onTap: () => open(const TaxSettingsScreen()),
          ),
        ];
    final doneCount = items.where((i) => i.done).length;

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.45)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Profilini tamamla',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.bold,
                    fontSize: 16.sp,
                  ),
                ),
              ),
              Text(
                '$doneCount/${items.length}',
                style: TextStyle(
                  color: AppTheme.accentMustard,
                  fontWeight: FontWeight.w800,
                  fontSize: 14.sp,
                ),
              ),
            ],
          ),
          SizedBox(height: 4.h),
          Text(
            'Onay beklerken bunları tamamla; profili dolu ustalar daha hızlı onaylanır ve daha çok iş alır.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.75),
              fontSize: 12.5.sp,
              height: 1.4,
            ),
          ),
          SizedBox(height: 10.h),
          for (final item in items)
            InkWell(
              onTap: item.onTap,
              borderRadius: BorderRadius.circular(10),
              child: Padding(
                padding: EdgeInsets.symmetric(vertical: 8.h),
                child: Row(
                  children: [
                    Icon(
                      item.done
                          ? Icons.check_circle
                          : Icons.radio_button_unchecked,
                      color: item.done ? Colors.green : AppTheme.accentMustard,
                      size: 24.sp,
                    ),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.title,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              fontSize: 14.sp,
                            ),
                          ),
                          Text(
                            item.hint,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.65),
                              fontSize: 12.sp,
                              height: 1.3,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(
                      Icons.chevron_right,
                      color: AppTheme.secondaryGrey,
                      size: 22.sp,
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildPendingDocumentsCard(BuildContext context, UserModel user) {
    final status = computeProviderDocumentStatus(user);
    final missingLabels = [
      ...status.missingGeneralDocuments.map(ProviderDocumentType.label),
      for (final entry in status.missingCategoryDocuments.entries)
        ...entry.value.map(ProviderDocumentType.label),
    ];
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.badge_outlined,
                color: AppTheme.accentMustard,
                size: 22.sp,
              ),
              SizedBox(width: 8.w),
              Text(
                'Belgelerim',
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.bold,
                  fontSize: 15.sp,
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Text(
            status.hasAnyMissingDocuments
                ? 'Gerekli belgeleriniz şunlardır, lütfen tamamlayınız: ${missingLabels.join(', ')}'
                : 'Belgeleriniz tamamlandı — inceleme sürecinde.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.85),
              fontSize: 13.sp,
              height: 1.4,
            ),
          ),
          SizedBox(height: 12.h),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton.icon(
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const ProviderDocumentsScreen(),
                  ),
                );
              },
              icon: const Icon(Icons.upload_file_outlined),
              label: const Text('Belgelerimi Yükle'),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.accentMustard,
                foregroundColor: AppTheme.backgroundOlive,
                padding: EdgeInsets.symmetric(vertical: 12.h),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTierBadge(UserModel user, {bool compact = false}) {
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 10.w : 12.w,
        vertical: compact ? 4.h : 6.h,
      ),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withOpacity(0.15),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.5)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.military_tech_outlined,
            color: AppTheme.accentMustard,
            size: compact ? 14.sp : 16.sp,
          ),
          SizedBox(width: 6.w),
          Text(
            ProviderPermissionResolver.readableTierLabel(user),
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.w700,
              fontSize: compact ? 11.sp : 12.sp,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPermissionsPanel(UserModel user, {bool pending = false}) {
    return ProviderPermissionGrid(user: user, pending: pending);
  }
}
