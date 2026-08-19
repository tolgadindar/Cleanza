import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import '../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../core/marketplace/provider_rating_resolver.dart';
import '../core/marketplace/provider_summary_builder.dart';
import '../core/theme/app_theme.dart';
import '../core/users/public_display_name.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import '../widgets/customer/provider_favorite_button.dart';
import '../widgets/customer/provider_star_rating.dart';
import 'pro_profile_screen.dart';

class FavoriteProvidersScreen extends ConsumerWidget {
  const FavoriteProvidersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(currentUserModelProvider);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.customer,
        title: 'Favori Ustalar',
      ),
      body: userAsync.when(
        data: (user) {
          final favorites = user?.favoriteProviders ?? const <String>[];
          if (favorites.isEmpty) {
            return _EmptyFavorites();
          }

          return FutureBuilder<List<UserModel>>(
            future: ref.read(firestoreServiceProvider).getUsersByIds(favorites),
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(
                  child: CircularProgressIndicator(
                    color: AppTheme.accentMustard,
                  ),
                );
              }
              final providers = snapshot.data ?? const <UserModel>[];
              if (providers.isEmpty) {
                return _EmptyFavorites();
              }

              return ListView.separated(
                padding: EdgeInsets.all(16.w),
                itemCount: providers.length,
                separatorBuilder: (_, __) => SizedBox(height: 12.h),
                itemBuilder: (context, index) {
                  final provider = providers[index];
                  return _FavoriteProviderCard(provider: provider);
                },
              );
            },
          );
        },
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppTheme.accentMustard),
        ),
        error: (err, _) => Center(
          child: Text(
            'Favoriler yüklenemedi: $err',
            style: const TextStyle(color: AppTheme.textCream),
          ),
        ),
      ),
    );
  }
}

class _EmptyFavorites extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: EdgeInsets.all(40.w),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.favorite_border,
              size: 56,
              color: AppTheme.accentMustard.withValues(alpha: 0.8),
            ),
            SizedBox(height: 16.h),
            const Text(
              'Henüz favori ustanız yok',
              style: TextStyle(
                color: AppTheme.textCream,
                fontSize: 16,
                fontWeight: FontWeight.w600,
              ),
            ),
            SizedBox(height: 8.h),
            Text(
              'Beğendiğiniz ustaları teklif kartlarından favorilere ekleyebilirsiniz.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.65),
                fontSize: 13,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FavoriteProviderCard extends StatelessWidget {
  const _FavoriteProviderCard({required this.provider});

  final UserModel provider;

  @override
  Widget build(BuildContext context) {
    final rating = ProviderRatingResolver.resolve(provider);
    final summary = ProviderSummaryBuilder.build(provider);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: () {
          Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => ProProfileScreen(providerId: provider.uid),
            ),
          );
        },
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: EdgeInsets.all(14.w),
          decoration: BoxDecoration(
            color: AppTheme.surfaceOlive,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: AppTheme.secondaryGrey.withValues(alpha: 0.35),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 28,
                backgroundColor: AppTheme.primaryOlive,
                backgroundImage:
                    provider.photoUrl != null && provider.photoUrl!.isNotEmpty
                    ? NetworkImage(provider.photoUrl!)
                    : null,
                child: provider.photoUrl == null || provider.photoUrl!.isEmpty
                    ? Text(
                        PublicDisplayName.forProvider(provider).isNotEmpty
                            ? PublicDisplayName.forProvider(
                                provider,
                              )[0].toUpperCase()
                            : 'U',
                        style: const TextStyle(
                          color: AppTheme.accentMustard,
                          fontWeight: FontWeight.bold,
                        ),
                      )
                    : null,
              ),
              SizedBox(width: 12.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            PublicDisplayName.forProvider(provider),
                            style: const TextStyle(
                              color: AppTheme.textCream,
                              fontWeight: FontWeight.w700,
                              fontSize: 16,
                            ),
                          ),
                        ),
                        ProviderFavoriteButton(
                          providerId: provider.uid,
                          compact: true,
                        ),
                      ],
                    ),
                    Text(
                      ProviderSummaryBuilder.specialtyTitle(provider),
                      style: TextStyle(
                        color: AppTheme.accentMustard.withValues(alpha: 0.95),
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                    SizedBox(height: 8.h),
                    ProviderStarRating(rating: rating, starSize: 14),
                    SizedBox(height: 8.h),
                    Text(
                      summary,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppTheme.textCream.withValues(alpha: 0.82),
                        fontSize: 12,
                        height: 1.4,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
