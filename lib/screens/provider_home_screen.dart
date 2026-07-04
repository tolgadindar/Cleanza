import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'provider_job_detail_screen.dart'; // Detay ekranı
import 'provider_profile_screen.dart'; // Usta Profili
import 'provider_offers_screen.dart'; // Teklifler Sayfası
import 'provider_earnings_screen.dart'; // Kazanç Sayfası
import 'chat_detail_screen.dart'; // Mesaj Detay
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/job_card.dart';
import '../models/user_model.dart';
import '../core/theme/app_theme.dart';
import '../core/marketplace/provider_job_matcher.dart';
import '../widgets/provider/job_listing_card.dart';
import '../widgets/provider/provider_empty_state_card.dart';
import '../widgets/provider/provider_permission_grid.dart';
import '../widgets/provider/provider_status_card.dart';
import '../core/auth/auth_session_service.dart';
import '../core/routing/app_mode_navigation.dart';
import '../core/routing/staff_routing.dart';

class ProviderHomeScreen extends ConsumerStatefulWidget {
  const ProviderHomeScreen({super.key});

  @override
  ConsumerState<ProviderHomeScreen> createState() => _ProviderHomeScreenState();
}

class _ProviderHomeScreenState extends ConsumerState<ProviderHomeScreen> {
  int _selectedIndex = 0; // Alt menü kontrolü
  String _selectedFilter = "Tüm İlanlar";

