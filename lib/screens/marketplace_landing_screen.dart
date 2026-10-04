import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../core/constants/app_constants.dart';
import '../core/presentation/category_image_assets.dart';
import '../core/routing/app_host_context.dart';
import '../core/routing/auth_route_guard.dart';
import '../core/theme/app_theme.dart';
import '../features/job_create/job_intake_config.dart';
import '../features/job_create/job_intake_wizard_screen.dart';
import '../features/job_create/services/job_draft_storage_service.dart';
import '../services/analytics_service.dart';
import 'customer/cleanza_rehber_chat_screen.dart';

/// Kayıtsız karşılama ana sayfası (hepsiburada.com referans alınarak,
/// 2026-09-28). Müşteri önce hizmet kategorilerini görür ve doğrudan iş
/// talebi oluşturmaya başlar; giriş/üye ol ekranı yalnızca ihtiyaç anında
/// (talep gönderiminde, bkz. job_intake_wizard_screen.dart'taki kendi
/// kendini onaran OTP akışı) devreye girer — bkz. auth_route_guard.dart
/// (AuthGateScreen._buildPublicEntry, default '/' rotası).
class MarketplaceLandingScreen extends StatelessWidget {
  const MarketplaceLandingScreen({super.key});

  static const List<String> _categories = JobIntakeConfig.mainCategoryLabels;

