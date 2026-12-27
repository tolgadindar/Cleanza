import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/marketplace/provider_permission_resolver.dart';
import '../core/marketplace/provider_rating_resolver.dart';
import '../core/services/service_catalog.dart';
import '../core/theme/app_theme.dart';
import '../core/users/contact_text.dart';
import '../core/users/public_display_name.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/fixed_prices/provider_prices_tab.dart';
import '../features/products/widgets/product_ui.dart';
import '../features/provider_profile/portfolio_item.dart';
import '../features/provider_profile/portfolio_photos.dart';
import '../models/review_model.dart';
import '../models/user_model.dart';
import '../widgets/customer/provider_favorite_button.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';

enum ProProfileTab {
  portfolio('Portfolyo'),
  beforeAfter('Öncesi / Sonrası'),
  prices('Fiyatlar'),
  reviews('Yorumlar');

  const ProProfileTab(this.label);
  final String label;
}

/// An usta's page as a customer sees it. No phone, surname or address here:
/// contact goes through Cleanza.
class ProProfileScreen extends ConsumerWidget {
  const ProProfileScreen({
    super.key,
    required this.providerId,
    this.initialTab = ProProfileTab.portfolio,
    this.isPreview = false,
  });

  final String providerId;
  final ProProfileTab initialTab;

  /// The usta looking at their own page.
  final bool isPreview;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = ref.watch(userByIdProvider(providerId));
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        title: isPreview ? 'Müşterinin gördüğü profil' : 'Usta profili',
        actions: [if (!isPreview) ProviderFavoriteButton(providerId: providerId)],
      ),
      body: provider.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => _Unavailable(onRetry: () => ref.invalidate(userByIdProvider(providerId))),
        data: (user) => user == null
            ? const _Unavailable()
            : DefaultTabController(
                length: ProProfileTab.values.length,
                initialIndex: initialTab.index,
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 720),
                    child: NestedScrollView(
                      headerSliverBuilder: (context, _) => [
                        SliverToBoxAdapter(child: _Header(provider: user)),
                        SliverAppBar(
                          pinned: true,
                          primary: false,
                          automaticallyImplyLeading: false,
                          toolbarHeight: 0,
                          backgroundColor: AppTheme.backgroundOlive,
                          surfaceTintColor: Colors.transparent,
                          bottom: TabBar(
                            labelPadding: const EdgeInsets.symmetric(horizontal: 4),
                            indicatorSize: TabBarIndicatorSize.tab,
                            labelColor: AppTheme.accentMustard,
                            unselectedLabelColor: AppTheme.textCream,
                            indicatorColor: AppTheme.accentMustard,
                            // All four stay in sight; on a phone the long
                            // label wraps instead of scrolling away.
                            tabs: [
                              for (final tab in ProProfileTab.values)
                                Tab(child: Text(tab.label, textAlign: TextAlign.center, maxLines: 2)),
                            ],
                          ),
                        ),
                      ],
                      body: TabBarView(
                        children: [
                          _PhotosTab(providerId: providerId, pairs: false),
                          _PhotosTab(providerId: providerId, pairs: true),
                          ProviderPricesTab(providerId: providerId, isPreview: isPreview),
                          _ReviewsTab(providerId: providerId),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
      ),
    );
  }
}

class _Unavailable extends StatelessWidget {
  const _Unavailable({this.onRetry});
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            mutedText('Bu usta profili şu an görüntülenemiyor.'),
            if (onRetry != null) TextButton(onPressed: onRetry, child: const Text('Tekrar dene')),
          ],
        ),
      );
}

String _serviceName(String raw) =>
    ServiceCatalog.byServiceId(raw)?.serviceName ?? ServiceCatalog.resolve(serviceName: raw)?.serviceName ?? raw;

class _Header extends ConsumerWidget {
  const _Header({required this.provider});
  final UserModel provider;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Averaged from the reviews themselves: only the server can write those.
    final reviews = ref.watch(providerReviewsProvider(provider.uid)).valueOrNull;
    final photoUrl = provider.photoUrl;
    final city = provider.serviceCity ?? provider.city ?? '';
    final bio = ContactText.hide(provider.bio?.trim() ?? '');
    final services = {for (final s in provider.serviceCategories ?? const <String>[]) _serviceName(s)};
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 36,
                backgroundColor: AppTheme.surfaceOlive,
                foregroundImage: photoUrl == null || photoUrl.isEmpty ? null : NetworkImage(photoUrl),
                onForegroundImageError: photoUrl == null || photoUrl.isEmpty ? null : (_, __) {},
                child: Icon(Icons.person, size: 36, color: AppTheme.accentMustard),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      PublicDisplayName.forProvider(provider),
                      style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w800, fontSize: 20),
                    ),
                    const SizedBox(height: 4),
                    if (reviews != null)
                      Row(
                        children: [
                          if (reviews.isNotEmpty) ...[
                            const Icon(Icons.star_rounded, color: Colors.amber, size: 20),
                            const SizedBox(width: 4),
                          ],
                          Expanded(child: mutedText(_ratingText(reviews))),
                        ],
                      ),
                    if (city.isNotEmpty) mutedText(city),
                    if (ProviderPermissionResolver.isBadged(provider))
                      Row(
                        children: [
                          Icon(Icons.verified_rounded, size: 18, color: AppTheme.accentMustard),
                          const SizedBox(width: 4),
                          Text(
                            'Rozetli Usta',
                            style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (services.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              services.join(' · '),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
            ),
          ],
          if (bio.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              bio,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.72), height: 1.4),
            ),
          ],
          TextButton(
            style: TextButton.styleFrom(padding: EdgeInsets.zero),
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              isScrollControlled: true,
              showDragHandle: true,
              backgroundColor: AppTheme.surfaceOlive,
              builder: (_) => _AboutSheet(provider: provider, bio: bio, services: services),
            ),
            child: const Text('Usta hakkında daha fazla'),
          ),
        ],
      ),
    );
  }

  static String _ratingText(List<ReviewModel> reviews) {
    if (reviews.isEmpty) return 'Yeni usta, henüz yorum yok';
    final average = reviews.fold<int>(0, (sum, r) => sum + r.rating) / reviews.length;
    return '${ProviderRatingResolver.formatScore(average)} puan · ${reviews.length} yorum';
  }
}