  static const Color _panelBg = Color(0xFF1E252D);
  static const Color _cardBg = Color(0xFF2A3440);
  static const double _maxContentWidth = 1150;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      StaffRouteGuard.redirectIfActiveStaff(
        context,
        ref,
        source: 'ProviderHomeScreen',
      );
    });
  }
  
  // Zaman formatı helper
  String _getTimeAgo(DateTime dateTime) {
    final now = DateTime.now();
    final difference = now.difference(dateTime);
    
    if (difference.inDays > 0) {
      return '${difference.inDays} gün önce';
    } else if (difference.inHours > 0) {
      return '${difference.inHours} saat önce';
    } else if (difference.inMinutes > 0) {
      return '${difference.inMinutes} dk önce';
    } else {
      return 'Az önce';
    }
  }
  
  // Filtreleme mantığı (Firebase'den gelen veriler için)
  List<JobCard> _applyUiFilter(List<JobCard> jobs, UserModel? currentUser) {
    if (_selectedFilter == "Tüm İlanlar") {
      return jobs;
    } else if (_selectedFilter == "Acil İşler") {
      return jobs.where((job) => job.isUrgent).toList();
    } else if (_selectedFilter == "Projeler") {
      return jobs.where((job) => job.isProject).toList();
    } else if (_selectedFilter == "Sana Uygun") {
      if (currentUser == null) return jobs;
      return ProviderJobMatcher.filterVisibleJobs(provider: currentUser, rawJobs: jobs);
    } else if (_selectedFilter == "Yakınındakiler") {
      // Konum bazlı filtreleme: kullanıcının şehir/ilçesine göre
      if (currentUser?.city != null || currentUser?.district != null) {
        return jobs.where((job) {
          final jobCity = job.city?.toLowerCase() ?? '';
          final jobDistrict = job.district?.toLowerCase() ?? '';
          final userCity = currentUser?.city?.toLowerCase() ?? '';
          final userDistrict = currentUser?.district?.toLowerCase() ?? '';
          
          // Şehir eşleşiyorsa göster, ilçe de eşleşiyorsa dahil et
          return jobCity == userCity || (jobCity == userCity && jobDistrict == userDistrict);
        }).toList();
      }
      return jobs;
    }
    return jobs;
  }

  List<JobCard> _visibleJobsForProvider(List<JobCard> rawJobs, UserModel? provider) {
    final matched = ProviderJobMatcher.filterVisibleJobs(
      provider: provider,
      rawJobs: rawJobs,
    );
    return _applyUiFilter(matched, provider);
  }


  // --- NAVBAR TIKLAMA FONKSİYONU ---
  void _onItemTapped(int index) {
    setState(() {
      _selectedIndex = index;
    });
  }

  @override
  Widget build(BuildContext context) {
    final currentUser = FirebaseAuth.instance.currentUser;
    final userModelAsync = ref.watch(currentUserModelProvider);
    final unreadCount = currentUser == null
        ? 0
        : ref.watch(unreadMessageCountProvider(currentUser.uid)).value ?? 0;

    final userModel = userModelAsync.value;
    if (userModel != null && userModel.shouldShowProviderPendingScreen) {
      return _buildPendingReviewScreen(context, userModel);
    }

    return Scaffold(
      backgroundColor: _panelBg,
      appBar: AppBar(
        backgroundColor: _cardBg,
        foregroundColor: AppTheme.textCream,
        elevation: 0,
        automaticallyImplyLeading: false,
        title: Text(
          _tabTitle(_selectedIndex),
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
        ),
        actions: [
          IconButton(
            tooltip: 'Çıkış Yap',
            onPressed: () => AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: _buildBody(ref),
      
      // ALT MENÜ
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: _cardBg,
          border: Border(top: BorderSide(color: Colors.white.withValues(alpha: 0.08))),
        ),
        child: BottomNavigationBar(
          backgroundColor: _cardBg,
          currentIndex: _selectedIndex,
          onTap: _onItemTapped,
          selectedItemColor: AppTheme.accentMustard,
          unselectedItemColor: Colors.white38,
          type: BottomNavigationBarType.fixed,
          selectedLabelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11),
          unselectedLabelStyle: const TextStyle(fontSize: 11),
          items: [
            const BottomNavigationBarItem(icon: Icon(Icons.list_alt), label: "İlanlar"),
            const BottomNavigationBarItem(icon: Icon(Icons.check_circle_outline), label: "Teklifler"),
            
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
            
            const BottomNavigationBarItem(icon: Icon(Icons.account_balance_wallet_outlined), label: "Kazanç"),
            const BottomNavigationBarItem(icon: Icon(Icons.person_outline), label: "Profil"),
          ],
        ),
      ),
    );
  }

  // --- SAYFA YÖNETİCİSİ ---
  Widget _buildBody(WidgetRef ref) {
    switch (_selectedIndex) {
      case 0: return _buildJobFeed(ref); // İlanlar
      case 1: return const ProviderOffersScreen(); // Teklifler (YENİ EKRAN)
      case 2: return _buildMessagesScreen(); // Mesajlar
      case 3: return const ProviderEarningsScreen(); // Kazanç (YENİ EKRAN)
      case 4: return const ProviderProfileScreen(); // Profil (YENİ EKRAN)
      default: return _buildJobFeed(ref);
    }
  }

  // --- 1. İLANLAR SAYFASI ---
  Widget _buildJobFeed(WidgetRef ref) {
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final pendingJobsAsync = ref.watch(pendingJobsProvider);

    return currentUserAsync.when(
      data: (provider) {
        return pendingJobsAsync.when(
          data: (rawJobs) {
            final visibleJobs = _visibleJobsForProvider(rawJobs, provider);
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
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(16.w, 12.h, 16.w, 0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (provider != null) ProviderStatusCard(user: provider),
                            if (provider != null && provider.isApprovedProvider) ...[
                              SizedBox(height: 10.h),
                              const Text(
                                'Usta İzinleri',
                                style: TextStyle(
                                  color: Colors.white70,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 12,
                                ),
                              ),
                              SizedBox(height: 8.h),
                              ProviderPermissionGrid(user: provider),
                            ],
                            if (provider != null &&
                                !ProviderJobMatcher.hasServiceAreaConfigured(provider)) ...[
                              SizedBox(height: 10.h),
                              ProviderEmptyStateCard(
                                message:
                                    'Hizmet bölgen tanımlı değil. İlan eşleşmesi için profilden il/ilçe bilgini güncelle.',
                                devHints: ProviderJobMatcher.devEmptyStateHints(
                                  provider: provider,
                                  rawJobs: rawJobs,
                                ),
                              ),
                            ],
                            SizedBox(height: 12.h),
                            SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: Row(
                                children: [
                                  _filterChip('Tüm İlanlar'),
                                  _filterChip('Sana Uygun'),
                                  _filterChip('Acil İşler'),
                                  _filterChip('Projeler'),
                                  _filterChip('Yakınındakiler'),
                                ],
                              ),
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
                        constraints: const BoxConstraints(maxWidth: _maxContentWidth),
                        child: Padding(
                          padding: EdgeInsets.all(20.w),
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
                    padding: EdgeInsets.fromLTRB(16.w, 8.h, 16.w, 24.h),
                    sliver: SliverToBoxAdapter(
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: _maxContentWidth),
                          child: Column(
                            children: [
                              for (final job in visibleJobs)
                                JobListingCard(
                                  job: job,
                                  timeAgo: _getTimeAgo(job.createdAt),
                                  onOpenDetail: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => ProviderJobDetailScreen(jobId: job.id),
                                    ),
                                  ),
                                  onOfferTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => ProviderJobDetailScreen(jobId: job.id),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
          loading: () => const Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
          error: (err, _) => Center(
            child: Padding(
              padding: EdgeInsets.all(24.w),
              child: ProviderEmptyStateCard(
                message: 'İlanlar yüklenemedi. Firestore indeks veya bağlantı sorunu olabilir.',
                devHints: [err.toString()],
              ),
            ),
          ),
        );
      },
      loading: () => const Center(child: CircularProgressIndicator(color: AppTheme.accentMustard)),
      error: (err, _) => Center(
        child: ProviderEmptyStateCard(
          message: 'Profil yüklenemedi.',
          devHints: [err.toString()],
        ),
      ),
    );
  }

  // --- 2. MESAJLAR SAYFASI (Firestore'dan çekiliyor) ---
  Widget _buildMessagesScreen() {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text("Mesajlar", style: TextStyle(color: AppTheme.textCream)),
          backgroundColor: AppTheme.backgroundOlive,
          elevation: 0,
          automaticallyImplyLeading: false,
        ),
        body: Center(child: Text('Giriş yapmalısınız', style: TextStyle(color: AppTheme.textCream))),
      );
    }

    final chatsAsync = ref.watch(userChatsProvider(currentUser.uid));

    return Scaffold(
      appBar: AppBar(
        title: const Text("Mesajlar", style: TextStyle(color: AppTheme.textCream)),
        backgroundColor: AppTheme.backgroundOlive,
        elevation: 0,
        automaticallyImplyLeading: false,
      ),
      body: chatsAsync.when(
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
                    Icon(Icons.chat_bubble_outline, size: 60, color: Colors.grey),
                    SizedBox(height: 16),
                    Text(
                      "Henüz mesaj yok",
                      style: TextStyle(color: Colors.grey, fontSize: 16),
                    ),
                    SizedBox(height: 8),
                    Text(
                      "Mesajlarınız burada görünecek",
                      style: TextStyle(color: Colors.grey, fontSize: 12),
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
                final time = lastMessageTime.toDate();
                final now = DateTime.now();
                final difference = now.difference(time);
                if (difference.inDays > 0) {
                  timeText = '${difference.inDays} gün önce';
                } else if (difference.inHours > 0) {
                  timeText = '${difference.inHours} saat önce';
                } else if (difference.inMinutes > 0) {
                  timeText = '${difference.inMinutes} dk önce';
                } else {
                  timeText = 'Az önce';
                }
              }

              return ListTile(
                leading: CircleAvatar(
                  backgroundColor: Colors.grey[200],
                  child: Text(
                    otherUserName.isNotEmpty ? otherUserName[0].toUpperCase() : '?',
                    style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.black),
                  ),
                ),
                title: Text(otherUserName, style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text(lastMessage, maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(timeText, style: const TextStyle(fontSize: 12, color: Colors.grey)),
                    if (unreadCount > 0)
                      Container(
                        margin: const EdgeInsets.only(top: 4),
                        padding: EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: const BoxDecoration(color: Colors.red, shape: BoxShape.circle),
                        child: Text(
                          unreadCount > 9 ? '9+' : unreadCount.toString(),
                          style: const TextStyle(color: Colors.white, fontSize: 10),
                        ),
                      ),
                  ],
                ),
                onTap: () {
                  if (otherUserId != null) {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (context) => ChatDetailScreen(receiverId: otherUserId),
                      ),
                    );
                  }
                },
              );
            },
          );
        },
        loading: () => Center(child: CircularProgressIndicator(color: AppTheme.textCream)),
        error: (err, stack) => Center(
          child: Padding(
            padding: EdgeInsets.all(40.w),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, size: 60, color: AppTheme.accentMustard),
                SizedBox(height: 16.h),
                const Text(
                  'Mesajlar yüklenemedi',
                  style: TextStyle(color: AppTheme.textCream, fontSize: 16),
                ),
                SizedBox(height: 8.h),
                Text(
                  err.toString(),
                  style: TextStyle(color: AppTheme.textCream.withOpacity(0.7), fontSize: 12),
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _tabTitle(int index) {
    switch (index) {
      case 0:
        return 'İlanlar';
      case 1:
        return 'Tekliflerim';
      case 2:
        return 'Mesajlar';
      case 3:
        return 'Kazanç';
      case 4:
        return 'Profil';
      default:
        return 'Usta Paneli';
    }
  }

  Widget _filterChip(String label) {
    final isSelected = _selectedFilter == label;
    return GestureDetector(
      onTap: () => setState(() => _selectedFilter = label),
      child: Container(
        margin: EdgeInsets.only(right: 8.w),
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 7.h),
        decoration: BoxDecoration(
          color: isSelected ? AppTheme.accentMustard : _cardBg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected
                ? AppTheme.accentMustard
                : Colors.white.withValues(alpha: 0.12),
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            color: isSelected ? const Color(0xFF1A1F16) : Colors.white70,
            fontSize: 11.sp,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }

  Widget _buildPendingReviewScreen(BuildContext context, UserModel userModel) {
    final colorScheme = Theme.of(context).colorScheme;
    final statusLabel = userModel.providerStatus == 'pending_review'
        ? 'Ön incelemede'
        : 'Onay bekleniyor';

    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        title: const Text('Usta Paneli'),
        backgroundColor: colorScheme.background,
        foregroundColor: colorScheme.onBackground,
        elevation: 0,
        actions: [
          IconButton(
            tooltip: 'Çıkış Yap',
            onPressed: () => AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: SingleChildScrollView(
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
                border: Border.all(color: AppTheme.accentMustard.withOpacity(0.45)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(Icons.hourglass_top_rounded, color: AppTheme.accentMustard, size: 28.sp),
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
                        Icon(Icons.block, color: Colors.red.shade300, size: 20.sp),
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
            _pendingInfoRow(Icons.work_off_outlined, 'İş ilanlarını görüntüleyemez ve teklif veremezsin.'),
            _pendingInfoRow(Icons.verified_user_outlined, 'Yetkili görüşmesi, belge ve referans kontrolü tamamlanacak.'),
            _pendingInfoRow(Icons.notifications_active_outlined, 'Onaylandığında bildirim alacaksın.'),
            if (userModel.primaryCategory != null || userModel.profession != null) ...[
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
                style: TextStyle(color: colorScheme.onSurface.withOpacity(0.85), fontSize: 14.sp),
              ),
              if (userModel.serviceCategories != null && userModel.serviceCategories!.length > 1)
                Text(
                  'Ek uzmanlıklar: ${userModel.serviceCategories!.where((c) => c != (userModel.primaryCategory ?? userModel.profession)).join(', ')}',
                  style: TextStyle(color: colorScheme.onSurface.withOpacity(0.85), fontSize: 14.sp),
                ),
              if (userModel.serviceCity != null)
                Text(
                  'Hizmet ili: ${userModel.serviceCity}',
                  style: TextStyle(color: colorScheme.onSurface.withOpacity(0.85), fontSize: 14.sp),
                ),
              if (userModel.serviceDistricts != null && userModel.serviceDistricts!.isNotEmpty)
                Text(
                  'Hizmet ilçeleri: ${userModel.serviceDistricts!.join(', ')}',
                  style: TextStyle(color: colorScheme.onSurface.withOpacity(0.85), fontSize: 14.sp),
                ),
            ],
            SizedBox(height: 24.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => AppModeNavigation.openCustomerMode(context, ref, user: userModel),
                icon: const Icon(Icons.home_outlined),
                label: const Text('Müşteri olarak devam et'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppTheme.accentMustard,
                  side: BorderSide(color: AppTheme.accentMustard.withValues(alpha: 0.6)),
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                ),
              ),
            ),
            SizedBox(height: 12.h),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => AuthSessionService.confirmSignOut(context: context, ref: ref),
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
                color: Theme.of(context).colorScheme.onSurface.withOpacity(0.85),
                fontSize: 14.sp,
                height: 1.45,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTierBadge(UserModel user, {bool compact = false}) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: compact ? 10.w : 12.w, vertical: compact ? 4.h : 6.h),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withOpacity(0.15),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppTheme.accentMustard.withOpacity(0.5)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.military_tech_outlined, color: AppTheme.accentMustard, size: compact ? 14.sp : 16.sp),
          SizedBox(width: 6.w),
          Text(
            user.providerTierLabel,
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