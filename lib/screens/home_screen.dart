import 'package:flutter/material.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/legal_company_config.dart';
import '../core/errors/safe_user_error.dart';
import '../models/address_model.dart';
import '../screens/address_screen.dart';
// Detay sayfası importu
import 'customer/best_providers_screen.dart';
import 'customer/customer_price_research_screen.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../features/job_create/widgets/cleanza_halletsin_card.dart';
import '../features/job_create/job_intake_config.dart';
import '../features/job_create/job_intake_registry.dart';
import '../features/job_create/services/job_draft_storage_service.dart';
import '../core/presentation/subcategory_image_assets.dart';
import '../widgets/assistant/cleanza_assistant_icon.dart';
import '../widgets/assistant/cleanza_assistant_launcher.dart';
import '../widgets/assistant/cleanza_assistant_role.dart';
import '../widgets/customer/category_subtitle_tile.dart';
import 'customer/cleanza_rehber_chat_screen.dart';
// Acil Usta Ekranı importu
import 'emergency_screen.dart';
import 'emergency_job_waiting_screen.dart';
// Profil Ekranı importu
import 'profile_screen.dart';
// Usta Profil Detayı
import 'pro_profile_screen.dart';
// Mesaj Detay Ekranı
import 'chat_detail_screen.dart';
import 'login_screen.dart';
// Firebase Providers
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import '../models/job_card.dart';
import '../utils/turkish_cities.dart'; // Türkiye'nin 81 ili
import '../core/theme/app_theme.dart';
import '../core/constants/app_constants.dart';
import '../core/legal/legal_acceptance_matrix.dart';
import '../core/legal/workspace_legal_activation_gate.dart';
import '../core/routing/customer_job_link.dart';
import '../core/shell/adaptive_workspace_shell.dart';
import '../core/shell/shell_navigation.dart';
import '../core/shell/workspace_destinations.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/users/public_display_name.dart';
import '../utils/feedback_utils.dart';
import '../core/marketplace/emergency_job_ux.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/marketplace/customer_review_prompt_policy.dart';
import '../core/search/category_catalog_search.dart';
import '../core/search/customer_home_search.dart';
import 'customer_categories_screen.dart';
import '../core/search/marketplace_provider_search_result.dart';
import '../core/customer/customer_saved_address_mapper.dart';
import '../services/customer_integrity_service.dart';
import '../core/marketplace/category_availability_service.dart';
import '../core/presentation/category_image_assets.dart';
import '../features/customer/category_availability_provider.dart';
import '../widgets/customer/customer_home_sections.dart';
import '../widgets/customer/customer_intro_video_card.dart';
import '../widgets/customer/customer_job_review_section.dart';
import '../widgets/customer/customer_protection_card.dart';
import '../widgets/support/company_facts_card.dart';
import '../widgets/support/support_call_chip.dart';
import '../widgets/notification_bell_button.dart';
import '../features/products/pending_payment_target.dart';
import '../features/products/screens/product_catalog_screen.dart';
import '../features/products/screens/product_cart_screen.dart';
import '../features/products/product_marketplace_service.dart';
import '../widgets/customer/customer_jobs_tab.dart';
import '../features/products/widgets/home_products_strip.dart';
import 'customer_active_flow_screen.dart';
import 'customer_project_screen.dart';
import 'job_detail_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({
    super.key,
    this.initialDestinationId,
    this.openNestedOnStart,
  });

  /// Catalog destination id: home | active_job | messages | categories |
  /// products | cart | account. 'project' opens İşlerim on its Proje side.
  final String? initialDestinationId;

  /// Optional nested page opened after first frame (preserves shell + back).
  final WorkspaceNestedOpen? openNestedOnStart;

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen>
    with WorkspaceLegalGateMixin {
  static const _guestCityKey = 'guest_customer_city';
  static const _guestDistrictKey = 'guest_customer_district';

  int _selectedIndex = 0;

  /// Which side of the İşlerim tab is showing.
  bool _showProject = false;
  String? _guestCity;
  String? _guestDistrict;
  Widget? _nestedPage;
  String? _nestedTitle;
  bool _startedNested = false;
  // 'active_job' renders its own embedded Navigator (see
  // _buildBodyContent's 'active_job' case) so JobDetailScreen /
  // PaymentPendingScreen etc. can push/pop without losing the tab's list
  // state. Those pushed screens carry their own full CleanzaWorkspaceAppBar
  // (they're also reachable standalone, e.g. from notifications), which
  // duplicated the shell's own persistent app bar whenever one was pushed.
  // Track that inner Navigator's depth so the shell can hide its redundant
  // bar while a pushed screen — which already has its own back/home/account
  // chrome — is showing.
  bool _activeJobEmbeddedPushed = false;
  late final _activeJobNavObserver = _DepthNavigatorObserver(
    onDepthChanged: (hasPushed) {
      if (!mounted || _activeJobEmbeddedPushed == hasPushed) return;
      setState(() => _activeJobEmbeddedPushed = hasPushed);
    },
  );

  List<WorkspaceDestination> get _destinations =>
      WorkspaceDestinationCatalog.forKind(WorkspaceKind.customer);

  /// Account/profile tab position. Looked up by id because tabs are inserted
  /// before it (e.g. "Kategoriler"), so a hard-coded index goes stale.
  int get _accountIndex {
    final i = _destinations.indexWhere((d) => d.id == 'account');
    return i >= 0 ? i : _destinations.length - 1;
  }

  @override
  void initState() {
    super.initState();
    unawaited(_restoreGuestLocation());
    final initialId = widget.initialDestinationId?.trim();
    if (initialId != null && initialId.isNotEmpty) {
      _selectDestination(initialId);
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      debugPrint('CUSTOMER_HOME_VISUALS_LOADED');
      if (!_startedNested && widget.openNestedOnStart != null) {
        _startedNested = true;
        _openNested(widget.openNestedOnStart!);
      }
      _openJobFromLink();
      unawaited(
        checkWorkspaceLegalGate(
          ref: ref,
          actionKey: LegalProtectedAction.customerWorkspaceActivate,
          workspace: 'customer',
          personaRole: 'customer',
        ),
      );
    });
  }

  /// "Teklifiniz hazır" SMS link (`#/customer-home?is=<jobId>`, written by
  /// functions/src/notifications/offer_received_copy.ts) opens that job. A
  /// guest keeps the parameter until the sign-in brings them back here.
  void _openJobFromLink() {
    if (!mounted || FirebaseAuth.instance.currentUser == null) return;
    // Built under the login screen as soon as the sign-in succeeds; that login
    // then replaces it with a new home, which is the one to open the job.
    if (ModalRoute.of(context)?.isCurrent == false) return;
    final jobId = CustomerJobLink.take();
    if (jobId == null) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => JobDetailScreen(jobId: jobId)),
    );
  }

  Future<void> _restoreGuestLocation() async {
    final preferences = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() {
      _guestCity = preferences.getString(_guestCityKey);
      _guestDistrict = preferences.getString(_guestDistrictKey);
    });
  }

  Future<void> _saveGuestLocation({
    required String city,
    required String district,
  }) async {
    final preferences = await SharedPreferences.getInstance();
    await Future.wait([
      preferences.setString(_guestCityKey, city),
      preferences.setString(_guestDistrictKey, district),
    ]);
    if (!mounted) return;
    setState(() {
      _guestCity = city;
      _guestDistrict = district;
    });
  }

  void _openNested(WorkspaceNestedOpen open) {
    setState(() {
      final target = open.selectDestinationId;
      if (target != null) _selectDestination(target);
      // The nested page replaces the tab body, so no tab screen is pushed.
      _activeJobEmbeddedPushed = false;
      _nestedPage = open.page;
      _nestedTitle = open.title;
    });
  }

  void _selectDestination(String id) {
    if (id == 'project' || id == 'active_job') _showProject = id == 'project';
    final tabId = id == 'project' ? 'active_job' : id;
    final idx = _destinations.indexWhere((d) => d.id == tabId);
    if (idx >= 0) _selectedIndex = idx;
  }

  void _clearNested() {
    setState(() {
      _nestedPage = null;
      _nestedTitle = null;
    });
  }

  Future<void> _onItemTapped(int index) async {
    if (_nestedPage != null) {
      _clearNested();
    }
    // Leaving the tab unmounts its embedded Navigator (the switch in
    // _buildBodyContent returns a different widget), which resets its
    // stack back to the root screen — keep the shell's own bar-visibility
    // state in sync so it doesn't stay hidden on return.
    if (_activeJobEmbeddedPushed) _activeJobEmbeddedPushed = false;
    setState(() => _selectedIndex = index);
  }

  void _openProductsTab() {
    final idx = _destinations.indexWhere((d) => d.id == 'products');
    if (idx >= 0) _onItemTapped(idx);
  }

  bool get _isDetailDestination {
    if (_nestedPage != null) return true;
    final dest =
        _destinations[_selectedIndex.clamp(0, _destinations.length - 1)];
    // İşlerim is a primary destination but behaves as a detail surface
    // (project-focused) — show back to Ana Sayfa while keeping customer nav.
    return dest.id == 'active_job';
  }

  void _onShellBack() {
    if (_nestedPage != null) {
      _clearNested();
      return;
    }
    // A screen pushed on the İşlerim tab's own Navigator closes first:
    // system back steps out of it before it leaves the tab.
    final activeJobNav = _activeJobNavObserver.navigator;
    if (_activeJobEmbeddedPushed &&
        activeJobNav != null &&
        activeJobNav.mounted &&
        activeJobNav.canPop()) {
      activeJobNav.maybePop();
      return;
    }
    final homeIdx = _destinations.indexWhere((d) => d.id == 'home');
    setState(() => _selectedIndex = homeIdx >= 0 ? homeIdx : 0);
  }

  // --- BİLDİRİM STATE DEĞİŞKENİ ---
  // Okunmamış mesaj sayısı artık Firestore'dan çekilecek

  // --- TEMA RENKLERİ ---
  final Color kNavyBlue = AppTheme.backgroundOlive;
  final Color kSoftGrey = AppTheme.surfaceOlive;
  final Color kGold = AppTheme.accentMustard;

  // --- STATE DEĞİŞKENLERİ ---
  final TextEditingController _searchController = TextEditingController();
  // Hero CTA "Ücretsiz Teklif Al" bu anahtarla kategori ızgarasına kaydırır —
  // yeni bir ekran/akış eklemeden, zaten birincil aksiyon olan kategori
  // seçimine en hızlı şekilde yönlendirir.
  final GlobalKey _categoryGridKey = GlobalKey();
  final GlobalKey _protectionKey = GlobalKey();
  String _searchKeyword = "";
  Timer? _searchDebounce;
  final _integrityService = CustomerIntegrityService();
  List<MarketplaceProviderSearchResult> _searchProviders = [];
  bool _searchLoading = false;
  String? _searchError;
  String? _searchNextCursor;

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  IconData _getIconFromString(String iconName) {
    switch (iconName) {
      case 'water_drop_outlined':
        return Icons.water_drop_outlined;
      case 'bolt_outlined':
        return Icons.bolt_outlined;
      case 'fire_extinguisher_outlined':
        return Icons.fire_extinguisher_outlined;
      case 'plumbing_outlined':
        return Icons.plumbing_outlined;
      case 'format_paint_outlined':
        return Icons.format_paint_outlined;
      case 'grid_view_outlined':
        return Icons.grid_view_outlined;
      case 'cleaning_services_outlined':
        return Icons.cleaning_services_outlined;
      case 'handyman_outlined':
        return Icons.handyman_outlined;
      case 'window_outlined':
        return Icons.window_outlined;
      case 'construction_outlined':
        return Icons.construction_outlined;
      case 'local_shipping_outlined':
        return Icons.local_shipping_outlined;
      case 'more_horiz_outlined':
        return Icons.more_horiz_outlined;
      case 'kitchen_outlined':
        return Icons.kitchen_outlined;
      case 'ac_unit_outlined':
        return Icons.ac_unit_outlined;
      case 'grass_outlined':
        return Icons.grass_outlined;
      case 'bug_report_outlined':
        return Icons.bug_report_outlined;
      case 'event_repeat_outlined':
        return Icons.event_repeat_outlined;
      case 'carpenter_outlined':
        return Icons.handyman_outlined; // Fallback to handyman
      case 'key_outlined':
        return Icons.vpn_key_outlined;
      case 'fence_outlined':
        return Icons.fence;
      default:
        return Icons.category_outlined;
    }
  }

  // Kategori isminden ikon bulma (Migration uyumluluğu için)
  String _getIconNameForCategory(String name) {
    final n = name.toLowerCase();
    if (n.contains('temiz')) return 'cleaning_services_outlined';
    if (n.contains('çilingir') || n.contains('cilingir')) return 'key_outlined';
    if (n.contains('arıtma') || n.contains('aritma')) {
      return 'water_drop_outlined';
    }
    if (n.contains('doğrama') || n.contains('dograma')) return 'fence_outlined';
    if (n.contains('tesisat') || n.contains('su')) return 'plumbing_outlined';
    if (n.contains('elektrik')) return 'bolt_outlined';
    if (n.contains('boya')) return 'format_paint_outlined';
    if (n.contains('montaj')) return 'handyman_outlined';
    if (n.contains('tadilat')) return 'construction_outlined';
    if (n.contains('nakliye') || n.contains('tasima'))
      return 'local_shipping_outlined';
    if (n.contains('pencere')) return 'window_outlined';
    if (n.contains('beyaz')) return 'kitchen_outlined';
    if (n.contains('klima')) return 'ac_unit_outlined';
    if (n.contains('peyzaj') || n.contains('bahce')) return 'grass_outlined';
    if (n.contains('ilaç') ||
        n.contains('ilac') ||
        n.contains('haşere') ||
        n.contains('hasere') ||
        n.contains('pest')) {
      return 'bug_report_outlined';
    }
    if (n.contains('periyodik') || n.contains('bakım') || n.contains('bakim')) {
      return 'event_repeat_outlined';
    }
    if (n.contains('kapı') || n.contains('kapi') || n.contains('pencere'))
      return 'window_outlined';
    return 'category_outlined';
  }

  void _runFilter(String enteredKeyword) {
    debugPrint('CUSTOMER_HOME_SEARCH_STARTED query=$enteredKeyword');
    setState(() {
      _searchKeyword = enteredKeyword;
      if (enteredKeyword.trim().length < 2) {
        _searchProviders = [];
        _searchNextCursor = null;
        _searchError = null;
        _searchLoading = false;
      }
    });
    _searchDebounce?.cancel();
    if (enteredKeyword.trim().length < 2) return;
    _searchDebounce = Timer(
      const Duration(milliseconds: 400),
      _fetchProviderSearch,
    );
  }

  Future<void> _fetchProviderSearch({bool append = false}) async {
    final query = _searchKeyword.trim();
    if (query.length < 2) return;
    if (!mounted) return;
    setState(() {
      _searchLoading = true;
      if (!append) {
        _searchError = null;
        _searchProviders = [];
      }
    });
    try {
      final user = ref.read(currentUserModelProvider).value;
      final result = await _integrityService.searchProviders(
        query: query,
        city: user?.city,
        district: user?.district,
        cursor: append ? _searchNextCursor : null,
      );
      final providers = (result['providers'] as List? ?? [])
          .map(
            (e) => MarketplaceProviderSearchResult.fromMap(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();
      if (!mounted) return;
      setState(() {
        if (append) {
          _searchProviders = [..._searchProviders, ...providers];
        } else {
          _searchProviders = providers;
        }
        _searchNextCursor = result['nextCursor']?.toString();
        _searchLoading = false;
      });
      debugPrint(
        'CUSTOMER_HOME_SEARCH_SUCCESS query=$query providers=${_searchProviders.length}',
      );
    } catch (error) {
      debugPrint('CUSTOMER_HOME_SEARCH_ERROR query=$query error=$error');
      if (!mounted) return;
      setState(() {
        _searchLoading = false;
        _searchError = 'Arama yapılamadı. Lütfen tekrar deneyin.';
        if (!append) _searchProviders = [];
      });
    }
  }

  // --- SAYFA YÖNETİCİSİ ---
  Widget _buildBodyContent(WidgetRef ref) {
    if (_nestedPage != null) return _nestedPage!;
    final dest =
        _destinations[_selectedIndex.clamp(0, _destinations.length - 1)];
    switch (dest.id) {
      case 'home':
        return _buildHomeContent(ref);
      case 'active_job':
        return CustomerJobsTab(
          showProject: _showProject,
          onChanged: (v) => setState(() => _showProject = v),
          hideSelector: _activeJobEmbeddedPushed,
          activeJob: Navigator(
            key: const ValueKey('customer_active_job_nav'),
            observers: [_activeJobNavObserver],
            onGenerateRoute: (_) => MaterialPageRoute<void>(
              builder: (_) => const CustomerActiveFlowScreen(embedded: true),
            ),
          ),
          project: const CustomerProjectScreen(embedded: true),
        );
      case 'messages':
        return const ChatListScreen();
      case 'categories':
        return CustomerCategoriesScreen(
          onCategoryTap: (category, serviceType) =>
              _openCategory(category, ref, initialServiceType: serviceType),
        );
      case 'products':
        return const ProductCatalogScreen(embedded: true);
      case 'cart':
        return const ProductCartScreen(embedded: true);
      case 'account':
        return const ProfileScreen();
      default:
        return _buildHomeContent(ref);
    }
  }

  String _titleForSelected() {
    if ((_nestedTitle ?? '').trim().isNotEmpty) return _nestedTitle!;
    final dest =
        _destinations[_selectedIndex.clamp(0, _destinations.length - 1)];
    return dest.label;
  }

  @override
  Widget build(BuildContext context) {
    final cartCount = ref.watch(productCartProvider.select((c) => c.itemCount));
    final destinations = [
      for (final d in _destinations)
        d.id == 'cart' ? d.withBadge(cartCount) : d,
    ];
    final safeIndex = _selectedIndex.clamp(0, destinations.length - 1);

    return WorkspaceShellScope(
      workspace: WorkspaceKind.customer,
      hasNested: _nestedPage != null,
      openNested: _openNested,
      clearNested: _clearNested,
      child: AdaptiveWorkspaceShell(
        workspace: WorkspaceKind.customer,
        destinations: destinations,
        selectedIndex: safeIndex,
        onDestinationSelected: (i) {
          _onItemTapped(i);
        },
        title: _titleForSelected(),
        showBack: _isDetailDestination,
        showAppBar: !_activeJobEmbeddedPushed,
        canPopNested: _isDetailDestination,
        onBack: _onShellBack,
        actions: [
          IconButton(
            tooltip: 'İzmir\'in En İyi Ustaları',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const BestProvidersScreen()),
              );
            },
            icon: const Icon(Icons.emoji_events_outlined),
          ),
          const NotificationBellButton(),
        ],
        onOpenAccount: () {
          final accountIdx = destinations.indexWhere((d) => d.id == 'account');
          if (accountIdx >= 0) _onItemTapped(accountIdx);
        },
        body: CleanzaAssistantOverlay(
          role: CleanzaAssistantRole.customer,
          child: _buildBodyContent(ref),
        ),
      ),
    );
  }

  // --- ANA SAYFA İÇERİĞİ ---
  // --- ANA SAYFA İÇERİĞİ ---
  // Kaç iş "ödeme bekliyor" durumunda — sadece ödeme bannerını dinler, ana
  // içerik ağacının tamamı iş güncellemelerinde yeniden çizilmesin diye
  // ayrı bir Consumer içinde hesaplanır (bkz. pending-payment banner).
  List<JobCard> _pendingPaymentJobs(WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return const [];
    final jobsAsync = ref.watch(customerJobsProvider(currentUser.uid));
    return jobsAsync.when(
      data: (jobs) => jobs.where((job) {
        final status = JobStatusMapper.normalize(job.firestoreStatus);
        return status == JobStatusValue.paymentPending &&
            (job.paymentStatus == PaymentStatus.pending ||
                job.paymentStatus == PaymentStatus.odemeAlinmadi);
      }).toList(),
      loading: () => const [],
      error: (_, __) => const [],
    );
  }

  Widget _buildHomeContent(WidgetRef ref) {
    final isSearching = _searchKeyword.trim().length >= 2;
    final usesBottomBar =
        ShellBreakpoints.modeForWidth(MediaQuery.sizeOf(context).width) ==
        ShellNavMode.bottomBar;
    // ScreenUtil'ın masaüstü/web genişliğinde `.sp/.w/.h` değerlerini büyütmesi
    // satış katını aşağı itiyordu. Mağaza başlığı ve ilk kategori satırı her
    // ekran boyutunda ilk bakışta görülsün diye bu bölüm sabit, kontrollü
    // ölçüler kullanır.
    final heroPadding = usesBottomBar ? 16.0 : 18.0;
    final heroTitleSize = usesBottomBar ? 26.0 : 30.0;
    final heroBodySize = usesBottomBar ? 13.0 : 14.0;
    final heroSearchGap = usesBottomBar ? 10.0 : 8.0;
    final sectionTitleSize = usesBottomBar ? 24.0 : 28.0;
    final sectionBodySize = usesBottomBar ? 14.0 : 16.0;

    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          usesBottomBar ? 14 : 24,
          usesBottomBar ? 14 : 20,
          usesBottomBar ? 14 : 24,
          usesBottomBar ? 112 : 24,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // 30 gün avize odağı (sahibin isteği, 18 Ara 2026): ana sayfaya
            // giren herkes önce avizeleri görür. Ürün yoksa şerit gizlenir.
            if (!isSearching)
              HomeProductsStrip(onSeeAll: _openProductsTab),
            // --- BAŞLIK BLOĞU: renkli, degradeli kart içinde ---
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(heroPadding),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(24),
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [
                    AppTheme.surfaceOlive,
                    Color.lerp(
                      AppTheme.surfaceOlive,
                      AppTheme.accentMustard,
                      0.16,
                    )!,
                  ],
                ),
                border: Border.all(
                  color: AppTheme.accentMustard.withValues(alpha: 0.18),
                ),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      top: -50,
                      left: -30,
                      child: Container(
                        width: 140,
                        height: 140,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: AppTheme.accentMustard.withValues(alpha: 0.07),
                        ),
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // --- BAŞLIK KISMI GÜNCELLENDİ (PROFİL FOTO EKLENDİ) ---
                        _buildHeader(ref),
                        const SizedBox(height: 4),
                        Text(
                          'Evinizdeki işi güvenle çözdürün',
                          style: TextStyle(
                            fontSize: heroTitleSize,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.textCream,
                            height: 1.08,
                          ),
                        ),
                        const SizedBox(height: 7),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 720),
                          child: Text(
                            'Hizmeti seçin, ihtiyacınızı anlatın; uygun ustaları ve teklifleri karşılaştırıp işi Cleanza üzerinden takip edin.',
                            style: TextStyle(
                              fontSize: heroBodySize,
                              color: AppTheme.textCream.withValues(alpha: 0.78),
                              height: 1.35,
                            ),
                          ),
                        ),

                        Consumer(
                          builder: (context, ref, _) {
                            final pendingPaymentJobs = _pendingPaymentJobs(ref);
                            final pendingPaymentCount =
                                pendingPaymentJobs.length;
                            if (pendingPaymentCount <= 0) {
                              return const SizedBox.shrink();
                            }
                            return Padding(
                              padding: EdgeInsets.only(top: 16.h),
                              child: InkWell(
                                key: const Key('home_pending_payment_banner'),
                                // Ürün siparişleri "İşlerim"de listelenmez;
                                // hepsi ürün siparişiyse sipariş listesine git.
                                onTap: () {
                                  if (pendingPaymentTargetFor(
                                        pendingPaymentJobs,
                                      ) ==
                                      PendingPaymentTarget.productOrders) {
                                    Navigator.of(
                                      context,
                                    ).pushNamed('/my_product_orders');
                                  } else {
                                    _showProject = false;
                                    _onItemTapped(1); // İşlerim sekmesine git
                                  }
                                },
                                child: Container(
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 12,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors
                                        .red
                                        .shade400, // Dikkat çekici renk
                                    borderRadius: BorderRadius.circular(12),
                                    boxShadow: [
                                      BoxShadow(
                                        color: Colors.red.withOpacity(0.3),
                                        blurRadius: 8,
                                        offset: const Offset(0, 4),
                                      ),
                                    ],
                                  ),
                                  child: Row(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.all(8),
                                        decoration: BoxDecoration(
                                          color: Colors.white.withOpacity(0.2),
                                          shape: BoxShape.circle,
                                        ),
                                        child: const Icon(
                                          Icons.payment,
                                          color: Colors.white,
                                          size: 20,
                                        ),
                                      ),
                                      SizedBox(width: 12.w),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            const Text(
                                              "Ödeme Bekleyen İşiniz Var",
                                              style: TextStyle(
                                                color: Colors.white,
                                                fontWeight: FontWeight.bold,
                                                fontSize: 14,
                                              ),
                                            ),
                                            Text(
                                              "$pendingPaymentCount adet iş ödeme onayı bekliyor.",
                                              style: TextStyle(
                                                color: Colors.white.withOpacity(
                                                  0.9,
                                                ),
                                                fontSize: 12,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      const Icon(
                                        Icons.arrow_forward_ios,
                                        color: Colors.white,
                                        size: 16,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),

                        SizedBox(height: heroSearchGap),
                        _buildSearchBar(),
                        const SizedBox(height: 14),
                        _buildPrimaryCta(),
                        const SizedBox(height: 14),
                        _buildHeroTrustStrip(),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(height: usesBottomBar ? 18 : 16),

            if (!isSearching) ...[
              // Tanıtım videosu başlığın hemen altında durur (sahibin isteği,
              // 14 Ara 2026): müşteri ödemenin nasıl korunduğunu ilk bakışta
              // izleyebilsin. Ana aksiyon (başlıktaki düğme) yerinde kalır.
              const CustomerIntroVideoCard(),
              SizedBox(height: usesBottomBar ? 18 : 16),
              // İlk ziyaretçi önce "hangi hizmeti alabilirim?" sorusunun
              // cevabını görür. Güven ve destek anlatısı kategori seçiminden
              // hemen sonra gelir; böylece ana aksiyon ekranın altına itilmez.
              Text(
                'Ne yapılması gerekiyor?',
                style: TextStyle(
                  fontSize: sectionTitleSize,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.textCream,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Kategori bilmeniz gerekmez. İhtiyacınızı doğrudan seçerek başlayın.',
                style: TextStyle(
                  fontSize: sectionBodySize,
                  color: AppTheme.textCream.withValues(alpha: 0.72),
                ),
              ),
              const SizedBox(height: 10),
              Consumer(
                key: _categoryGridKey,
                builder: (context, ref, _) {
                  final categoriesAsync = ref.watch(categoriesProvider);
                  return categoriesAsync.when(
                    data: (categories) {
                      final sourceCategories = categories.isEmpty
                          ? getDefaultCategories()
                          : categories;
                      final availabilityMap =
                          ref
                              .watch(customerCategoryAvailabilityProvider)
                              .valueOrNull ??
                          const {};
                      return _buildSalesCatalog(
                        sourceCategories,
                        availabilityMap: availabilityMap,
                        availabilityService: ref.read(
                          categoryAvailabilityServiceProvider,
                        ),
                      );
                    },
                    loading: () => _buildSalesCatalog(
                      getDefaultCategories(),
                      availabilityMap: const {},
                      availabilityService: ref.read(
                        categoryAvailabilityServiceProvider,
                      ),
                    ),
                    error: (_, __) => _buildSalesCatalog(
                      getDefaultCategories(),
                      availabilityMap: const {},
                      availabilityService: ref.read(
                        categoryAvailabilityServiceProvider,
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 14),
              const CleanzaHalletsinCard(),
              const SizedBox(height: 12),
              _buildDraftResumeBanner(),
              const SizedBox(height: 12),
              _buildSalesSteps(),
              const SizedBox(height: 18),
              _buildSalesTrustSection(),
              const SizedBox(height: 14),
              // Ödeme ve bilgi güvenliği: en üstteki güven işareti buraya iner.
              CustomerProtectionCard(key: _protectionKey),
              const SizedBox(height: 18),
              _buildCompactGuideCard(),
              const SizedBox(height: 16),
              _buildMoreInfoLink(),
              SizedBox(height: 20.h),
              _buildEmergencyCard(),
              SizedBox(height: 16.h),
              _buildActiveEmergencyRequests(ref),
              SizedBox(height: 24.h),
              _buildPendingReviewCard(ref),
              CustomerHomeSections.priceResearchEntry(
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => const CustomerPriceResearchScreen(),
                  ),
                ),
              ),
              CustomerHomeSections.installedProductsEntry(
                onTap: () => Navigator.of(context).pushNamed('/products'),
              ),
              const SizedBox(height: 20),
              // Sayfanın en altı: Cleanza'yı işleten şirketin bilgileri.
              const CompanyFactsCard(),
              SizedBox(height: 20.h),
              const SupportCallChip(),
            ] else ...[
              Consumer(
                builder: (context, ref, _) {
                  final categoriesAsync = ref.watch(categoriesProvider);
                  return categoriesAsync.when(
                    data: (categories) {
                      final searchFilter = CustomerHomeSearchFilter(
                        _searchKeyword,
                      );
                      final sourceCategories = categories.isEmpty
                          ? getDefaultCategories()
                          : categories;
                      final filteredCategories = searchFilter.filterCategories(
                        sourceCategories,
                      );
                      final availabilityMap =
                          ref
                              .watch(customerCategoryAvailabilityProvider)
                              .valueOrNull ??
                          const {};

                      if (_searchLoading && _searchProviders.isEmpty) {
                        return Center(
                          child: Padding(
                            padding: EdgeInsets.all(20.w),
                            child: CircularProgressIndicator(
                              valueColor: AlwaysStoppedAnimation<Color>(
                                AppTheme.accentMustard,
                              ),
                            ),
                          ),
                        );
                      }

                      if (_searchError != null &&
                          filteredCategories.isEmpty &&
                          _searchProviders.isEmpty) {
                        return Column(
                          children: [
                            Text(
                              _searchError!,
                              style: TextStyle(color: AppTheme.textCream),
                            ),
                            SizedBox(height: 12.h),
                            OutlinedButton(
                              onPressed: _fetchProviderSearch,
                              child: const Text('Tekrar dene'),
                            ),
                          ],
                        );
                      }

                      if (filteredCategories.isEmpty &&
                          _searchProviders.isEmpty) {
                        return _buildEmptyState();
                      }

                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (filteredCategories.isNotEmpty) ...[
                            Text(
                              'Hizmetler',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                                color: AppTheme.textCream.withOpacity(0.8),
                              ),
                            ),
                            SizedBox(height: 12.h),
                            _buildCategoryGrid(
                              filteredCategories,
                              availabilityMap: availabilityMap,
                              availabilityService: ref.read(
                                categoryAvailabilityServiceProvider,
                              ),
                            ),
                            SizedBox(height: 30.h),
                          ],
                          if (_searchProviders.isNotEmpty) ...[
                            Text(
                              'Ustalar',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.bold,
                                color: AppTheme.textCream.withOpacity(0.8),
                              ),
                            ),
                            SizedBox(height: 12.h),
                            ListView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: _searchProviders.length,
                              itemBuilder: (context, index) =>
                                  _buildProviderCardFromSearchResult(
                                    _searchProviders[index],
                                  ),
                            ),
                          ],
                          if (_searchNextCursor != null) ...[
                            SizedBox(height: 12.h),
                            Center(
                              child: OutlinedButton(
                                onPressed: _searchLoading
                                    ? null
                                    : () => _fetchProviderSearch(append: true),
                                child: _searchLoading
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Text('Daha Fazla Göster'),
                              ),
                            ),
                          ],
                        ],
                      );
                    },
                    loading: () => Center(
                      child: Padding(
                        padding: EdgeInsets.all(20.w),
                        child: const CircularProgressIndicator(),
                      ),
                    ),
                    error: (err, stack) => _buildEmptyState(),
                  );
                },
              ),
            ],
            SizedBox(height: 50.h),
          ],
        ),
      ),
    );
  }

  // --- WIDGET PARÇALARI ---

  /// Tanıtım sitesi ile satış uygulamasının rolünü ayırır: müşteri burada
  /// talep oluşturur, kurumsal/marka anlatısının ayrıntısını cleanza.com.tr'de
  /// okuyabilir.
  Widget _buildMoreInfoLink() {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => launchUrl(
          Uri.parse(LegalCompanyConfig.website),
          mode: LaunchMode.externalApplication,
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Row(
            children: [
              Icon(Icons.open_in_new, size: 16, color: AppTheme.secondaryGrey),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Cleanza hakkında daha fazla bilgi: cleanza.com.tr',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.72),
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(
                Icons.chevron_right,
                size: 18,
                color: AppTheme.secondaryGrey,
              ),
            ],
          ),
        ),
      ),
    );
  }

  // --- GÜNCELLENEN HEADER METODU ---
  Widget _buildHeader(WidgetRef ref) {
    // Ayrı Consumer: kullanıcı profili (foto/isim/konum) güncellemeleri
    // yalnızca bu başlık satırını yeniden çizsin, ana sayfanın tamamını değil.
    return Consumer(
      builder: (context, ref, _) {
        final currentUserAsync = ref.watch(currentUserModelProvider);

        return Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            // SOL KISIM: Profil Foto + İsim + Konum
            Expanded(
              child: Row(
                children: [
                  // 1. Profil Fotoğrafı (Tıklayınca Profil Sekmesine Gider)
                  InkWell(
                    onTap: () {
                      _onItemTapped(_accountIndex); // Hesap/Profil sekmesi
                    },
                    child: Container(
                      padding: const EdgeInsets.all(2),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: [
                            AppTheme.accentMustard,
                            AppTheme.accentMustard.withValues(alpha: 0.35),
                          ],
                        ),
                      ),
                      child: ClipOval(
                        child: Container(
                          height: 50,
                          width: 50,
                          color: AppTheme.surfaceOlive,
                          child: currentUserAsync.value?.photoUrl != null
                              ? Image.network(
                                  currentUserAsync.value!.photoUrl!,
                                  fit: BoxFit.cover,
                                  loadingBuilder:
                                      (context, child, loadingProgress) {
                                        if (loadingProgress == null)
                                          return child;
                                        return Center(
                                          child: Padding(
                                            padding: const EdgeInsets.all(12.0),
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: AppTheme.accentMustard,
                                            ),
                                          ),
                                        );
                                      },
                                  errorBuilder: (context, error, stackTrace) =>
                                      Icon(
                                        Icons.person,
                                        color: AppTheme.textCream,
                                        size: 30,
                                      ),
                                )
                              : Icon(
                                  Icons.person,
                                  color: AppTheme.textCream,
                                  size: 30,
                                ),
                        ),
                      ),
                    ),
                  ),

                  SizedBox(width: 12.w),

                  // 2. İsim ve Konum Bilgisi
                  Expanded(
                    child: InkWell(
                      onTap: () => _showMultiAddressPicker(ref),
                      borderRadius: BorderRadius.circular(8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          currentUserAsync.when(
                            data: (user) {
                              final authUser =
                                  FirebaseAuth.instance.currentUser;
                              final name =
                                  (user?.displayName?.isNotEmpty == true
                                          ? user!.displayName!
                                          : (authUser
                                                        ?.displayName
                                                        ?.isNotEmpty ==
                                                    true
                                                ? authUser!.displayName!
                                                : (authUser?.email ??
                                                      "Kullanıcı")))
                                      .split(' ')
                                      .first;
                              return Text(
                                "Merhaba, $name 👋",
                                style: TextStyle(
                                  color: AppTheme.textCream.withOpacity(0.7),
                                  fontSize: 14,
                                  fontWeight: FontWeight.w500,
                                ),
                              );
                            },
                            loading: () => Text(
                              "Merhaba 👋",
                              style: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.6),
                                fontSize: 14,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            error: (_, __) => Text(
                              "Merhaba 👋",
                              style: TextStyle(
                                color: AppTheme.textCream.withOpacity(0.6),
                                fontSize: 14,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ),
                          SizedBox(height: 4.h),
                          currentUserAsync.when(
                            data: (user) {
                              final location =
                                  user?.district != null && user?.city != null
                                  ? "${user!.district}, ${user.city}"
                                  : (_guestDistrict != null
                                        ? "$_guestDistrict, İzmir"
                                        : (user?.city ??
                                              "Konum: İzmir ilçesi seçin"));
                              return Row(
                                children: [
                                  Icon(
                                    Icons.location_on_rounded,
                                    color: AppTheme.accentMustard,
                                    size: 18,
                                  ),
                                  SizedBox(width: 4.w),
                                  Flexible(
                                    child: Text(
                                      location,
                                      style: TextStyle(
                                        color: AppTheme.textCream,
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  Icon(
                                    Icons.keyboard_arrow_down_rounded,
                                    color: AppTheme.textCream.withOpacity(0.6),
                                    size: 18,
                                  ),
                                ],
                              );
                            },
                            loading: () => Row(
                              children: [
                                Icon(
                                  Icons.location_on_rounded,
                                  color: AppTheme.accentMustard,
                                  size: 18,
                                ),
                                SizedBox(width: 4.w),
                                Flexible(
                                  child: Text(
                                    "Yükleniyor...",
                                    style: TextStyle(
                                      color: AppTheme.textCream,
                                      fontSize: 14,
                                      fontWeight: FontWeight.w600,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                Icon(
                                  Icons.keyboard_arrow_down_rounded,
                                  color: AppTheme.textCream.withOpacity(0.6),
                                  size: 18,
                                ),
                              ],
                            ),
                            error: (_, __) => Row(
                              children: [
                                Icon(
                                  Icons.location_on_rounded,
                                  color: AppTheme.accentMustard,
                                  size: 18,
                                ),
                                SizedBox(width: 4.w),
                                Flexible(
                                  child: Text(
                                    "Konum seçilmedi",
                                    style: TextStyle(
                                      color: AppTheme.textCream,
                                      fontSize: 14,
                                      fontWeight: FontWeight.w600,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                Icon(
                                  Icons.keyboard_arrow_down_rounded,
                                  color: AppTheme.textCream.withOpacity(0.6),
                                  size: 18,
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _buildSearchBar() {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.backgroundOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
        boxShadow: [
          BoxShadow(
            color: AppTheme.accentMustard.withValues(alpha: 0.08),
            blurRadius: 10,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: TextField(
        controller: _searchController,
        onChanged: (value) => _runFilter(value),
        decoration: InputDecoration(
          hintText: 'Hizmet veya usta ara...',
          hintStyle: TextStyle(
            color: AppTheme.textCream.withOpacity(0.6),
            fontSize: 14,
          ),
          prefixIcon: Icon(Icons.search_rounded, color: AppTheme.accentMustard),
          border: InputBorder.none,
          contentPadding: EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          suffixIcon: _searchController.text.isNotEmpty
              ? IconButton(
                  icon: const Icon(Icons.clear),
                  onPressed: () => setState(() {
                    _searchController.clear();
                    _runFilter('');
                  }),
                )
              : null,
        ),
      ),
    );
  }

  // Hero'daki birincil aksiyon, kanonik iş oluşturma akışını değiştirmeden
  // müşteriyi kategori seçimine taşır.
  Widget _buildPrimaryCta() {
    return Material(
      color: AppTheme.accentMustard,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () {
          final targetContext = _categoryGridKey.currentContext;
          if (targetContext != null) {
            Scrollable.ensureVisible(
              targetContext,
              duration: const Duration(milliseconds: 420),
              curve: Curves.easeInOut,
              alignment: 0.05,
            );
          }
        },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          child: Row(
            children: [
              Icon(
                Icons.flash_on_rounded,
                color: AppTheme.backgroundOlive,
                size: 22,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Hizmet seç ve teklif al',
                      style: TextStyle(
                        color: AppTheme.backgroundOlive,
                        fontWeight: FontWeight.w800,
                        fontSize: 17,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Talebinizi ücretsiz oluşturun; seçenekleri değerlendirin.',
                      style: TextStyle(
                        color: AppTheme.backgroundOlive.withValues(alpha: 0.8),
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.arrow_forward_rounded,
                color: AppTheme.backgroundOlive,
                size: 20,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHeroTrustStrip() {
    const items = [
      (Icons.badge_outlined, 'Usta profillerini inceleyin'),
      (Icons.compare_arrows_rounded, 'Teklifleri karşılaştırın'),
      (Icons.fact_check_outlined, 'İşi uygulamadan takip edin'),
    ];

    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        _buildPaymentSafetyChip(),
        for (final item in items)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: AppTheme.backgroundOlive.withValues(alpha: 0.54),
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: AppTheme.textCream.withValues(alpha: 0.13),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(item.$1, size: 16, color: AppTheme.accentMustard),
                const SizedBox(width: 6),
                Text(
                  item.$2,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.9),
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }

  /// First-view trust signal: the storefront's protection card sits below a
  /// long catalogue, so this chip says the main thing up top and scrolls to
  /// the full explanation when tapped.
  Widget _buildPaymentSafetyChip() {
    return Material(
      color: AppTheme.accentMustard.withValues(alpha: 0.16),
      shape: StadiumBorder(
        side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('home_payment_safety_chip'),
        onTap: () {
          final targetContext = _protectionKey.currentContext;
          if (targetContext != null) {
            Scrollable.ensureVisible(
              targetContext,
              duration: const Duration(milliseconds: 420),
              curve: Curves.easeInOut,
              alignment: 0.05,
            );
          }
        },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.shield_outlined,
                size: 16,
                color: AppTheme.accentMustard,
              ),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  CustomerProtectionCard.chipLabel,
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 4),
              Icon(
                Icons.keyboard_arrow_down_rounded,
                size: 16,
                color: AppTheme.accentMustard,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSalesSteps() {
    const steps = [
      (
        Icons.grid_view_rounded,
        '1. Hizmeti seçin',
        'Ana kategori ve alt hizmetten ihtiyacınıza en yakın seçimi yapın.',
      ),
      (
        Icons.edit_note_rounded,
        '2. İhtiyacınızı anlatın',
        'Detay, konum ve varsa fotoğraf ekleyerek talebinizi netleştirin.',
      ),
      (
        Icons.handshake_outlined,
        '3. Seçenekleri değerlendirin',
        'Usta profillerini ve teklifleri inceleyip süreci uygulamadan yönetin.',
      ),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Talep oluşturmak bu kadar kolay',
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 20,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, constraints) {
            final columns = constraints.maxWidth >= 820 ? 3 : 1;
            final width = columns == 3
                ? (constraints.maxWidth - 24) / 3
                : constraints.maxWidth;
            return Wrap(
              spacing: 12,
              runSpacing: 10,
              children: [
                for (final step in steps)
                  SizedBox(
                    width: width,
                    child: Container(
                      padding: const EdgeInsets.all(15),
                      decoration: BoxDecoration(
                        color: AppTheme.surfaceOlive,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
                        ),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              color: AppTheme.accentMustard.withValues(
                                alpha: 0.16,
                              ),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Icon(
                              step.$1,
                              size: 21,
                              color: AppTheme.accentMustard,
                            ),
                          ),
                          const SizedBox(width: 11),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  step.$2,
                                  style: TextStyle(
                                    color: AppTheme.textCream,
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  step.$3,
                                  style: TextStyle(
                                    color: AppTheme.textCream.withValues(
                                      alpha: 0.67,
                                    ),
                                    fontSize: 12.5,
                                    height: 1.35,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _buildSalesTrustSection() {
    const items = [
      (
        Icons.account_circle_outlined,
        'Karar vermeden önce profili görün',
        'Ustanın profilini, geçmiş işlerini ve oluşmuş puan/yorumlarını inceleyin.',
      ),
      (
        Icons.receipt_long_outlined,
        'Süreç kayıt altında ilerlesin',
        'Talep, teklif ve iş adımlarını tek çalışma alanından takip edin.',
      ),
      (
        Icons.support_agent_rounded,
        'Kararsızsanız Rehber’e sorun',
        'Doğru kategori ve hizmet türünü seçmek için Cleanza Rehber’den destek alın.',
      ),
    ];

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.22),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Neden Cleanza üzerinden talep oluşturmalısınız?',
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            'Sadece usta aramayın; kararınızı bilgiyle verin ve işi tek yerden yönetin.',
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.7),
              fontSize: 13,
              height: 1.35,
            ),
          ),
          const SizedBox(height: 14),
          for (var index = 0; index < items.length; index++) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(items[index].$1, color: AppTheme.accentMustard, size: 21),
                const SizedBox(width: 10),
                Expanded(
                  child: RichText(
                    text: TextSpan(
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.72),
                        fontSize: 13,
                        height: 1.4,
                      ),
                      children: [
                        TextSpan(
                          text: '${items[index].$2}: ',
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        TextSpan(text: items[index].$3),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            if (index != items.length - 1) const SizedBox(height: 11),
          ],
        ],
      ),
    );
  }

  Widget _buildCompactGuideCard() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.28),
        ),
      ),
      child: Row(
        children: [
          const CleanzaAssistantIcon(size: 36),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Hangi hizmeti seçmelisiniz?',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  'Cleanza Rehber ihtiyacınızı doğru kategoriye yönlendirsin.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.68),
                    fontSize: 12.5,
                    height: 1.3,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => const CleanzaRehberChatScreen(),
              ),
            ),
            child: Text(
              'Rehbere sor',
              style: TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Resume banner for an in-progress job intake draft (`JobDraftStorageService`
  /// autosaves every ~900ms). Without this, a customer who leaves the wizard
  /// mid-flow — e.g. the browser/system back gesture, which closes the whole
  /// wizard route in one pop since it isn't a named/history-tracked route —
  /// lands back here with zero visible sign their progress survived, and has
  /// no way to know tapping the same category again would resume it.
  Widget _buildDraftResumeBanner() {
    return FutureBuilder<Map<String, dynamic>?>(
      future: JobDraftStorageService.peekAny(),
      builder: (context, snapshot) {
        final draft = snapshot.data;
        if (draft == null) return const SizedBox.shrink();
        final category = draft['categoryName'] as String? ?? '';
        if (category.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(bottom: 2),
          child: Material(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => JobIntakeWizardScreen(categoryName: category),
                ),
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 11,
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.history_toggle_off,
                      color: AppTheme.accentMustard,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Kaldığınız yerden devam edin',
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              fontSize: 13.5,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '$category talebiniz yarım kaldı',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.72),
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(
                      Icons.arrow_forward_ios,
                      color: AppTheme.accentMustard,
                      size: 14,
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildActiveEmergencyRequests(WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return const SizedBox.shrink();

    // Ayrı Consumer: aktif iş güncellemeleri yalnızca bu bölümü yeniden
    // çizsin, ana sayfanın tamamını değil.
    return Consumer(
      builder: (context, ref, _) {
        final jobsAsync = ref.watch(customerJobsProvider(currentUser.uid));
        return jobsAsync.when(
          data: (jobs) {
            final activeEmergency = jobs
                .where(EmergencyJobUx.isActiveEmergencyJob)
                .toList();
            if (activeEmergency.isEmpty) return const SizedBox.shrink();

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final job in activeEmergency) ...[
                  _ActiveEmergencyHomeCard(
                    jobId: job.id,
                    category: job.category,
                  ),
                  SizedBox(height: 12.h),
                ],
              ],
            );
          },
          loading: () => const SizedBox.shrink(),
          error: (_, __) => const SizedBox.shrink(),
        );
      },
    );
  }

  Widget _buildPendingReviewCard(WidgetRef ref) {
    final uid = FirebaseAuth.instance.currentUser?.uid;
    if (uid == null) return const SizedBox.shrink();

    final jobs = ref.watch(customerJobsProvider(uid)).valueOrNull;
    final reviews = ref.watch(customerReviewsProvider(uid)).valueOrNull;
    if (jobs == null || reviews == null) return const SizedBox.shrink();

    final job = CustomerReviewPromptPolicy.newestUnreviewed(
      jobs: jobs,
      reviewedJobIds: reviews.map((review) => review.jobId).toSet(),
    );
    if (job == null) return const SizedBox.shrink();
    final providerId = job.acceptedProviderId ?? job.providerId!;

    return Container(
      width: double.infinity,
      margin: EdgeInsets.only(bottom: 24.h),
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.55),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.star_rounded, color: AppTheme.accentMustard),
              SizedBox(width: 10.w),
              Expanded(
                child: Text(
                  'Son işinizi değerlendirmek ister misiniz?',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontSize: 16.sp,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: 8.h),
          Text(
            job.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.78),
              fontSize: 13.sp,
            ),
          ),
          SizedBox(height: 14.h),
          CustomerJobReviewSection(jobId: job.id, providerId: providerId),
        ],
      ),
    );
  }

  Widget _buildEmergencyCard() {
    return InkWell(
      onTap: () {
        final user =
            ref.read(currentUserProvider).value ??
            FirebaseAuth.instance.currentUser;
        if (user == null) {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => const LoginScreen(userType: 'customer'),
            ),
          );
          return;
        }
        Navigator.push(
          context,
          MaterialPageRoute(builder: (context) => const EmergencyScreen()),
        );
      },
      borderRadius: BorderRadius.circular(16),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: AppTheme.accentMustard.withOpacity(0.8),
            width: 1.2,
          ),
          boxShadow: [
            BoxShadow(
              color: AppTheme.backgroundOlive.withOpacity(0.28),
              blurRadius: 8,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(9),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                shape: BoxShape.circle,
              ),
              child: Icon(
                Icons.flash_on_rounded,
                color: AppTheme.accentMustard,
                size: 22,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Acil Usta Çağır',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 16,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    'Acil ihtiyacınızı anlatın, uygun ustalara iletelim.',
                    style: TextStyle(
                      color: AppTheme.textCream.withValues(alpha: 0.75),
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.arrow_forward_ios_rounded,
              color: AppTheme.textCream.withOpacity(0.7),
              size: 18,
            ),
          ],
        ),
      ),
    );
  }

  /// Kategoriye dokunur dokunmaz sihirbazı açar — il/ilçe seçimi artık
  /// burada bir ön koşul DEĞİL (2026-10-28: üç dokunuşluk bir konum
  /// duvarıydı, "en az tıklamayla iş oluştur" talebiyle kaldırıldı).
  /// Konum zaten bilinen bir misafir/üye için (döner ziyaretçi, hesaplı
  /// kullanıcı) en iyi çaba ile aktif usta sayısı rozetini göstermeye devam
  /// ediyoruz, ama bu asla giriş engeli değil — gerçek kapsama kontrolü
  /// sihirbazın kendi adres adımında / son onayda yapılır (bkz.
  /// FEATURE_OWNERSHIP.md "Availability checks").
  Future<void> _openCategory(
    Map<String, dynamic> category,
    WidgetRef ref, {
    String? initialServiceType,
  }) async {
    try {
      final categoryId = category['id']?.toString() ?? '';
      final categoryName = category['name']?.toString() ?? '';
      final intakeConfig = JobIntakeRegistry.resolve(
        categoryId.isNotEmpty ? categoryId : categoryName,
      );

      final user = ref.read(currentUserModelProvider).value;
      final city = (user?.city ?? _guestCity)?.trim();
      final district = (user?.district ?? _guestDistrict)?.trim();
      int? providerCount;
      if (city != null &&
          city.length >= 2 &&
          district != null &&
          district.length >= 2) {
        try {
          final availability = await ref
              .read(categoryAvailabilityServiceProvider)
              .checkCategoryAvailability(
                categoryName: categoryName,
                categoryId: category['id']?.toString(),
                categoryMetadata: category,
                city: city,
                district: district,
              );
          providerCount = availability.providerCount;
        } catch (error) {
          debugPrint('CUSTOMER_HOME_AVAILABILITY_BADGE_ERROR error=$error');
        }
      }

      if (!mounted) return;
      debugPrint(
        'CUSTOMER_CATEGORY_OPENED category=$categoryName city=$city district=$district',
      );
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) => JobIntakeWizardScreen(
            categoryName: intakeConfig.label,
            initialServiceType: initialServiceType,
            initialProviderCount: providerCount,
          ),
        ),
      );
    } catch (error) {
      debugPrint('CUSTOMER_HOME_SEARCH_ERROR categoryTap error=$error');
    }
  }

  Future<void> _showCategoryStorefront(
    Map<String, dynamic> category,
    WidgetRef ref,
  ) async {
    final name = category['name']?.toString() ?? '';
    final config = JobIntakeConfig.resolveCategory(name);
    final services = config.serviceTypes
        .where((service) => service.trim().isNotEmpty)
        .toList(growable: false);
    final imageAsset = CategoryImageAssets.resolve(category);

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.backgroundOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(sheetContext).height * 0.82,
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Center(
                  child: Container(
                    width: 44,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppTheme.secondaryGrey.withValues(alpha: 0.5),
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: SizedBox(
                        width: 88,
                        height: 88,
                        child: imageAsset == null
                            ? ColoredBox(
                                color: AppTheme.surfaceOlive,
                                child: Icon(
                                  Icons.handyman_outlined,
                                  color: AppTheme.accentMustard,
                                ),
                              )
                            : Image.asset(imageAsset, fit: BoxFit.cover),
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 21,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'İhtiyacınıza en yakın hizmeti seçin.',
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.68),
                              fontSize: 13,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 20),
                // Yan yana, kaydırılabilir küçük görselli alt kategoriler
                // (2026-11-23) — eskiden tam genişlikte, görselsiz bir liste
                // idi. Her karo CategorySubtitleTile; tıklanınca aynı
                // _openCategory(initialServiceType: ...) çağrısıyla, hizmet
                // türü soru adımını atlayıp doğrudan o alt kategoriden iş
                // açar (bkz. job_intake_wizard_screen.dart initialServiceType).
                CategorySubtitleStrip(
                  tiles: [
                    for (final service in services)
                      CategorySubtitleTile(
                        label: service,
                        imageAsset: SubcategoryImageAssets.resolve(
                          name,
                          service,
                        ),
                        onTap: () {
                          Navigator.pop(sheetContext);
                          _openCategory(
                            category,
                            ref,
                            initialServiceType: service,
                          );
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildSalesCatalog(
    List<Map<String, dynamic>> categories, {
    required Map<String, CategoryAvailabilityInfo> availabilityMap,
    required CategoryAvailabilityService availabilityService,
  }) {
    final ordered = _orderCategoriesForHome(categories);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildQuickServiceGrid(
          ordered,
          availabilityMap: availabilityMap,
          availabilityService: availabilityService,
        ),
        const SizedBox(height: 24),
        Text(
          'Tüm hizmet alanları (${ordered.length})',
          style: TextStyle(
            color: AppTheme.textCream,
            fontSize: 18,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 5),
        Text(
          'Her alanın altında sunulan hizmetleri görebilir ve doğrudan seçim yapabilirsiniz.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.7),
            fontSize: 13,
          ),
        ),
        const SizedBox(height: 12),
        _buildCategoryGrid(
          ordered,
          availabilityMap: availabilityMap,
          availabilityService: availabilityService,
        ),
        const SizedBox(height: 20),
        _buildAllSubcategoryDirectory(ordered),
      ],
    );
  }

  List<Map<String, dynamic>> _quickServiceEntries(
    List<Map<String, dynamic>> categories,
  ) {
    final entries = <Map<String, dynamic>>[];
    for (var serviceIndex = 0; serviceIndex < 2; serviceIndex++) {
      for (final category in categories) {
        final services =
            JobIntakeConfig.resolveCategory(category['name']?.toString() ?? '')
                .serviceTypes
                .where((service) {
                  final normalized = service.trim().toLowerCase();
                  return normalized.isNotEmpty && normalized != 'diğer';
                })
                .toList(growable: false);
        if (serviceIndex < services.length) {
          entries.add({
            'category': category,
            'service': services[serviceIndex],
          });
        }
        if (entries.length == 12) return entries;
      }
    }
    return entries;
  }

  Widget _buildQuickServiceGrid(
    List<Map<String, dynamic>> categories, {
    required Map<String, CategoryAvailabilityInfo> availabilityMap,
    required CategoryAvailabilityService availabilityService,
  }) {
    final entries = _quickServiceEntries(categories);
    if (entries.isEmpty) return const SizedBox.shrink();
    final compact = MediaQuery.sizeOf(context).width < 720;
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: entries.length,
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: compact ? 1 : 4,
        crossAxisSpacing: 10,
        mainAxisSpacing: 10,
        childAspectRatio: compact ? 4.0 : 2.35,
      ),
      itemBuilder: (context, index) {
        final category = entries[index]['category'] as Map<String, dynamic>;
        final service = entries[index]['service'] as String;
        final categoryName = category['name']?.toString() ?? '';
        final availability = availabilityService.lookupAvailability(
          availabilityMap,
          category,
        );
        final disabled =
            !availability.available &&
            availability.badge != CategoryAvailabilityBadge.locationMissing;
        final image = SubcategoryImageAssets.resolve(categoryName, service);
        return InkWell(
          onTap: disabled
              ? () => showThemedSnackBar(
                  context,
                  availability.message ??
                      CategoryAvailabilityInfo.normalUnavailableMessage,
                  type: FeedbackType.error,
                )
              : () => _openCategory(category, ref, initialServiceType: service),
          borderRadius: BorderRadius.circular(14),
          child: Opacity(
            opacity: disabled ? 0.55 : 1,
            child: Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.22),
                ),
              ),
              child: Row(
                children: [
                  SizedBox(
                    width: compact ? 86 : 72,
                    height: double.infinity,
                    child: image == null
                        ? ColoredBox(
                            color: AppTheme.accentMustard.withValues(
                              alpha: 0.15,
                            ),
                            child: Icon(
                              Icons.handyman_outlined,
                              color: AppTheme.accentMustard,
                            ),
                          )
                        : Image.asset(
                            image,
                            fit: BoxFit.cover,
                            filterQuality: FilterQuality.medium,
                          ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            service,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: compact ? 15 : 13,
                              fontWeight: FontWeight.w800,
                              height: 1.12,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            categoryName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.58),
                              fontSize: compact ? 11.5 : 10,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: Icon(
                      Icons.chevron_right_rounded,
                      size: 18,
                      color: AppTheme.accentMustard,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildAllSubcategoryDirectory(List<Map<String, dynamic>> categories) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive.withValues(alpha: 0.72),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
        ),
      ),
      child: ExpansionTile(
        tilePadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
        iconColor: AppTheme.accentMustard,
        collapsedIconColor: AppTheme.accentMustard,
        title: Text(
          'Tüm alt hizmetleri listele',
          style: TextStyle(
            color: AppTheme.textCream,
            fontWeight: FontWeight.w800,
          ),
        ),
        subtitle: Text(
          'Kategori kategori açın; ihtiyacınızı tek dokunuşla seçin.',
          style: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.65),
            fontSize: 12,
          ),
        ),
        children: categories
            .map((category) {
              final categoryName = category['name']?.toString() ?? '';
              final services = JobIntakeConfig.resolveCategory(categoryName)
                  .serviceTypes
                  .where((service) {
                    final normalized = service.trim().toLowerCase();
                    return normalized.isNotEmpty && normalized != 'diğer';
                  })
                  .toList(growable: false);
              if (services.isEmpty) return const SizedBox.shrink();
              return ExpansionTile(
                dense: true,
                tilePadding: const EdgeInsets.symmetric(horizontal: 8),
                childrenPadding: const EdgeInsets.fromLTRB(8, 0, 8, 12),
                iconColor: AppTheme.accentMustard,
                collapsedIconColor: AppTheme.textCream.withValues(alpha: 0.55),
                title: Text(
                  '$categoryName (${services.length})',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: services
                          .map((service) {
                            return ActionChip(
                              onPressed: () => _openCategory(
                                category,
                                ref,
                                initialServiceType: service,
                              ),
                              backgroundColor: AppTheme.backgroundOlive
                                  .withValues(alpha: 0.82),
                              side: BorderSide(
                                color: AppTheme.accentMustard.withValues(
                                  alpha: 0.35,
                                ),
                              ),
                              label: Text(
                                service,
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                  fontSize: 12,
                                ),
                              ),
                            );
                          })
                          .toList(growable: false),
                    ),
                  ),
                ],
              );
            })
            .toList(growable: false),
      ),
    );
  }

  /// Tüm ana kategorileri ilk yüklemede gösterir. Müşteri hizmet alanının
  /// sistemde olup olmadığını görmek için ek bir düğmeye basmak zorunda kalmaz.
  Widget _buildCategoryGrid(
    List<Map<String, dynamic>> list, {
    required Map<String, CategoryAvailabilityInfo> availabilityMap,
    required CategoryAvailabilityService availabilityService,
  }) {
    final ordered = _orderCategoriesForHome(list);
    return _buildCategoryGridView(
      ordered,
      availabilityMap: availabilityMap,
      availabilityService: availabilityService,
    );
  }

  /// Firestore listesi ada göre sıralı gelir; ana sayfada ilk görünenler
  /// varsayılan (canonical) sıradaki en çok kullanılan hizmetler olsun.
  List<Map<String, dynamic>> _orderCategoriesForHome(
    List<Map<String, dynamic>> list,
  ) => orderHomeCategories(list, getDefaultCategories());

  Widget _buildCategoryGridView(
    List<Map<String, dynamic>> list, {
    required Map<String, CategoryAvailabilityInfo> availabilityMap,
    required CategoryAvailabilityService availabilityService,
  }) {
    if (list.isEmpty) {
      return Center(
        child: Padding(
          padding: EdgeInsets.all(20.w),
          child: Text('Henüz kategori bulunmuyor'),
        ),
      );
    }

    final isCompactGrid = MediaQuery.sizeOf(context).width < 720;

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: list.length,
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: isCompactGrid ? 1 : 4,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: isCompactGrid ? 1.42 : 0.98,
      ),
      itemBuilder: (context, index) {
        final cat = list[index];
        final iconName =
            cat['icon']?.toString() ??
            _getIconNameForCategory(cat['name']?.toString() ?? '');
        final iconData = _getIconFromString(iconName);
        final imageAsset = CategoryImageAssets.resolve(cat);
        final availability = availabilityService.lookupAvailability(
          availabilityMap,
          cat,
        );
        final isDisabled =
            !availability.available &&
            availability.badge != CategoryAvailabilityBadge.locationMissing;
        final serviceTypes =
            JobIntakeConfig.resolveCategory(cat['name']?.toString() ?? '')
                .serviceTypes
                .where((service) {
                  final normalized = service.trim().toLowerCase();
                  return normalized.isNotEmpty && normalized != 'diğer';
                })
                .toList(growable: false);

        return InkWell(
          onTap: isDisabled
              ? () {
                  showThemedSnackBar(
                    context,
                    availability.message ??
                        CategoryAvailabilityInfo.normalUnavailableMessage,
                    type: FeedbackType.error,
                  );
                }
              : () => _showCategoryStorefront(cat, ref),
          borderRadius: BorderRadius.circular(16),
          child: Opacity(
            opacity: isDisabled ? 0.55 : 1,
            child: Container(
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
                ),
                boxShadow: [
                  BoxShadow(
                    color: AppTheme.backgroundOlive.withValues(alpha: 0.18),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        ClipRRect(
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.circular(15),
                          ),
                          child: imageAsset == null
                              ? ColoredBox(
                                  color: AppTheme.accentMustard.withValues(
                                    alpha: 0.16,
                                  ),
                                  child: Icon(
                                    iconData,
                                    color: AppTheme.textCream,
                                    size: 30,
                                  ),
                                )
                              : Image.asset(
                                  imageAsset,
                                  fit: BoxFit.cover,
                                  filterQuality: FilterQuality.medium,
                                  errorBuilder: (_, __, ___) => ColoredBox(
                                    color: AppTheme.accentMustard.withValues(
                                      alpha: 0.16,
                                    ),
                                    child: Icon(
                                      iconData,
                                      color: AppTheme.textCream,
                                      size: 30,
                                    ),
                                  ),
                                ),
                        ),
                        // "Aktif" ve "keşif gerekli" operasyon rozetleri
                        // müşterinin satın alma kararına yardımcı olmuyor.
                        // Yalnız gerçekten kullanılamayan kategori için uyarı
                        // göster; diğer durumları kartın aksiyonu yönetir.
                        if (availability.badge ==
                            CategoryAvailabilityBadge.unavailable)
                          Positioned(
                            top: 6,
                            right: 6,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 3,
                              ),
                              decoration: BoxDecoration(
                                color: AppTheme.backgroundOlive.withValues(
                                  alpha: 0.88,
                                ),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: _badgeColor(availability.badge),
                                ),
                              ),
                              child: Text(
                                availability.badgeLabel,
                                style: TextStyle(
                                  color: _badgeColor(availability.badge),
                                  fontSize: 9,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  Container(
                    height: isCompactGrid ? 112 : 98,
                    decoration: BoxDecoration(
                      color: AppTheme.backgroundOlive.withValues(alpha: 0.96),
                      borderRadius: const BorderRadius.vertical(
                        bottom: Radius.circular(15),
                      ),
                      border: Border(
                        top: BorderSide(
                          color: AppTheme.accentMustard.withValues(alpha: 0.3),
                        ),
                      ),
                    ),
                    child: Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: isCompactGrid ? 14 : 10,
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            cat['name']?.toString() ?? '',
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontSize: 16,
                              height: 1.12,
                              fontWeight: FontWeight.w900,
                              letterSpacing: 0.1,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            serviceTypes.take(3).join(' • '),
                            textAlign: TextAlign.center,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: AppTheme.textCream.withValues(alpha: 0.62),
                              fontSize: isCompactGrid ? 12 : 11.5,
                              height: 1.2,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${serviceTypes.length} hizmeti gör →',
                            style: TextStyle(
                              color: AppTheme.accentMustard,
                              fontSize: isCompactGrid ? 11.5 : 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Color _badgeColor(CategoryAvailabilityBadge badge) {
    switch (badge) {
      case CategoryAvailabilityBadge.active:
        return const Color(0xFF7FA35A);
      case CategoryAvailabilityBadge.discoveryRequired:
        return AppTheme.accentMustard;
      case CategoryAvailabilityBadge.unavailable:
        return Colors.orange.shade300;
      case CategoryAvailabilityBadge.locationMissing:
        return AppTheme.secondaryGrey;
    }
  }

  Widget _buildProviderCardFromSearchResult(
    MarketplaceProviderSearchResult provider,
  ) {
    final displayName = provider.displayName;
    final profession = provider.profession ?? 'Uzman';
    final rating = provider.rating ?? 0.0;
    final locationParts = [
      if ((provider.district ?? '').isNotEmpty) provider.district,
      if ((provider.city ?? '').isNotEmpty) provider.city,
    ].join(' / ');

    return Card(
      elevation: 0,
      color: AppTheme.surfaceOlive,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: AppTheme.secondaryGrey.withOpacity(0.3)),
      ),
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: AppTheme.accentMustard.withOpacity(0.2),
          child: Text(
            displayName.isNotEmpty ? displayName[0].toUpperCase() : 'U',
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        title: Text(
          displayName,
          style: TextStyle(
            fontWeight: FontWeight.bold,
            color: AppTheme.textCream,
          ),
        ),
        subtitle: Text(
          locationParts.isNotEmpty
              ? '$profession · $locationParts'
              : profession,
          style: TextStyle(
            color: AppTheme.textCream.withOpacity(0.7),
            fontSize: 12,
          ),
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.star, color: AppTheme.accentMustard, size: 16),
            SizedBox(width: 4.w),
            Text(
              rating.toStringAsFixed(1),
              style: TextStyle(
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
          ],
        ),
        onTap: () {
          final args = provider.toSafeNavigationArgs();
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (context) =>
                  ProProfileScreen(providerId: args['providerId'] as String),
            ),
          );
        },
      ),
    );
  }

  Widget _buildEmptyState() {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(40.w),
        child: Column(
          children: [
            Icon(Icons.search_off, size: 60, color: AppTheme.secondaryGrey),
            SizedBox(height: 16.h),
            Text(
              "Sonuç bulunamadı. Farklı bir hizmet veya konum deneyin.",
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.8),
                fontSize: 16,
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showLocationPicker(WidgetRef ref, {VoidCallback? onLocationSaved}) {
    final currentUserAsync = ref.read(currentUserModelProvider.future);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: FutureBuilder(
          future: currentUserAsync,
          builder: (context, snapshot) {
            final user = snapshot.data;
            final currentCity = user?.city ?? "";
            final currentDistrict = user?.district ?? "";
            final savedAddress = user?.address ?? "";

            return Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      "Konum Seç",
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.textCream,
                      ),
                    ),
                    IconButton(
                      icon: Icon(Icons.close, color: AppTheme.textCream),
                      onPressed: () => Navigator.pop(context),
                    ),
                  ],
                ),
                SizedBox(height: 16.h),

                // Kayıtlı Adres Kartı
                if (savedAddress.isNotEmpty ||
                    (currentCity.isNotEmpty && currentDistrict.isNotEmpty))
                  Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: kNavyBlue,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.accentMustard,
                        width: 1.5,
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: EdgeInsets.all(10.w),
                          decoration: BoxDecoration(
                            color: AppTheme.accentMustard.withOpacity(0.2),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.home_rounded,
                            color: AppTheme.accentMustard,
                            size: 24,
                          ),
                        ),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                "Adresim",
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                  fontWeight: FontWeight.bold,
                                  fontSize: 16,
                                ),
                              ),
                              SizedBox(height: 4.h),
                              Text(
                                savedAddress.isNotEmpty
                                    ? savedAddress
                                    : "$currentDistrict, $currentCity",
                                style: TextStyle(
                                  color: AppTheme.textCream.withOpacity(0.8),
                                  fontSize: 13,
                                ),
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        Icon(
                          Icons.check_circle,
                          color: AppTheme.accentMustard,
                          size: 24,
                        ),
                      ],
                    ),
                  ),

                SizedBox(height: 16.h),

                // Yeni Adres Ekle
                InkWell(
                  onTap: () {
                    Navigator.pop(context);
                    _onItemTapped(_accountIndex); // Profil sayfasına git
                    // Bir süre sonra adres ekranına yönlendir
                    Future.delayed(const Duration(milliseconds: 300), () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => const AddressScreen(),
                        ),
                      );
                    });
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.4),
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: EdgeInsets.all(10.w),
                          decoration: BoxDecoration(
                            color: AppTheme.secondaryGrey.withOpacity(0.2),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.add_location_alt_outlined,
                            color: AppTheme.textCream,
                            size: 24,
                          ),
                        ),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: Text(
                            "Adres Ekle / Düzenle",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w600,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        Icon(
                          Icons.arrow_forward_ios,
                          color: AppTheme.textCream.withOpacity(0.5),
                          size: 16,
                        ),
                      ],
                    ),
                  ),
                ),

                SizedBox(height: 12.h),

                // Konum Değiştir (Il/Ilce)
                InkWell(
                  onTap: () {
                    Navigator.pop(context);
                    _showCityDistrictPicker(ref, onSaved: onLocationSaved);
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.4),
                      ),
                    ),
                    child: Row(
                      children: [
                        Container(
                          padding: EdgeInsets.all(10.w),
                          decoration: BoxDecoration(
                            color: AppTheme.secondaryGrey.withOpacity(0.2),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.location_city_outlined,
                            color: AppTheme.textCream,
                            size: 24,
                          ),
                        ),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: Text(
                            "İzmir İlçesi Seç",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w600,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        Icon(
                          Icons.arrow_forward_ios,
                          color: AppTheme.textCream.withOpacity(0.5),
                          size: 16,
                        ),
                      ],
                    ),
                  ),
                ),

                SizedBox(height: 20.h),
              ],
            );
          },
        ),
      ),
    );
  }

  void _showCityDistrictPicker(WidgetRef ref, {VoidCallback? onSaved}) {
    final currentUserAsync = ref.read(currentUserModelProvider.future);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: FutureBuilder(
          future: currentUserAsync,
          builder: (context, snapshot) {
            final user = snapshot.data;
            final location = TurkishCities.normalizeLocationPair(
              city: user?.city,
              district: user?.district,
            );
            const currentCity = 'İzmir';
            final currentDistrict = location.city == currentCity
                ? (location.district ?? '')
                : (_guestCity == currentCity
                      ? (_guestDistrict?.trim() ?? '')
                      : '');
            final districtsForSelectedCity = TurkishCities.districtsForCity(
              currentCity,
            );

            const selectedCity = currentCity;
            String selectedDistrict = currentDistrict.isNotEmpty
                ? currentDistrict
                : (districtsForSelectedCity.isNotEmpty
                      ? districtsForSelectedCity.first
                      : '');

            return StatefulBuilder(
              builder: (context, setModalState) {
                return Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          "İzmir İlçe Seç",
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textCream,
                          ),
                        ),
                        IconButton(
                          icon: Icon(Icons.close, color: AppTheme.textCream),
                          onPressed: () => Navigator.pop(context),
                        ),
                      ],
                    ),
                    SizedBox(height: 20.h),

                    // İlçe Seçimi
                    Text(
                      "İlçe",
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.textCream,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    SizedBox(
                      height: 150,
                      child: ListView.builder(
                        itemCount: TurkishCities.districtsForCity(
                          selectedCity,
                        ).length,
                        itemBuilder: (context, index) {
                          final district = TurkishCities.districtsForCity(
                            selectedCity,
                          )[index];
                          final isSelected = district == selectedDistrict;
                          return InkWell(
                            onTap: () {
                              setModalState(() {
                                selectedDistrict = district;
                              });
                            },
                            child: Container(
                              padding: EdgeInsets.symmetric(
                                horizontal: 16,
                                vertical: 12,
                              ),
                              margin: const EdgeInsets.only(bottom: 4),
                              decoration: BoxDecoration(
                                color: isSelected
                                    ? kNavyBlue
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(
                                  color: isSelected
                                      ? kNavyBlue
                                      : AppTheme.secondaryGrey.withOpacity(0.3),
                                ),
                              ),
                              child: Text(
                                district,
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                  fontWeight: isSelected
                                      ? FontWeight.bold
                                      : FontWeight.normal,
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),

                    SizedBox(height: 20.h),

                    // Kaydet Butonu
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () async {
                          try {
                            final firestoreService = ref.read(
                              firestoreServiceProvider,
                            );
                            if (user != null) {
                              final updatedUser = user.copyWith(
                                city: selectedCity,
                                district: selectedDistrict,
                                updatedAt: DateTime.now(),
                              );
                              await firestoreService.updateUser(updatedUser);
                              ref.invalidate(currentUserModelProvider);
                              ref.invalidate(
                                customerCategoryAvailabilityProvider,
                              );

                              if (context.mounted) {
                                Navigator.pop(context);
                                showThemedSnackBar(
                                  context,
                                  "Konum güncellendi!",
                                  type: FeedbackType.success,
                                );
                                onSaved?.call();
                              }
                            } else {
                              await _saveGuestLocation(
                                city: selectedCity,
                                district: selectedDistrict,
                              );
                              ref.invalidate(
                                customerCategoryAvailabilityProvider,
                              );
                              if (context.mounted) {
                                Navigator.pop(context);
                                showThemedSnackBar(
                                  context,
                                  "Konum kaydedildi!",
                                  type: FeedbackType.success,
                                );
                                onSaved?.call();
                              }
                            }
                          } catch (e) {
                            if (context.mounted) {
                              showThemedSnackBar(
                                context,
                                "Hata: ${e.toString()}",
                                type: FeedbackType.error,
                              );
                            }
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.accentMustard,
                          padding: EdgeInsets.symmetric(vertical: 16),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: Text(
                          "Konumu Kaydet",
                          style: TextStyle(
                            color: AppTheme.backgroundOlive,
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }

  void _showMultiAddressPicker(WidgetRef ref) {
    final currentUserAsync = ref.read(currentUserModelProvider.future);
    // Misafirde listCustomerSavedAddresses her zaman 'unauthenticated' ile
    // reddeder (kayıtlı adresler bir hesaba ait) — bu durumda çağrıyı hiç
    // yapmadan boş listeyle devam ediyoruz ki aşağıdaki FutureBuilder
    // sonsuza kadar dönmesin ve misafir doğrudan İl/İlçe + yeni adres
    // formuna geçebilsin.
    final savedAddressesFuture = FirebaseAuth.instance.currentUser == null
        ? Future.value(<String, dynamic>{'addresses': []})
        : _integrityService.listSavedAddresses();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.of(context).viewInsets.bottom + 20,
          left: 20,
          right: 20,
          top: 20,
        ),
        child: FutureBuilder<List<dynamic>>(
          future: Future.wait([currentUserAsync, savedAddressesFuture]),
          builder: (context, snapshot) {
            if (!snapshot.hasData) {
              return const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator()),
              );
            }
            final user = snapshot.data![0] as UserModel?;
            final addressPayload = Map<String, dynamic>.from(
              snapshot.data![1] as Map,
            );
            final currentCity = user?.city ?? 'İstanbul';
            final currentDistrict = user?.district ?? '';
            final rawList = (addressPayload['addresses'] as List?) ?? [];
            final savedAddresses = <AddressModel>[];
            for (final item in rawList) {
              if (item is! Map) continue;
              final map = Map<String, dynamic>.from(item);
              if (!CustomerSavedAddressMapper.isActive(map)) continue;
              savedAddresses.add(
                CustomerSavedAddressMapper.fromCallableMap(
                  map,
                  isDefault: CustomerSavedAddressMapper.matchesUserProfile(
                    CustomerSavedAddressMapper.fromCallableMap(map),
                    user?.city,
                    user?.district,
                    user?.address,
                  ),
                ),
              );
            }
            if (savedAddresses.isEmpty) {
              savedAddresses.addAll(user?.savedAddresses ?? []);
            }

            return Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      "Konum Seçiniz",
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.textCream,
                      ),
                    ),
                    IconButton(
                      icon: Icon(Icons.close, color: AppTheme.textCream),
                      onPressed: () => Navigator.pop(context),
                    ),
                  ],
                ),
                SizedBox(height: 20.h),

                if (savedAddresses.isNotEmpty) ...[
                  Text(
                    "Kayıtlı Adresler",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.7),
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  SizedBox(height: 10.h),
                  ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: 300.h),
                    child: ListView.builder(
                      shrinkWrap: true,
                      itemCount: savedAddresses.length,
                      itemBuilder: (context, index) {
                        final address = savedAddresses[index];
                        final isSelected = address.isDefault;

                        return InkWell(
                          onTap: () async {
                            if (!isSelected && user != null) {
                              try {
                                final updatedUser = user.copyWith(
                                  city: address.city,
                                  district: address.district,
                                  address: address.fullAddress,
                                );

                                await ref
                                    .read(firestoreServiceProvider)
                                    .updateUser(updatedUser);
                                ref.invalidate(currentUserModelProvider);
                                ref.invalidate(
                                  customerCategoryAvailabilityProvider,
                                );

                                if (context.mounted) {
                                  Navigator.pop(context);
                                  showThemedSnackBar(
                                    context,
                                    "Konum değiştirildi: ${address.title}",
                                    type: FeedbackType.success,
                                  );
                                }
                              } catch (e) {
                                if (context.mounted) {
                                  showThemedSnackBar(
                                    context,
                                    SafeUserError.messageFor(
                                      e,
                                      fallback:
                                          SafeUserError.generalActionFailure,
                                    ),
                                    type: FeedbackType.error,
                                  );
                                }
                              }
                            } else {
                              Navigator.pop(context);
                            }
                          },
                          child: Container(
                            margin: EdgeInsets.only(bottom: 10.h),
                            padding: EdgeInsets.all(12.w),
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppTheme.accentMustard.withOpacity(0.2)
                                  : AppTheme.surfaceOlive,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: isSelected
                                    ? AppTheme.accentMustard
                                    : AppTheme.secondaryGrey.withOpacity(0.3),
                              ),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  address.title.toLowerCase().contains('iş')
                                      ? Icons.work
                                      : Icons.home,
                                  color: isSelected
                                      ? AppTheme.accentMustard
                                      : AppTheme.textCream.withOpacity(0.7),
                                ),
                                SizedBox(width: 12.w),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        address.title,
                                        style: TextStyle(
                                          color: AppTheme.textCream,
                                          fontWeight: FontWeight.bold,
                                          fontSize: 15,
                                        ),
                                      ),
                                      Text(
                                        "${address.district} / ${address.city}",
                                        style: TextStyle(
                                          color: AppTheme.textCream.withOpacity(
                                            0.7,
                                          ),
                                          fontSize: 13,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                if (isSelected)
                                  Icon(
                                    Icons.check_circle,
                                    color: AppTheme.accentMustard,
                                    size: 20,
                                  ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ] else ...[
                  Container(
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.accentMustard.withOpacity(0.5),
                      ),
                    ),
                    child: Row(
                      children: [
                        Icon(Icons.location_on, color: AppTheme.accentMustard),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: Text(
                            "$currentDistrict, $currentCity (Varsayılan)",
                            style: TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],

                SizedBox(height: 16.h),

                InkWell(
                  onTap: () {
                    Navigator.pop(context);
                    Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const AddressScreen()),
                    );
                  },
                  borderRadius: BorderRadius.circular(12),
                  child: Container(
                    width: double.infinity,
                    padding: EdgeInsets.all(16.w),
                    decoration: BoxDecoration(
                      color: AppTheme.surfaceOlive,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppTheme.secondaryGrey.withOpacity(0.4),
                      ),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: EdgeInsets.all(8.w),
                              decoration: BoxDecoration(
                                color: AppTheme.secondaryGrey.withOpacity(0.2),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                Icons.edit_location_alt,
                                color: AppTheme.textCream,
                                size: 20,
                              ),
                            ),
                            SizedBox(width: 12.w),
                            Text(
                              "Adresleri Yönet / Yeni Ekle",
                              style: TextStyle(
                                color: AppTheme.textCream,
                                fontWeight: FontWeight.w600,
                                fontSize: 15,
                              ),
                            ),
                          ],
                        ),
                        Icon(
                          Icons.arrow_forward_ios,
                          color: AppTheme.textCream.withOpacity(0.5),
                          size: 16,
                        ),
                      ],
                    ),
                  ),
                ),

                SizedBox(height: 12.h),

                InkWell(
                  onTap: () {
                    Navigator.pop(context);
                    _showCityDistrictPicker(ref);
                  },
                  child: Padding(
                    padding: const EdgeInsets.all(8.0),
                    child: Center(
                      child: Text(
                        "Sadece İl/İlçe Değiştir",
                        style: TextStyle(
                          color: AppTheme.textCream.withOpacity(0.6),
                          decoration: TextDecoration.underline,
                        ),
                      ),
                    ),
                  ),
                ),

                SizedBox(height: 20.h),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _ActiveEmergencyHomeCard extends StatelessWidget {
  const _ActiveEmergencyHomeCard({required this.jobId, required this.category});

  final String jobId;
  final String category;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => EmergencyJobWaitingScreen(jobId: jobId),
            ),
          );
        },
        borderRadius: BorderRadius.circular(16),
        child: Container(
          width: double.infinity,
          padding: EdgeInsets.all(16.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: AppTheme.accentMustard.withValues(alpha: 0.55),
            ),
          ),
          child: Row(
            children: [
              Container(
                padding: EdgeInsets.all(10.w),
                decoration: BoxDecoration(
                  color: AppTheme.accentMustard.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.flash_on_rounded,
                  color: AppTheme.accentMustard,
                ),
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      EmergencyJobUx.waitingTitle,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      category,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.75),
                        fontSize: 13,
                      ),
                    ),
                    SizedBox(height: 6.h),
                    Text(
                      EmergencyJobUx.waitingStatusLabel,
                      style: TextStyle(
                        color: AppTheme.accentMustard,
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.arrow_forward_ios_rounded,
                color: AppTheme.textCream.withValues(alpha: 0.65),
                size: 16,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class CampaignDetailScreen extends StatelessWidget {
  const CampaignDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Kampanya Detayı',
      ),
      body: Padding(
        padding: EdgeInsets.all(24.w),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            SizedBox(height: 16.h),
            Center(
              child: Image.asset(
                AppConstants.logoPath,
                width: 160,
                height: 160,
                fit: BoxFit.contain,
              ),
            ),
            SizedBox(height: 24.h),
            Text(
              "%20 Tanışma Fırsatı",
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 22,
                fontWeight: FontWeight.bold,
              ),
              textAlign: TextAlign.center,
            ),
            SizedBox(height: 12.h),
            Text(
              "İlk hizmet talebinde %20 indirim. Güvenli ödeme, Cleanza kasada; iş tamamlanınca onay ver, ödeme ustaya aktarılsın.",
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.9),
                fontSize: 14,
                height: 1.5,
              ),
              textAlign: TextAlign.center,
            ),
            SizedBox(height: 20.h),
            Container(
              padding: EdgeInsets.all(16.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppTheme.accentMustard.withOpacity(0.5),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(Icons.lock_outline, color: AppTheme.accentMustard),
                      SizedBox(width: 8.w),
                      Text(
                        "Güvenli Kasada Ödeme",
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    "Ödeme Cleanza kasada bloke; iş bitince onayla, ustaya aktaralım. İtiraz durumunda fiziki keşif süreci başlatılır.",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.9),
                      height: 1.5,
                    ),
                  ),
                  SizedBox(height: 12.h),
                  Row(
                    children: [
                      Icon(
                        Icons.verified_user_outlined,
                        color: AppTheme.accentMustard,
                      ),
                      SizedBox(width: 8.w),
                      Text(
                        "Doğrulanmış Ustalar",
                        style: TextStyle(
                          color: AppTheme.textCream,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 8.h),
                  Text(
                    "Kimlik ve profil kontrolü tamamlanmış bağımsız hizmet sağlayıcılar.",
                    style: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.9),
                      height: 1.5,
                    ),
                  ),
                ],
              ),
            ),
            const Spacer(),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => Navigator.pop(context),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text("Anladım"),
              ),
            ),
            SizedBox(height: 12.h),
          ],
        ),
      ),
    );
  }
}