class _AboutSheet extends StatelessWidget {
  const _AboutSheet({required this.provider, required this.bio, required this.services});
  final UserModel provider;
  final String bio;
  final Set<String> services;

  @override
  Widget build(BuildContext context) {
    final sections = {
      'Hakkında': bio.isEmpty ? 'Usta henüz kendini tanıtmadı.' : bio,
      'Hizmetler': services.join(', '),
      'Gittiği ilçeler': (provider.serviceDistricts ?? const []).join(', '),
      'Onaylı belgeler': {for (final id in provider.approvedCapabilityCategories ?? const <String>[]) _serviceName(id)}
          .join(', '),
      'Ekipmanlar': (provider.equipmentCapabilities ?? const []).join(', '),
    };
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          children: [
            for (final MapEntry(key: title, value: text) in sections.entries)
              if (text.isNotEmpty) ...[
                titleText(title),
                const SizedBox(height: 4),
                mutedText(text),
                const SizedBox(height: 16),
              ],
          ],
        ),
      ),
    );
  }
}

class _PhotosTab extends ConsumerWidget {
  const _PhotosTab({required this.providerId, required this.pairs});
  final String providerId;
  final bool pairs;

  @override
  Widget build(BuildContext context, WidgetRef ref) => ref.watch(providerPortfolioProvider(providerId)).when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => _Message(
          'Fotoğraflar şu an yüklenemedi.',
          onRetry: () => ref.invalidate(providerPortfolioProvider(providerId)),
        ),
        data: (rows) {
          final items = rows.map(PortfolioItem.fromMap).where((item) => item.isPair == pairs).toList();
          if (items.isEmpty) {
            return _Message(pairs
                ? 'Bu usta henüz öncesi ve sonrası fotoğrafı eklemedi.'
                : 'Bu usta henüz iş fotoğrafı eklemedi.');
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              mutedText('Fotoğrafları usta ekledi. Büyütmek için dokunun.'),
              for (final item in items) ...[const SizedBox(height: 12), PortfolioCard(item: item)],
            ],
          );
        },
      );
}

class _ReviewsTab extends ConsumerWidget {
  const _ReviewsTab({required this.providerId});
  final String providerId;

  static const _dimensions = {
    'quality': 'Kalite',
    'punctuality': 'Zamanlama',
    'communication': 'İletişim',
    'tidiness': 'Temizlik',
  };

  @override
  Widget build(BuildContext context, WidgetRef ref) => ref.watch(providerReviewsProvider(providerId)).when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (_, __) => _Message(
          'Yorumlar şu an yüklenemedi.',
          onRetry: () => ref.invalidate(providerReviewsProvider(providerId)),
        ),
        data: (reviews) => reviews.isEmpty
            ? const _Message('Henüz yorum yok. Yorumları yalnız Cleanza üzerinden iş yaptıran müşteriler yazabilir.')
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  mutedText('Yorumları yalnız Cleanza üzerinden iş yaptıran müşteriler yazabilir.'),
                  for (final review in reviews) ...[const SizedBox(height: 12), _card(review)],
                ],
              ),
      );

  Widget _card(ReviewModel review) {
    final at = review.createdAt;
    final dimensions = [
      for (final MapEntry(:key, value: label) in _dimensions.entries)
        if (review.dimensionRatings?[key] case final int value) '$label $value',
    ];
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(child: titleText(PublicDisplayName.fromLegacyDisplayName(review.customerName))),
              mutedText('${at.day}.${at.month}.${at.year}'),
            ],
          ),
          const SizedBox(height: 4),
          Semantics(
            label: '5 üzerinden ${review.rating}',
            child: Row(
              children: [
                for (var i = 0; i < 5; i++)
                  Icon(i < review.rating ? Icons.star_rounded : Icons.star_outline_rounded,
                      size: 20, color: Colors.amber),
              ],
            ),
          ),
          if (review.comment.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(ContactText.hide(review.comment), style: TextStyle(color: AppTheme.textCream, height: 1.4)),
          ],
          if (dimensions.isNotEmpty) ...[const SizedBox(height: 8), mutedText(dimensions.join(' · '))],
        ],
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message(this.text, {this.onRetry});
  final String text;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(24),
        children: [
          mutedText(text),
          if (onRetry != null) TextButton(onPressed: onRetry, child: const Text('Tekrar dene')),
        ],
      );
}
