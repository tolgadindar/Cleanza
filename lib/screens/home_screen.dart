import 'package:flutter/material.dart';
import 'dart:async';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../models/address_model.dart';
import '../screens/address_screen.dart';
// Detay sayfası importu
import 'customer/best_providers_screen.dart';
import 'customer/customer_price_research_screen.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../features/job_create/job_intake_registry.dart';
import '../widgets/assistant/cleanza_assistant_launcher.dart';
import '../widgets/assistant/cleanza_assistant_role.dart';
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
import '../core/shell/adaptive_workspace_shell.dart';
import '../core/shell/shell_navigation.dart';
import '../core/shell/workspace_destinations.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/users/public_display_name.dart';
import '../utils/feedback_utils.dart';
import '../core/marketplace/emergency_job_ux.dart';
import '../core/marketplace/job_status_mapper.dart';
import '../core/search/customer_home_search.dart';
import '../core/search/marketplace_provider_search_result.dart';
import '../core/customer/customer_saved_address_mapper.dart';
import '../services/customer_integrity_service.dart';
import '../core/marketplace/category_availability_service.dart';
import '../core/presentation/category_image_assets.dart';
import '../features/customer/category_availability_provider.dart';
import '../widgets/customer/customer_home_sections.dart';
import '../widgets/notification_bell_button.dart';
import 'customer_active_flow_screen.dart';
import 'customer_project_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({
    super.key,
    this.initialDestinationId,
    this.openNestedOnStart,
  });

  /// Catalog destination id: home | active_job | project | messages | account
  final String? initialDestinationId;

  /// Optional nested page opened after first frame (preserves shell + back).
  final WorkspaceNestedOpen? openNestedOnStart;

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen>
    with WorkspaceLegalGateMixin {
  int _selectedIndex = 0;
  Widget? _nestedPage;
  String? _nestedTitle;
  bool _startedNested = false;

  List<WorkspaceDestination> get _destinations =>
      WorkspaceDestinationCatalog.forKind(WorkspaceKind.customer);

  @override
  void initState() {
    super.initState();
    final initialId = widget.initialDestinationId?.trim();
    if (initialId != null && initialId.isNotEmpty) {
      final idx = _destinations.indexWhere((d) => d.id == initialId);
      if (idx >= 0) _selectedIndex = idx;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      debugPrint('CUSTOMER_HOME_VISUALS_LOADED');
      if (!_startedNested && widget.openNestedOnStart != null) {
        _startedNested = true;
        _openNested(widget.openNestedOnStart!);
      }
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

  void _openNested(WorkspaceNestedOpen open) {
    setState(() {
      if (open.selectDestinationId != null) {
        final idx = _destinations.indexWhere(
          (d) => d.id == open.selectDestinationId,
        );
        if (idx >= 0) _selectedIndex = idx;
      }
      _nestedPage = open.page;
      _nestedTitle = open.title;
    });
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
    setState(() => _selectedIndex = index);
  }

  bool get _isDetailDestination {
    if (_nestedPage != null) return true;
    final dest =
        _destinations[_selectedIndex.clamp(0, _destinations.length - 1)];
    // Aktif İşim / Projem are primary destinations but behave as detail surfaces
    // (project-focused) — show back to Ana Sayfa while keeping customer nav.
    return dest.id == 'active_job' || dest.id == 'project';
  }

  void _onShellBack() {
    if (_nestedPage != null) {
      _clearNested();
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
        return Navigator(
          key: const ValueKey('customer_active_job_nav'),
          onGenerateRoute: (_) => MaterialPageRoute<void>(
            builder: (_) => const CustomerActiveFlowScreen(embedded: true),
          ),
        );
      case 'project':
        return const CustomerProjectScreen(embedded: true);
      case 'messages':
        return const ChatListScreen();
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
    final destinations = _destinations;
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
  int _computePendingPaymentCount(WidgetRef ref) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) return 0;
    final jobsAsync = ref.watch(customerJobsProvider(currentUser.uid));
    return jobsAsync.when(
      data: (jobs) => jobs.where((job) {
        final status = JobStatusMapper.normalize(job.firestoreStatus);
        return status == JobStatusValue.paymentPending &&
            (job.paymentStatus == PaymentStatus.pending ||
                job.paymentStatus == PaymentStatus.odemeAlinmadi);
      }).length,
      loading: () => 0,
      error: (_, __) => 0,
    );
  }

  Widget _buildHomeContent(WidgetRef ref) {
    final isSearching = _searchKeyword.trim().length >= 2;
    final usesBottomBar =
        ShellBreakpoints.modeForWidth(MediaQuery.sizeOf(context).width) ==
        ShellNavMode.bottomBar;

    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(24, 20, 24, usesBottomBar ? 112 : 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // --- BAŞLIK BLOĞU: renkli, degradeli kart içinde ---
            Container(
              width: double.infinity,
              padding: EdgeInsets.all(18.w),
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
                          'Hangi hizmete ihtiyacınız var?',
                          style: TextStyle(
                            fontSize: 22.sp,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.textCream,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Burada işiniz kayıtlı, güvenli ve kontrol altında.',
                          style: TextStyle(
                            fontSize: 14.sp,
                            color: AppTheme.secondaryGrey,
                          ),
                        ),

                        Consumer(
                          builder: (context, ref, _) {
                            final pendingPaymentCount =
                                _computePendingPaymentCount(ref);
                            if (pendingPaymentCount <= 0) {
                              return const SizedBox.shrink();
                            }
                            return Padding(
                              padding: EdgeInsets.only(top: 16.h),
                              child: InkWell(
                                onTap: () =>
                                    _onItemTapped(1), // İşlerim sekmesine git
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

                        SizedBox(height: 20.h),
                        _buildSearchBar(),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            SizedBox(height: 24.h),

            if (!isSearching) ...[
              // Sıralama: müşteri önce güven unsurlarını (Cleanza güvencesi)
              // ve acil usta çağırma seçeneğini görür; kategori ızgarası
              // (zaten arama çubuğuyla erişilebilir olduğu için) en altta.
              CustomerHomeSections.trustCards(),
              SizedBox(height: 24.h),
              _buildEmergencyCard(),
              SizedBox(height: 16.h),
              _buildActiveEmergencyRequests(ref),
              SizedBox(height: 24.h),
              CustomerHomeSections.priceResearchEntry(
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => const CustomerPriceResearchScreen(),
                  ),
                ),
              ),
              _buildCampaignBanner(),
              SizedBox(height: 28.h),
              Text(
                'Hizmet kategorileri',
                style: TextStyle(
                  fontSize: 18.sp,
                  fontWeight: FontWeight.bold,
                  color: AppTheme.textCream,
                ),
              ),
              SizedBox(height: 16.h),
              Consumer(
                builder: (context, ref, _) {
                  final categoriesAsync = ref.watch(categoriesProvider);
                  return categoriesAsync.when(
                    data: (categories) {
                      final sourceCategories = categories.isEmpty
                          ? getDefaultCategories()
                          : categories;
                      final availabilityAsync = ref.watch(
                        customerCategoryAvailabilityProvider,
                      );
                      final availabilityMap =
                          availabilityAsync.valueOrNull ?? const {};
                      return _buildCategoryGrid(
                        sourceCategories,
                        availabilityMap: availabilityMap,
                        availabilityService: ref.read(
                          categoryAvailabilityServiceProvider,
                        ),
                      );
                    },
                    loading: () => _buildCategoryGrid(
                      getDefaultCategories(),
                      availabilityMap: const {},
                      availabilityService: ref.read(
                        categoryAvailabilityServiceProvider,
                      ),
                    ),
                    error: (err, stack) => _buildCategoryGrid(
                      getDefaultCategories(),
                      availabilityMap: const {},
                      availabilityService: ref.read(
                        categoryAvailabilityServiceProvider,
                      ),
                    ),
                  );
                },
              ),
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
                              style: const TextStyle(color: AppTheme.textCream),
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
                      _onItemTapped(4); // 4. index Profil sekmesidir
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
                                      const Icon(
                                        Icons.person,
                                        color: AppTheme.textCream,
                                        size: 30,
                                      ),
                                )
                              : const Icon(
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
                                  : (user?.city ?? "Konum: İl/İlçe seçin");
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

            // SAĞ KISIM: Bildirim İkonu
            const NotificationBellButton(),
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
          prefixIcon: const Icon(
            Icons.search_rounded,
            color: AppTheme.accentMustard,
          ),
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

  Widget _buildCampaignBanner() {
    return InkWell(
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const CampaignDetailScreen()),
      ),
      borderRadius: BorderRadius.circular(20),
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: AppTheme.accentMustard.withOpacity(0.6),
            width: 1.2,
          ),
          boxShadow: [
            BoxShadow(
              color: AppTheme.accentMustard.withOpacity(0.22),
              blurRadius: 14,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppTheme.accentMustard,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Text(
                      "%20 İNDİRİM",
                      style: TextStyle(
                        color: AppTheme.backgroundOlive,
                        fontWeight: FontWeight.bold,
                        fontSize: 10,
                      ),
                    ),
                  ),
                  SizedBox(height: 8.h),
                  const Text(
                    "İlk Hizmetinde\nTanışma Fırsatı",
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                      height: 1.2,
                    ),
                  ),
                  SizedBox(height: 10.h),
                  Container(
                    padding: EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppTheme.accentMustard,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      "Fırsatı Yakala",
                      style: TextStyle(
                        color: AppTheme.backgroundOlive,
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Icon(
              Icons.discount_outlined,
              color: AppTheme.textCream.withOpacity(0.16),
              size: 64,
            ),
          ],
        ),
      ),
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
      borderRadius: BorderRadius.circular(20),
      child: Container(
        width: double.infinity,
        padding: EdgeInsets.all(20.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: AppTheme.accentMustard.withOpacity(0.8),
            width: 1.2,
          ),
          boxShadow: [
            BoxShadow(
              color: AppTheme.backgroundOlive.withOpacity(0.28),
              blurRadius: 18,
              offset: const Offset(0, 10),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              padding: EdgeInsets.all(12.w),
              decoration: BoxDecoration(
                color: AppTheme.surfaceOlive,
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.flash_on_rounded,
                color: AppTheme.accentMustard,
                size: 28,
              ),
            ),
            SizedBox(width: 16.w),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Acil Usta Çağır',
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  SizedBox(height: 4.h),
                  Text(
                    'Ortalama 3 saatte kapında',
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

  Future<void> _openCategory(
    Map<String, dynamic> category,
    WidgetRef ref,
  ) async {
    try {
      final user = ref.read(currentUserModelProvider).value;
      final city = user?.city?.trim();
      final district = user?.district?.trim();
      if (city == null ||
          city.length < 2 ||
          district == null ||
          district.length < 2) {
        showThemedSnackBar(
          context,
          CategoryAvailabilityInfo.locationMissingMessage,
          type: FeedbackType.error,
        );
        _showLocationPicker(ref);
        return;
      }

      final availability = await ref
          .read(categoryAvailabilityServiceProvider)
          .checkCategoryAvailability(
            categoryName: category['name']?.toString() ?? '',
            categoryId: category['id']?.toString(),
            categoryMetadata: category,
            city: city,
            district: district,
          );

      if (!availability.available) {
        debugPrint(
          'CUSTOMER_CATEGORY_BLOCKED category=${category['name']} city=$city district=$district',
        );
        debugPrint(
          'CUSTOMER_JOB_FORM_ENTRY_BLOCKED category=${category['name']}',
        );
        if (!mounted) return;
        showThemedSnackBar(
          context,
          availability.message ??
              CategoryAvailabilityInfo.normalUnavailableMessage,
          type: FeedbackType.error,
        );
        ref.invalidate(customerCategoryAvailabilityProvider);
        return;
      }

      if (!mounted) return;
      debugPrint(
        'CUSTOMER_CATEGORY_OPENED category=${category['name']} city=$city district=$district',
      );
      final categoryId = category['id']?.toString() ?? '';
      final categoryName = category['name']?.toString() ?? '';
      final intakeConfig = JobIntakeRegistry.resolve(
        categoryId.isNotEmpty ? categoryId : categoryName,
      );
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (context) =>
              JobIntakeWizardScreen(categoryName: intakeConfig.label),
        ),
      );
    } catch (error) {
      debugPrint('CUSTOMER_HOME_SEARCH_ERROR categoryTap error=$error');
    }
  }

  Widget _buildCategoryGrid(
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

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: list.length,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 3,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: 0.85,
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
              : () => _openCategory(cat, ref),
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
                        if (availability.badge !=
                            CategoryAvailabilityBadge.locationMissing)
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
                  SizedBox(
                    height: 58.h,
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: 6.w),
                      child: Center(
                        child: Text(
                          cat['name']?.toString() ?? '',
                          textAlign: TextAlign.center,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 13.sp,
                            height: 1.12,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.1,
                          ),
                        ),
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
            style: const TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        title: Text(
          displayName,
          style: const TextStyle(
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
            const Icon(Icons.star, color: AppTheme.accentMustard, size: 16),
            SizedBox(width: 4.w),
            Text(
              rating.toStringAsFixed(1),
              style: const TextStyle(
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

  void _showLocationPicker(WidgetRef ref) {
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
                    const Text(
                      "Konum Seç",
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.textCream,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, color: AppTheme.textCream),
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
                    _onItemTapped(4); // Profil sayfasına git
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
                    _showCityDistrictPicker(ref);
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
                            "İl / İlçe Değiştir",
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

  void _showCityDistrictPicker(WidgetRef ref) {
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
            final currentCity = location.city ?? 'İstanbul';
            final currentDistrict = location.district ?? '';

            final cities = TurkishCities.allCities;
            final districtsForSelectedCity = TurkishCities.districtsForCity(
              currentCity,
            );

            String selectedCity = currentCity;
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
                        const Text(
                          "İl / İlçe Seç",
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.textCream,
                          ),
                        ),
                        IconButton(
                          icon: const Icon(
                            Icons.close,
                            color: AppTheme.textCream,
                          ),
                          onPressed: () => Navigator.pop(context),
                        ),
                      ],
                    ),
                    SizedBox(height: 20.h),

                    // Şehir Seçimi
                    const Text(
                      "Şehir",
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.textCream,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    SizedBox(
                      height: 200,
                      child: ListView.builder(
                        itemCount: cities.length,
                        itemBuilder: (context, index) {
                          final city = cities[index];
                          final isSelected = city == selectedCity;
                          return InkWell(
                            onTap: () {
                              setModalState(() {
                                selectedCity = city;
                                final districts =
                                    TurkishCities.districtsForCity(city);
                                selectedDistrict = districts.isNotEmpty
                                    ? districts.first
                                    : '';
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
                                city,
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

                    SizedBox(height: 16.h),

                    // İlçe Seçimi
                    const Text(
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
                        child: const Text(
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
          future: Future.wait([
            currentUserAsync,
            _integrityService.listSavedAddresses(),
          ]),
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
                    const Text(
                      "Konum Seçiniz",
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.textCream,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close, color: AppTheme.textCream),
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
                                // Hata sessizce geçilebilir veya loglanabilir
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
                        const Icon(
                          Icons.location_on,
                          color: AppTheme.accentMustard,
                        ),
                        SizedBox(width: 12.w),
                        Expanded(
                          child: Text(
                            "$currentDistrict, $currentCity (Varsayılan)",
                            style: const TextStyle(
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
                              child: const Icon(
                                Icons.edit_location_alt,
                                color: AppTheme.textCream,
                                size: 20,
                              ),
                            ),
                            SizedBox(width: 12.w),
                            const Text(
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
                child: const Icon(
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
                      style: const TextStyle(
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
                      style: const TextStyle(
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
                      const Icon(
                        Icons.lock_outline,
                        color: AppTheme.accentMustard,
                      ),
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
                      const Icon(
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
              style: const TextStyle(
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
        style: const TextStyle(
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

// --- BİLDİRİMLER EKRANI ---
// Moved to lib/screens/notifications_list_screen.dart
