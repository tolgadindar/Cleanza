import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';

import '../../core/marketplace/provider_permission_resolver.dart';
import '../../core/marketplace/provider_rating_resolver.dart';
import '../../core/marketplace/provider_summary_builder.dart';
import '../../core/users/public_display_name.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/user_model.dart';
import '../../screens/pro_profile_screen.dart';
import 'customer_offer_total_display.dart';
import 'provider_star_rating.dart';
import 'provider_favorite_button.dart';

class IncomingProviderOfferCard extends ConsumerWidget {
  const IncomingProviderOfferCard({
    super.key,
    required this.providerId,
    required this.customerTotal,
    required this.status,
    required this.onAccept,
    this.note,
    this.isEquipped = false,
  });

  final String providerId;
  final double customerTotal;
  final String? note;
  final String status;
  final VoidCallback onAccept;

  /// Ustanın bu iş için ekipmanı olduğunu gösteren yumuşak sinyal (teklif
  /// gönderilirken denormalize edilir — offer.providerEquipped). Katı bir
  /// filtre değil, sadece bilgilendirici bir rozet.
  final bool isEquipped;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final providerAsync = ref.watch(userByIdProvider(providerId));

    return providerAsync.when(
      data: (provider) {
        if (provider == null) {
          return _shell(
            child: const Text(
              'Usta profili yüklenemedi.',
              style: TextStyle(color: AppTheme.textCream),
            ),
          );
        }
        return _buildCard(context, provider);
      },
      loading: () => _shell(
        child: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: CircularProgressIndicator(color: AppTheme.accentMustard),
          ),
        ),
      ),
      error: (_, __) => _shell(
        child: const Text(
          'Usta bilgisi alınamadı.',
          style: TextStyle(color: AppTheme.textCream),
        ),
      ),
    );
  }

  Widget _shell({required Widget child}) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: _cardDecoration(false),
      child: child,
    );
  }

  BoxDecoration _cardDecoration(bool isBadged) {
    if (!isBadged) {
      return BoxDecoration(
        color: AppTheme.primaryOlive.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.secondaryGrey.withValues(alpha: 0.35)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.18),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      );
    }
    // Rozetli usta: altın gradyan çerçeve + hafif parlak kart — diğer
    // ustalardan bilinçli olarak görsel ayrışsın (kullanıcı talebi).
    return BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [
          AppTheme.primaryOlive.withValues(alpha: 0.65),
          AppTheme.accentMustard.withValues(alpha: 0.14),
        ],
      ),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.85), width: 1.6),
      boxShadow: [
        BoxShadow(
          color: AppTheme.accentMustard.withValues(alpha: 0.28),
          blurRadius: 18,
          offset: const Offset(0, 6),
        ),
      ],
    );
  }

  Widget _buildCard(BuildContext context, UserModel provider) {
    final rating = ProviderRatingResolver.resolve(provider);
    final summary = ProviderSummaryBuilder.build(provider);
    final specialty = ProviderSummaryBuilder.specialtyTitle(provider);
    final location = ProviderSummaryBuilder.locationLine(provider);
    final roleBadge = ProviderPermissionResolver.readableTierLabel(provider);
    final isBadged = ProviderPermissionResolver.isBadged(provider);
    final statusStyle = _statusStyle(status);

    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(16.w),
      decoration: _cardDecoration(isBadged),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (isBadged || isEquipped)
            Padding(
              padding: EdgeInsets.only(bottom: 10.h),
              child: Wrap(
                spacing: 12,
                runSpacing: 4,
                children: [
                  if (isBadged)
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.workspace_premium, color: AppTheme.accentMustard, size: 16),
                        SizedBox(width: 6.w),
                        Text(
                          'Rozetli Usta',
                          style: TextStyle(
                            color: AppTheme.accentMustard,
                            fontWeight: FontWeight.w800,
                            fontSize: 12.sp,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ],
                    ),
                  if (isEquipped)
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.build_circle_outlined, color: Colors.lightGreenAccent, size: 16),
                        SizedBox(width: 6.w),
                        Text(
                          'Ekipmanlı',
                          style: TextStyle(
                            color: Colors.lightGreenAccent,
                            fontWeight: FontWeight.w800,
                            fontSize: 12.sp,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ],
                    ),
                ],
              ),
            ),
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => ProProfileScreen(providerId: provider.uid),
              ),
            ),
            child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _ProviderAvatar(
                photoUrl: provider.photoUrl,
                name: PublicDisplayName.forProvider(provider),
                isBadged: isBadged,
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
                              fontSize: 17,
                            ),
                          ),
                        ),
                        Container(
                          padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 4.h),
                          decoration: BoxDecoration(
                            color: statusStyle.background,
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            statusStyle.label,
                            style: TextStyle(
                              color: statusStyle.foreground,
                              fontWeight: FontWeight.w600,
                              fontSize: 11,
                            ),
                          ),
                        ),
                        ProviderFavoriteButton(providerId: provider.uid, compact: true),
                      ],
                    ),
                    SizedBox(height: 4.h),
                    Container(
                      padding: EdgeInsets.symmetric(horizontal: 8.w, vertical: 3.h),
                      decoration: BoxDecoration(
                        color: AppTheme.accentMustard.withValues(alpha: 0.18),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: AppTheme.accentMustard.withValues(alpha: 0.45),
                        ),
                      ),
                      child: Text(
                        roleBadge,
                        style: TextStyle(
                          color: AppTheme.accentMustard,
                          fontWeight: FontWeight.w600,
                          fontSize: 11.sp,
                        ),
                      ),
                    ),
                    SizedBox(height: 4.h),
                    Text(
                      specialty,
                      style: TextStyle(
                        color: AppTheme.accentMustard.withValues(alpha: 0.95),
                        fontWeight: FontWeight.w600,
                        fontSize: 13,
                      ),
                    ),
                    if (location != null) ...[
                      SizedBox(height: 4.h),
                      Row(
                        children: [
                          Icon(
                            Icons.location_on_outlined,
                            size: 14,
                            color: AppTheme.textCream.withValues(alpha: 0.65),
                          ),
                          SizedBox(width: 4.w),
                          Expanded(
                            child: Text(
                              location,
                              style: TextStyle(
                                color: AppTheme.textCream.withValues(alpha: 0.75),
                                fontSize: 12,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
            ],
            ),
          ),
          SizedBox(height: 12.h),
          ProviderStarRating(rating: rating),
          SizedBox(height: 12.h),
          Text(
            summary,
            style: TextStyle(
              color: AppTheme.textCream.withValues(alpha: 0.88),
              fontSize: 13,
              height: 1.5,
            ),
          ),
          SizedBox(height: 14.h),
          CustomerOfferTotalDisplay(customerTotal: customerTotal),
          if (note != null && note!.trim().isNotEmpty) ...[
            SizedBox(height: 12.h),
            Text(
              'Usta Notu',
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.7),
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
            SizedBox(height: 4.h),
            Text(
              note!.trim(),
              style: TextStyle(
                color: AppTheme.textCream.withValues(alpha: 0.9),
                fontSize: 13,
                height: 1.45,
              ),
            ),
          ],
          if (status == 'pending') ...[
            SizedBox(height: 16.h),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => _confirmAccept(context),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: EdgeInsets.symmetric(vertical: 14.h),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                ),
                child: const Text(
                  'Teklifi Onayla',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _confirmAccept(BuildContext context) async {
    // Builds the AlertDialog (including its action buttons) inside showDialog's
    // own `builder`, so Navigator.pop uses the dialog route's own, always-valid
    // `dialogContext` — not the offer card's context. The card sits under a live
    // Firestore-backed ListView (offers stream) that can rebuild while this
    // dialog is open; popping with a stale outer context after such a rebuild
    // threw "Unexpected null value" from Navigator.of, leaving the dialog stuck
    // and the offer never accepted.
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        backgroundColor: AppTheme.surfaceOlive,
        title: DefaultTextStyle.merge(
          style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
          child: const Text('Sözleşme ve Onay'),
        ),
        content: DefaultTextStyle.merge(
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.9), fontWeight: FontWeight.w300),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Teklifi kabul ettiğinizde Cleanza güvenli kasasında toplam ₺${customerTotal.toStringAsFixed(2)} tutarında ödeme alınır. İş bittiğinde ödemeyi onaylayıp ustaya aktarırsınız. İtiraz durumunda fiziki keşif yapılır; gerekirse ödeme kasada blokede kalır.',
                  style: const TextStyle(height: 1.4),
                ),
                const SizedBox(height: 12),
                const Text('Haklar ve Yükümlülükler', style: TextStyle(fontWeight: FontWeight.bold)),
                const SizedBox(height: 6),
                const Text('• Müşteri: İş tamamlanınca ödemeyi onaylar ya da gerekçeli itiraz açar.'),
                const Text('• Usta: Sözleşilen işi tamamlar, ek iş/bütçe değişikliklerini yazılı bildirir.'),
                const Text('• Cleanza: Ödemeyi saklar, itirazda fiziki keşif koordine eder.'),
                const SizedBox(height: 12),
                const Text('Onaylıyor musunuz?', style: TextStyle(fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Vazgeç', style: TextStyle(color: AppTheme.textCream)),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.accentMustard,
              foregroundColor: AppTheme.backgroundOlive,
            ),
            child: const Text('Kabul Et'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      onAccept();
    }
  }

  _OfferStatusStyle _statusStyle(String raw) {
    switch (raw) {
      case 'accepted':
        return _OfferStatusStyle(
          label: 'Kabul Edildi',
          background: AppTheme.accentMustard.withValues(alpha: 0.22),
          foreground: AppTheme.accentMustard,
        );
      case 'rejected':
        return _OfferStatusStyle(
          label: 'Reddedildi',
          background: Colors.red.withValues(alpha: 0.12),
          foreground: Colors.red.shade300,
        );
      default:
        return _OfferStatusStyle(
          label: 'Bekliyor',
          background: AppTheme.secondaryGrey.withValues(alpha: 0.25),
          foreground: AppTheme.textCream.withValues(alpha: 0.85),
        );
    }
  }
}

class _OfferStatusStyle {
  const _OfferStatusStyle({
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;
}

class _ProviderAvatar extends StatelessWidget {
  const _ProviderAvatar({this.photoUrl, this.name, this.isBadged = false});

  final String? photoUrl;
  final String? name;
  final bool isBadged;

  @override
  Widget build(BuildContext context) {
    final initial = (name?.trim().isNotEmpty == true) ? name!.trim()[0].toUpperCase() : 'U';

    final avatar = (photoUrl != null && photoUrl!.trim().isNotEmpty)
        ? CircleAvatar(
            radius: 28,
            backgroundColor: AppTheme.surfaceOlive,
            backgroundImage: NetworkImage(photoUrl!.trim()),
          )
        : CircleAvatar(
            radius: 28,
            backgroundColor: AppTheme.surfaceOlive,
            child: Text(
              initial,
              style: const TextStyle(
                color: AppTheme.accentMustard,
                fontWeight: FontWeight.bold,
                fontSize: 20,
              ),
            ),
          );

    if (!isBadged) return avatar;

    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: AppTheme.accentMustard, width: 2),
        boxShadow: [
          BoxShadow(
            color: AppTheme.accentMustard.withValues(alpha: 0.4),
            blurRadius: 8,
          ),
        ],
      ),
      child: avatar,
    );
  }
}
