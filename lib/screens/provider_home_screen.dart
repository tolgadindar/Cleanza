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
import '../services/matching_service.dart';
import '../utils/string_utils.dart';
import '../core/marketplace/job_marketplace_diagnostics.dart';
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
  String _selectedFilter = "Tüm İlanlar"; // Seçili Filtre
  static const MatchingService _matchingService = MatchingService();

  final Color kNavyBlue = const Color(0xFF0F172A);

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
  List<JobCard> _filterJobs(List<JobCard> jobs, UserModel? currentUser) {
    if (_selectedFilter == "Tüm İlanlar") {
      return jobs;
    } else if (_selectedFilter == "Acil İşler") {
      return jobs.where((job) => job.isUrgent).toList();
    } else if (_selectedFilter == "Projeler") {
      return jobs.where((job) => job.isProject).toList();
    } else if (_selectedFilter == "Sana Uygun") {
      // Kullanıcının kategori listesine göre filtrele
      // Kullanıcının kategori listesine göre filtrele
      final userCategories = currentUser?.serviceCategories
              ?.map((c) => c.toLowerCase().trim())
              .toList() ??
          [];

      // Fallback: Eğer kategori seçilmemişse meslek (profession) üzerinden eşleştir
      if (userCategories.isEmpty && currentUser?.profession != null) {
        final prof = currentUser!.profession!.toLowerCase().trim();
        return jobs.where((job) {
          final cat = job.category.toLowerCase().trim();
          // Basit bir içerik kontrolü (Örn: "Elektrikçi" -> "Elektrik")
          return prof.contains(cat) || cat.contains(prof);
        }).toList();
      }

      if (userCategories.isNotEmpty) {
        return jobs.where((job) {
          final jobCat = job.category.toLowerCase().trim();
          return userCategories.contains(jobCat);
        }).toList();
      }
      return jobs; // Hiçbir bilgi yoksa hepsini göster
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

  List<JobCard> _filterByServiceArea(List<JobCard> jobs, UserModel? currentUser) {
    if (currentUser == null || !currentUser.isApprovedProvider) {
      return const [];
    }
    return jobs
        .where(
          (job) => currentUser.servesJobLocation(city: job.city, district: job.district),
        )
        .toList();
  }

  List<JobCard> _filterByPermissions(List<JobCard> jobs, UserModel? currentUser) {
    if (currentUser == null || !currentUser.isApprovedProvider) {
      return const [];
    }
    return jobs
        .where(
          (job) =>
              job.isOpenForOffers &&
              _matchingService.canProviderMatchJob(currentUser, job),
        )
        .toList();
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
      backgroundColor: Colors.white,
      
      // GÖVDE (Dinamik)
      body: _buildBody(ref),
      
      // ALT MENÜ
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border(top: BorderSide(color: Colors.grey.shade100)),
        ),
        child: BottomNavigationBar(
          currentIndex: _selectedIndex,
          onTap: _onItemTapped,
          selectedItemColor: kNavyBlue,
          unselectedItemColor: Colors.grey.shade400,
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
    final colorScheme = Theme.of(context).colorScheme;
    final currentUserAsync = ref.watch(currentUserModelProvider);
    final pendingJobsAsync = ref.watch(pendingJobsProvider);
    return Scaffold(
      backgroundColor: colorScheme.background,
      appBar: AppBar(
        backgroundColor: colorScheme.background,
        elevation: 0,
        automaticallyImplyLeading: false,
        title: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: Colors.grey.shade300, width: 1),
              ),
              child: currentUserAsync.when(
                data: (user) {
                  final photoUrl = user?.photoUrl;
                  final display = (user?.displayName ?? '').trim();
                  final initial = display.isNotEmpty ? display[0].toUpperCase() : 'U';
                  return CircleAvatar(
                    radius: 22,
                    backgroundColor: Colors.grey.shade200,
                    backgroundImage: photoUrl != null ? NetworkImage(photoUrl) : null,
                    child: photoUrl == null
                        ? Text(
                            initial,
                            style: TextStyle(color: kNavyBlue, fontWeight: FontWeight.bold),
                          )
                        : null,
                  );
                },
                loading: () => CircleAvatar(
                  radius: 22,
                  backgroundColor: Colors.grey.shade200,
                  child: const Icon(Icons.person, color: Colors.grey),
                ),
                error: (_, __) => CircleAvatar(
                  radius: 22,
                  backgroundColor: Colors.grey.shade200,
                  child: const Icon(Icons.person, color: Colors.grey),
                ),
              ),
            ),
            SizedBox(width: 12.w),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                currentUserAsync.when(
                  data: (user) {
                    final firstName = (user?.displayName ?? '').trim().split(' ').firstWhere(
                          (part) => part.isNotEmpty,
                          orElse: () => 'Usta',
                        );
                    return Text(
                      "Merhaba, $firstName 👋",
                      style: TextStyle(color: colorScheme.onBackground.withOpacity(0.8), fontSize: 14),
                    );
                  },
                  loading: () => const Text("Merhaba 👋", style: TextStyle(color: Colors.grey, fontSize: 14)),
                  error: (_, __) => const Text("Merhaba 👋", style: TextStyle(color: Colors.grey, fontSize: 14)),
                ),
                SizedBox(height: 4.h),
                Text("İş Fırsatları", style: TextStyle(color: colorScheme.onBackground, fontWeight: FontWeight.bold)),
                currentUserAsync.when(
                  data: (user) {
                    if (user == null || !user.isApprovedProvider) return const SizedBox.shrink();
                    return Padding(
                      padding: EdgeInsets.only(top: 6.h),
                      child: _buildTierBadge(user),
                    );
                  },
                  loading: () => const SizedBox.shrink(),
                  error: (_, __) => const SizedBox.shrink(),
                ),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Çıkış Yap',
            onPressed: () => AuthSessionService.confirmSignOut(context: context, ref: ref),
            icon: Icon(Icons.logout, color: colorScheme.onBackground),
          ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          currentUserAsync.when(
            data: (user) {
              if (user == null || !user.isApprovedProvider) return const SizedBox.shrink();
              return Padding(
                padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 0),
                child: _buildPermissionsPanel(user),
              );
            },
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
          ),
          // FİLTRELER
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              children: [
                _filterChip("Tüm İlanlar"),
                _filterChip("Sana Uygun"),
                _filterChip("Acil İşler"),
                _filterChip("Projeler"),
                _filterChip("Yakınındakiler"),
              ],
            ),
          ),

          SizedBox(height: 10.h),

          // İLAN LİSTESİ (Firestore'dan çekiliyor)
          Expanded(
            child: pendingJobsAsync.when(
            data: (jobs) {
                final currentUser = currentUserAsync.value;
                final filteredJobs = _filterByPermissions(
                  _filterByServiceArea(
                    _filterJobs(jobs, currentUser),
                    currentUser,
                  ),
                  currentUser,
                );

                JobMarketplaceDiagnostics.logProviderFeedDiagnosis(
                  rawPendingCount: jobs.length,
                  provider: currentUser,
                  rawJobs: jobs,
                  visibleJobs: filteredJobs,
                  matchingService: _matchingService,
                );
                
                if (filteredJobs.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: EdgeInsets.all(40.w),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.work_off, size: 60, color: Colors.grey[300]),
                          SizedBox(height: 16.h),
                          Text(
                            "Henüz iş ilanı bulunmuyor",
                            style: TextStyle(color: Colors.grey[500], fontSize: 16),
                          ),
                        ],
                      ),
                    ),
                  );
                }
                
                return ListView.builder(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                  itemCount: filteredJobs.length,
                  itemBuilder: (context, index) {
                    final job = filteredJobs[index];
                    return _buildJobOpportunityCardFromModel(context, job);
                  },
                );
              },
              loading: () => Center(
                child: Padding(
                  padding: EdgeInsets.all(40.w),
                  child: CircularProgressIndicator(color: AppTheme.textCream),
                ),
              ),
              error: (err, stack) => Center(
                child: Padding(
                  padding: EdgeInsets.all(40.w),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.error_outline, size: 60, color: AppTheme.accentMustard),
                      SizedBox(height: 16.h),
                      const Text(
                        'İş ilanları yüklenemedi',
                        style: TextStyle(color: AppTheme.textCream, fontSize: 16, fontWeight: FontWeight.bold),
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
          ),
        ],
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

  Widget _filterChip(String label) {
    bool isSelected = _selectedFilter == label;
    return GestureDetector(
      onTap: () => setState(() => _selectedFilter = label),
      child: Container(
        margin: const EdgeInsets.only(right: 10),
        child: Chip(
          label: Text(label),
          backgroundColor: isSelected ? AppTheme.accentMustard : AppTheme.surfaceOlive,
          labelStyle: TextStyle(color: isSelected ? AppTheme.textCream : AppTheme.textCream.withOpacity(0.9)),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide.none),
        ),
      ),
    );
  }

  Widget _buildJobOpportunityCardFromModel(BuildContext context, JobCard job) {
    return InkWell(
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute(builder: (context) => ProviderJobDetailScreen(jobId: job.id)),
      ),
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: EdgeInsets.all(16.w),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.12),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppTheme.accentMustard.withOpacity(0.18),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    job.category,
                    style: TextStyle(
                      color: AppTheme.textCream,
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                Text(
                  _getTimeAgo(job.createdAt),
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 12),
                ),
              ],
            ),
            SizedBox(height: 4.h),
            Text(
              job.displayServiceType,
              style: TextStyle(
                color: AppTheme.accentMustard.withValues(alpha: 0.9),
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              cleanDescription(job.description),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.8),
                fontSize: 13,
              ),
            ),
            ...job.providerIntakeSummaryLines().take(3).map(
              (line) => Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  line,
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.72),
                    fontSize: 11,
                  ),
                ),
              ),
            ),
            if (job.hasResolvedMedia) ...[
              SizedBox(height: 6.h),
              Row(
                children: [
                  const Icon(Icons.perm_media_outlined, size: 14, color: AppTheme.accentMustard),
                  SizedBox(width: 4.w),
                  Text(
                    '${job.resolvedMediaCount} medya eklendi',
                    style: TextStyle(
                      color: AppTheme.accentMustard.withValues(alpha: 0.95),
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ],
            SizedBox(height: 8.h),
            Row(
              children: [
                _buildPaymentBadge(job.paymentStage),
                if (job.isProject) ...[
                  SizedBox(width: 6.w),
                  _buildProjectBadge(job),
                ],
              ],
            ),
            SizedBox(height: 12.h),
            Text(
              job.title,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: AppTheme.textCream,
              ),
            ),

            SizedBox(height: 8.h),
            Row(
              children: [
                const Icon(Icons.location_on_outlined, size: 16, color: AppTheme.accentMustard),
                SizedBox(width: 4.w),
                Text(
                  job.providerVisibleLocation(revealFullAddress: false),
                  style: const TextStyle(color: AppTheme.textCream, fontSize: 13),
                ),
              ],
            ),
            SizedBox(height: 12.h),
            Divider(color: AppTheme.secondaryGrey.withOpacity(0.4)),
            SizedBox(height: 8.h),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      "Tahmini Bütçe",
                      style: TextStyle(color: AppTheme.textCream, fontSize: 11),
                    ),
                    Text(
                      job.budgetText,
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 14,
                        color: AppTheme.textCream,
                      ),
                    ),
                  ],
                ),
                ElevatedButton(
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => ProviderJobDetailScreen(jobId: job.id),
                    ),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: job.isUrgent ? Colors.red : AppTheme.accentMustard,
                    foregroundColor: AppTheme.textCream,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: Text(job.isUrgent ? "Acil Teklif Ver" : "Teklif Ver"),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPaymentBadge(PaymentStage stage) {
    Color bg;
    String text;
    switch (stage) {
      case PaymentStage.cleanzaEscrow:
        bg = Colors.blueGrey.shade200;
        text = "Ödeme kasada";
        break;
      case PaymentStage.inProgress:
        bg = Colors.amber.shade300;
        text = "İş sürüyor";
        break;
      case PaymentStage.releaseable:
        bg = Colors.green.shade300;
        text = "Onay bekliyor";
        break;
      case PaymentStage.released:
        bg = Colors.green.shade600;
        text = "Aktarıldı";
        break;
      case PaymentStage.dispute:
        bg = Colors.red.shade300;
        text = "İtiraz";
        break;
    }

    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg.withOpacity(0.18),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        text,
        style: TextStyle(color: bg.withOpacity(0.9), fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }

  Widget _buildProjectBadge(JobCard job) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.deepPurple.withOpacity(0.16),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        job.requiredCrew != null ? "Proje / ${job.requiredCrew}+ usta" : "Proje işi",
        style: TextStyle(color: Colors.deepPurple.shade200, fontSize: 11, fontWeight: FontWeight.w600),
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
    final permissions = [
      _PermissionItem(
        label: 'Teklif verme',
        enabled: pending ? false : user.canBidResolved,
        icon: Icons.gavel_outlined,
      ),
      _PermissionItem(
        label: 'Planlı işler',
        enabled: pending ? false : user.canReceiveScheduledJobsResolved,
        icon: Icons.event_available_outlined,
      ),
      _PermissionItem(
        label: 'Keşif işleri',
        enabled: pending ? false : user.canDoDiscoveryResolved,
        icon: Icons.search_outlined,
      ),
      _PermissionItem(
        label: 'Acil işler',
        enabled: pending ? false : user.canReceiveEmergencyJobsResolved,
        icon: Icons.flash_on_outlined,
      ),
    ];

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppTheme.secondaryGrey.withOpacity(0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            pending ? 'Mevcut İzinler' : 'Usta İzinleri',
            style: TextStyle(
              color: AppTheme.accentMustard,
              fontWeight: FontWeight.bold,
              fontSize: 14.sp,
            ),
          ),
          if (!pending) ...[
            SizedBox(height: 8.h),
            Text(
              'Kademene göre hangi iş türlerine erişebildiğini aşağıda görebilirsin.',
              style: TextStyle(
                color: AppTheme.textCream.withOpacity(0.75),
                fontSize: 12.sp,
                height: 1.4,
              ),
            ),
          ],
          SizedBox(height: 12.h),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: permissions.map((item) => _buildPermissionChip(item)).toList(),
          ),
        ],
      ),
    );
  }

  Widget _buildPermissionChip(_PermissionItem item) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 8.h),
      decoration: BoxDecoration(
        color: item.enabled
            ? AppTheme.accentMustard.withOpacity(0.12)
            : AppTheme.backgroundOlive.withOpacity(0.35),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: item.enabled
              ? AppTheme.accentMustard.withOpacity(0.45)
              : AppTheme.secondaryGrey.withOpacity(0.25),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            item.enabled ? Icons.check_circle_outline : Icons.lock_outline,
            size: 16.sp,
            color: item.enabled ? AppTheme.accentMustard : AppTheme.secondaryGrey,
          ),
          SizedBox(width: 6.w),
          Icon(item.icon, size: 14.sp, color: item.enabled ? AppTheme.textCream : AppTheme.secondaryGrey),
          SizedBox(width: 4.w),
          Text(
            item.label,
            style: TextStyle(
              color: item.enabled ? AppTheme.textCream : AppTheme.secondaryGrey,
              fontSize: 12.sp,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _PermissionItem {
  final String label;
  final bool enabled;
  final IconData icon;

  const _PermissionItem({
    required this.label,
    required this.enabled,
    required this.icon,
  });
}