  void _openCategory(BuildContext context, String label) {
    if (FirebaseAuth.instance.currentUser == null) {
      AnalyticsService.instance.logGuestJobStarted(category: label);
    }
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => JobIntakeWizardScreen(categoryName: label),
      ),
    );
  }

  void _openAccountEntry(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LoginEntryScreen(
          showProviderCard: !AppHostContext.isCustomerOnlyHost,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    AnalyticsService.instance.logCustomerLandingViewOnce();
    final viewportWidth = MediaQuery.sizeOf(context).width;
    final logoSize = (viewportWidth * 0.11).clamp(36.0, 52.0);
    const crossAxisCount = 3;

    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: CustomScrollView(
          slivers: [
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                child: Row(
                  children: [
                    Image.asset(
                      AppConstants.logoPath,
                      width: logoSize,
                      height: logoSize,
                      fit: BoxFit.contain,
                      filterQuality: FilterQuality.high,
                    ),
                    const SizedBox(width: 10),
                    Text(
                      'Cleanza Company',
                      style: TextStyle(
                        color: CleanzaColors.textPrimary,
                        fontWeight: FontWeight.w800,
                        fontSize: 20,
                      ),
                    ),
                    const Spacer(),
                    TextButton.icon(
                      onPressed: () => _openAccountEntry(context),
                      icon: Icon(
                        Icons.person_outline,
                        color: CleanzaColors.accentOrange,
                        size: 18,
                      ),
                      label: Text(
                        'Üye Ol / Üye Girişi',
                        style: TextStyle(
                          color: CleanzaColors.accentOrange,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: FutureBuilder<Map<String, dynamic>?>(
                future: JobDraftStorageService.peekAny(),
                builder: (context, snapshot) {
                  final draft = snapshot.data;
                  if (draft == null) return const SizedBox.shrink();
                  final category = draft['categoryName'] as String? ?? '';
                  if (category.isEmpty) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                    child: Material(
                      color: CleanzaColors.surfaceElevated,
                      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                      child: InkWell(
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) =>
                                JobIntakeWizardScreen(categoryName: category),
                          ),
                        ),
                        borderRadius: BorderRadius.circular(
                          AppTheme.cardRadius,
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Row(
                            children: [
                              Icon(
                                Icons.history_toggle_off,
                                color: CleanzaColors.accentOrange,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Kaldığınız yerden devam edin',
                                      style: TextStyle(
                                        color: CleanzaColors.textPrimary,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14,
                                      ),
                                    ),
                                    Text(
                                      '$category talebiniz yarım kaldı',
                                      style: TextStyle(
                                        color: CleanzaColors.textSecondary,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Icon(
                                Icons.arrow_forward_ios,
                                color: CleanzaColors.accentOrange,
                                size: 14,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                child: Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: CleanzaColors.surface,
                    borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Cleanzala, hallolsun.',
                        style: TextStyle(
                          color: CleanzaColors.textPrimary,
                          fontWeight: FontWeight.w800,
                          fontSize: 21,
                          height: 1.25,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Doğrulanmış usta. Kayıtlı iş. İş bitince ödeme.',
                        style: TextStyle(
                          color: CleanzaColors.textPrimary,
                          fontWeight: FontWeight.w600,
                          fontSize: 14,
                          height: 1.35,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Kayıt olmadan hemen talep oluşturun — sadece işiniz bittiğinde telefonunuzu doğrularsınız.',
                        style: TextStyle(
                          color: CleanzaColors.textSecondary,
                          fontSize: 13,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              sliver: SliverToBoxAdapter(
                child: Text(
                  'Hizmet Kategorileri',
                  style: TextStyle(
                    color: CleanzaColors.textPrimary,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: crossAxisCount,
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                  childAspectRatio: 0.85,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, index) => _CategoryTile(
                    label: _categories[index],
                    onTap: _openCategory,
                  ),
                  childCount: _categories.length,
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: const [
                    _TrustBadge(
                      icon: Icons.verified_user_outlined,
                      label: 'Doğrulanmış Ustalar',
                    ),
                    _TrustBadge(
                      icon: Icons.lock_outline,
                      label: 'Güvenli Ödeme',
                    ),
                    _TrustBadge(
                      icon: Icons.support_agent_outlined,
                      label: '7/24 Destek',
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const CleanzaRehberChatScreen()),
        ),
        backgroundColor: CleanzaColors.accentOrange,
        foregroundColor: CleanzaColors.background,
        icon: const Icon(Icons.chat_bubble_outline),
        label: const Text(
          'Cleanza Rehber',
          style: TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}

class _CategoryTile extends StatelessWidget {
  const _CategoryTile({required this.label, required this.onTap});

  final String label;
  final void Function(BuildContext context, String label) onTap;

  @override
  Widget build(BuildContext context) {
    final imageAsset = CategoryImageAssets.resolve({'name': label});

    return Material(
      color: CleanzaColors.surface,
      borderRadius: BorderRadius.circular(16),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => onTap(context, label),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  imageAsset == null
                      ? ColoredBox(
                          color: CleanzaColors.backgroundSecondary,
                          child: Icon(
                            Icons.category_outlined,
                            color: CleanzaColors.accentOrange,
                            size: 30,
                          ),
                        )
                      : Image.asset(
                          imageAsset,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => ColoredBox(
                            color: CleanzaColors.backgroundSecondary,
                            child: Icon(
                              Icons.category_outlined,
                              color: CleanzaColors.accentOrange,
                              size: 30,
                            ),
                          ),
                        ),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Colors.transparent,
                          Colors.black.withValues(alpha: 0.55),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
              child: Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: CleanzaColors.textPrimary,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Alt navigasyonlu kayıtsız kabuk (hepsiburada.com referanslı, 2026-09-28).
/// Sekme seti, gerçek authenticated müşteri shell'i ile BİREBİR AYNI
/// (WorkspaceDestinationCatalog.forKind(WorkspaceKind.customer): Ana Sayfa /
/// Aktif İşim / Projem / Mesajlar / Hesap) — kasıtlı olarak, misafir
/// "farklı, küçük bir landing" değil "tanıdık tam uygulama" görsün diye.
/// Ana Sayfa ([MarketplaceLandingScreen]) misafire tam açık; hesap
/// gerektiren diğer 3 sekme kilitli bir teaser gösterir (bkz.
/// _LockedFeatureTab) ve Hesap sekmesi misafir modunda "Misafir Kullanıcı"
/// gösterir (bkz. _GuestProfileTab). Giriş yapıldığında kullanıcı zaten
/// `AuthGateScreen` üzerinden gerçek `HomeScreen`'e yönlendirilir (bkz.
/// auth_route_guard.dart) — bu kabuk yalnızca çıkışlı/misafir durumunda
/// mount edilir, HomeScreen'in kendisine hiçbir şekilde dokunmaz.
class MarketplaceHomeShell extends StatefulWidget {
  const MarketplaceHomeShell({super.key});

  @override
  State<MarketplaceHomeShell> createState() => _MarketplaceHomeShellState();
}

class _MarketplaceHomeShellState extends State<MarketplaceHomeShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _tabIndex,
        children: const [
          MarketplaceLandingScreen(),
          _LockedFeatureTab(
            title: 'Aktif İşim',
            description:
                'Yayınladığınız işin canlı durumunu, usta atamasını ve '
                'ilerlemesini burada takip edersiniz.',
            icon: Icons.work_outline,
          ),
          _LockedFeatureTab(
            title: 'Projem',
            description:
                'Tamamlanan ve devam eden projelerinizin geçmişini burada '
                'görürsünüz.',
            icon: Icons.folder_outlined,
          ),
          _LockedFeatureTab(
            title: 'Mesajlar',
            description: 'Ustanızla olan tüm yazışmalarınız burada olacak.',
            icon: Icons.chat_bubble_outline,
          ),
          _GuestProfileTab(),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        backgroundColor: CleanzaColors.surface,
        selectedItemColor: CleanzaColors.accentOrange,
        unselectedItemColor: CleanzaColors.textSecondary,
        type: BottomNavigationBarType.fixed,
        currentIndex: _tabIndex,
        onTap: (index) => setState(() => _tabIndex = index),
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home),
            label: 'Ana Sayfa',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.work_outline),
            activeIcon: Icon(Icons.work),
            label: 'Aktif İşim',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.folder_outlined),
            activeIcon: Icon(Icons.folder),
            label: 'Projem',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.chat_bubble_outline),
            activeIcon: Icon(Icons.chat_bubble),
            label: 'Mesajlar',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.person_outline),
            activeIcon: Icon(Icons.person),
            label: 'Hesap',
          ),
        ],
      ),
    );
  }
}

/// Hesap gerektiren bir sekmeye misafirken girildiğinde gösterilen teaser —
/// özelliğin adını/amacını gösterir, sahte veri veya boş ekran değil.
class _LockedFeatureTab extends StatelessWidget {
  const _LockedFeatureTab({
    required this.title,
    required this.description,
    required this.icon,
  });

  final String title;
  final String description;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              const SizedBox(height: 40),
              Container(
                width: 84,
                height: 84,
                decoration: BoxDecoration(
                  color: CleanzaColors.surface,
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: CleanzaColors.accentOrange, size: 40),
              ),
              const SizedBox(height: 16),
              Text(
                title,
                style: TextStyle(
                  color: CleanzaColors.textPrimary,
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                '$description Görmek için üye olun veya giriş yapın.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: CleanzaColors.textSecondary,
                  fontSize: 13,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => LoginEntryScreen(
                        showProviderCard: !AppHostContext.isCustomerOnlyHost,
                      ),
                    ),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: CleanzaColors.accentOrange,
                    foregroundColor: CleanzaColors.background,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                    ),
                  ),
                  child: const Text(
                    'Üye Ol / Üye Girişi',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GuestProfileTab extends StatelessWidget {
  const _GuestProfileTab();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              const SizedBox(height: 40),
              Container(
                width: 84,
                height: 84,
                decoration: BoxDecoration(
                  color: CleanzaColors.surface,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.person_outline,
                  color: CleanzaColors.accentOrange,
                  size: 40,
                ),
              ),
              const SizedBox(height: 16),
              Text(
                'Misafir Kullanıcı',
                style: TextStyle(
                  color: CleanzaColors.textPrimary,
                  fontWeight: FontWeight.w800,
                  fontSize: 20,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Henüz üye değilsiniz. Üye olduğunuzda taleplerinizi ve '
                'hesap bilgilerinizi burada görebilirsiniz.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: CleanzaColors.textSecondary,
                  fontSize: 13,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => LoginEntryScreen(
                        showProviderCard: !AppHostContext.isCustomerOnlyHost,
                      ),
                    ),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: CleanzaColors.accentOrange,
                    foregroundColor: CleanzaColors.background,
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTheme.cardRadius),
                    ),
                  ),
                  child: const Text(
                    'Üye Ol / Üye Girişi',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TrustBadge extends StatelessWidget {
  const _TrustBadge({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Icon(icon, color: CleanzaColors.accentOrange, size: 20),
        const SizedBox(height: 4),
        Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(color: CleanzaColors.textSecondary, fontSize: 10.5),
        ),
      ],
    );
  }
}
