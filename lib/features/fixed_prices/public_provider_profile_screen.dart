import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/marketplace/provider_rating_resolver.dart';
import '../../core/theme/app_theme.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import 'fixed_price_models.dart';
import 'fixed_price_service.dart';

/// An usta's page as a customer sees it. For now only the usta opens it, as a
/// preview; the server refuses everyone else until customers are let in.
class PublicProviderProfileScreen extends ConsumerStatefulWidget {
  const PublicProviderProfileScreen({super.key, required this.providerId, this.isPreview = false});
  final String providerId;
  final bool isPreview;

  @override
  ConsumerState<PublicProviderProfileScreen> createState() => _PublicProviderProfileScreenState();
}

class _PublicProviderProfileScreenState extends ConsumerState<PublicProviderProfileScreen> {
  late final Future<PublicProviderProfile> _profile =
      ref.read(fixedPriceServiceProvider).publicProfile(widget.providerId);
  String? _district;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(title: widget.isPreview ? 'Müşterinin göreceği sayfa' : 'Usta profili'),
        body: FutureBuilder<PublicProviderProfile>(
          future: _profile,
          builder: (context, snap) {
            final error = snap.error;
            if (error != null) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: mutedText(
                    error is FirebaseFunctionsException && error.code == 'not-found'
                        ? 'Henüz kayıtlı fiyatınız yok.'
                        : SafeUserError.messageFor(error),
                  ),
                ),
              );
            }
            final profile = snap.data;
            return profile == null ? const Center(child: CircularProgressIndicator()) : _page(profile);
          },
        ),
      );

  Widget _page(PublicProviderProfile p) {
    final style = Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream);
    final district = _district ?? p.totals.keys.firstOrNull;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (widget.isPreview) ...[
          mutedText('Bu sayfa müşterilere henüz açık değil. Açıldığında böyle görünecek.'),
          const SizedBox(height: 12),
        ],
        Row(
          children: [
            CircleAvatar(
              radius: 32,
              backgroundColor: AppTheme.surfaceOlive,
              foregroundImage: p.photoUrl == null ? null : NetworkImage(p.photoUrl!),
              child: Icon(Icons.person, color: AppTheme.accentMustard),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  titleText(p.name),
                  mutedText(
                    p.rating == null
                        ? 'Yeni usta · ${p.city}'
                        : '${ProviderRatingResolver.formatScore(p.rating!)} puan · ${p.reviewCount} değerlendirme · ${p.city}',
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (district == null || p.services.isEmpty)
          mutedText('Fiyatların görünmesi için en az bir iş fiyatı ve bir ilçe servis ücreti yazın.')
        else ...[
          DropdownButtonFormField<String>(
            initialValue: district,
            isExpanded: true,
            dropdownColor: AppTheme.surfaceOlive,
            style: style,
            decoration: const InputDecoration(labelText: 'İlçe', border: OutlineInputBorder()),
            items: [for (final d in p.totals.keys) DropdownMenuItem(value: d, child: Text(d))],
            onChanged: (d) => setState(() => _district = d),
          ),
          const SizedBox(height: 8),
          mutedText('Fiyatlara servis ücreti, Cleanza hizmet bedeli ve KDV’si dahildir. '
              'Birden fazla iş birlikte alınırsa servis ücreti bir kez eklenir.'),
          for (final service in p.services) ...[
            const SizedBox(height: 16),
            titleText(service.name),
            for (final job in service.jobs) ...[
              const SizedBox(height: 8),
              SectionCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text(job.title, style: style.copyWith(fontWeight: FontWeight.w700))),
                        const SizedBox(width: 8),
                        Text(
                          formatTry(p.totals[district]![job.id]!),
                          style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 16),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    mutedText('Dahil: ${job.includes}'),
                    mutedText('Hariç: ${job.excludes}'),
                  ],
                ),
              ),
            ],
          ],
        ],
      ],
    );
  }
}