// --- MESAJLAR EKRANI ---
class ChatListScreen extends ConsumerWidget {
  const ChatListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      return Container(
        color: AppTheme.backgroundOlive,
        child: Center(
          child: Text(
            'Giriş yapmalısınız',
            style: TextStyle(color: AppTheme.textCream),
          ),
        ),
      );
    }

    final chatsAsync = ref.watch(userChatsProvider(currentUser.uid));

    final colorScheme = Theme.of(context).colorScheme;
    // embedded (no own Scaffold/AppBar): this screen is always rendered as
    // the 'messages' tab body inside AdaptiveWorkspaceShell, which already
    // provides its own AppBar — an inner Scaffold+CleanzaWorkspaceAppBar here
    // duplicated the header (same bug already fixed for the provider
    // workspace's messages tab).
    return Container(
      color: colorScheme.background,
      child: chatsAsync.when(
        data: (chats) {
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
                      color: AppTheme.accentMustard.withOpacity(0.8),
                    ),
                    SizedBox(height: 16.h),
                    Text(
                      "Henüz mesaj yok",
                      style: TextStyle(
                        color: colorScheme.onBackground.withOpacity(0.85),
                        fontSize: 16,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    Text(
                      "Mesajlarınız burada görünecek",
                      style: TextStyle(
                        color: colorScheme.onBackground.withOpacity(0.65),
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
              final participants = List<String>.from(
                chat['participants'] ?? [],
              );
              final otherUserId = participants.firstWhere(
                (id) => id != currentUser.uid,
              );
              final lastMessage = chat['lastMessage'] as String? ?? '';
              final lastMessageTime = chat['lastMessageTime'] as Timestamp?;
              final lastMessageSenderId =
                  chat['lastMessageSenderId'] as String?;
              final jobId = chat['jobId'] as String?;

              // Diğer kullanıcının bilgilerini çek
              final otherUserAsync = ref.watch(userByIdProvider(otherUserId));

              return otherUserAsync.when(
                data: (otherUser) {
                  final otherUserName = PublicDisplayName.forUser(
                    otherUser,
                    fallback: otherUser?.hasProviderCapability == true
                        ? PublicDisplayName.providerFallback
                        : PublicDisplayName.customerFallback,
                  );
                  final isUnread = lastMessageSenderId != currentUser.uid;

                  String timeText = '';
                  if (lastMessageTime != null) {
                    final time = lastMessageTime.toDate();
                    final now = DateTime.now();
                    final diff = now.difference(time);

                    if (diff.inDays == 0) {
                      timeText =
                          '${time.hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
                    } else if (diff.inDays == 1) {
                      timeText = 'Dün';
                    } else if (diff.inDays < 7) {
                      timeText = '${diff.inDays} gün önce';
                    } else {
                      timeText = '${time.day}/${time.month}/${time.year}';
                    }
                  }

                  return _buildChatItem(
                    context,
                    ref,
                    otherUserId,
                    otherUserName,
                    otherUser?.profession ?? 'İş',
                    lastMessage,
                    timeText,
                    isUnread,
                    jobId,
                  );
                },
                loading: () => const ListTile(
                  leading: CircularProgressIndicator(),
                  title: Text('Yükleniyor...'),
                ),
                error: (_, __) => ListTile(
                  leading: const Icon(Icons.error),
                  title: const Text('Kullanıcı bilgisi alınamadı'),
                ),
              );
            },
          );
        },
        loading: () => Center(child: CircularProgressIndicator()),
        error: (err, stack) =>
            Center(child: Text('Sohbetler yüklenemedi: $err')),
      ),
    );
  }

  Widget _buildChatItem(
    BuildContext context,
    WidgetRef ref,
    String userId,
    String name,
    String job,
    String msg,
    String time,
    bool unread,
    String? jobId,
  ) {
    return ListTile(
      contentPadding: EdgeInsets.symmetric(vertical: 8, horizontal: 4),
      leading: Stack(
        children: [
          CircleAvatar(
            radius: 28,
            backgroundColor: AppTheme.accentMustard.withOpacity(0.18),
            child: Text(
              name[0],
              style: TextStyle(
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),
          ),
          if (unread)
            Positioned(
              right: 0,
              top: 0,
              child: Container(
                width: 12,
                height: 12,
                decoration: BoxDecoration(
                  color: Colors.red.shade400,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppTheme.surfaceOlive, width: 2),
                ),
              ),
            ),
        ],
      ),
      title: Text(
        name,
        style: TextStyle(
          fontWeight: FontWeight.bold,
          color: AppTheme.textCream,
        ),
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            job,
            style: TextStyle(
              color: AppTheme.textCream.withOpacity(0.6),
              fontSize: 11,
            ),
          ),
          SizedBox(height: 2.h),
          Text(
            msg,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: unread
                  ? AppTheme.textCream
                  : AppTheme.textCream.withOpacity(0.65),
              fontWeight: unread ? FontWeight.bold : FontWeight.normal,
            ),
          ),
        ],
      ),
      trailing: Text(
        time,
        style: TextStyle(
          color: AppTheme.textCream.withOpacity(0.6),
          fontSize: 12,
        ),
      ),
      onTap: () {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (context) => ChatDetailScreen(
              receiverId: userId,
              receiverName: name,
              jobId: jobId,
            ),
          ),
        );
      },
    );
  }
}

/// Reports whether an embedded [Navigator] has anything pushed beyond its
/// root route, so an ancestor shell can hide chrome that would otherwise
/// duplicate the pushed screen's own app bar.
class _DepthNavigatorObserver extends NavigatorObserver {
  _DepthNavigatorObserver({required this.onDepthChanged});

  final ValueChanged<bool> onDepthChanged;
  int _depth = 0;

  void _report() => onDepthChanged(_depth > 0);

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    // The observer outlives its Navigator: a fresh root route starts from zero.
    if (previousRoute == null) _depth = 0;
    if (previousRoute != null) _depth++;
    _report();
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (_depth > 0) _depth--;
    _report();
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (previousRoute != null && _depth > 0) _depth--;
    _report();
  }
}

// --- BİLDİRİMLER EKRANI ---
// Moved to lib/screens/notifications_list_screen.dart
