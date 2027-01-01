import 'package:cloud_functions/cloud_functions.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_theme.dart';
import '../auth/controller/auth_provider.dart';
import '../products/product_marketplace_models.dart' show formatTry;
import '../products/widgets/product_ui.dart';
import '../products/widgets/provider_products_section.dart';
import 'fixed_price_models.dart';
import 'fixed_price_order_screen.dart';
import 'fixed_price_service.dart';

/// The "Fiyatlar" tab of an usta's profile: customer totals per district, then
/// the products the usta sells. The server refuses every customer until fixed
/// prices are opened; [isPreview] is the usta looking at their own page.
class ProviderPricesTab extends ConsumerStatefulWidget {
  const ProviderPricesTab({super.key, required this.providerId, this.isPreview = false, this.initialDistrict});
  final String providerId;
  final bool isPreview;

  /// The district the customer was comparing prices in.
  final String? initialDistrict;

  @override
  ConsumerState<ProviderPricesTab> createState() => _ProviderPricesTabState();
}

class _ProviderPricesTabState extends ConsumerState<ProviderPricesTab> with AutomaticKeepAliveClientMixin {
  late Future<PublicProviderPrices> _prices = _load();
  late String? _district = widget.initialDistrict;

  Future<PublicProviderPrices> _load() => ref.read(fixedPriceServiceProvider).publicPrices(widget.providerId);

  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final user = ref.watch(currentUserModelProvider).valueOrNull;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        FutureBuilder<PublicProviderPrices>(
          future: _prices,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()));
            }
            final error = snap.error;
            final prices = snap.data;
            if (error != null && !(error is FirebaseFunctionsException && error.code == 'not-found')) {
              return Column(
                children: [
                  mutedText('Fiyatlar şu an yüklenemedi.'),
                  TextButton(onPressed: () => setState(() => _prices = _load()), child: const Text('Tekrar dene')),
                ],
              );
            }
            if (prices == null || prices.totals.isEmpty || prices.services.isEmpty) {
              return mutedText(
                widget.isPreview
                    ? 'Fiyatların görünmesi için Fiyatlarım sayfasında en az bir iş fiyatı ve bir ilçe servis ücreti yazın.'
                    : 'Bu usta henüz sabit fiyat yayınlamadı. İş talebi açtığınızda size özel teklif verebilir.',
              );
            }
            // "Merkez" exists in many provinces: the own district counts only in the same one.
            final list = _list(prices, user?.city == prices.city ? user?.district : null);
            if (!widget.isPreview) return list;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                mutedText(prices.customerOpen
                    ? 'Müşteriler fiyatlarınızı böyle görüyor.'
                    : 'Fiyatlarınız müşterilere henüz açık değil. Açıldığında böyle görünecek.'),
                const SizedBox(height: 12),
                list,
              ],
            );
          },
        ),
        ProviderProductsSection(providerId: widget.providerId),
      ],
    );
  }

  bool _canOrder(PublicProviderPrices p, String district, String jobId) =>
      !widget.isPreview &&
      p.order != null &&
      p.order!.districts.contains(district) &&
      p.order!.questions.containsKey(jobId);

  Widget _list(PublicProviderPrices p, String? home) {
    final style = Theme.of(context).textTheme.bodyLarge!.copyWith(color: AppTheme.textCream);
    final wanted = _district ?? home;
    final district = p.totals.containsKey(wanted) ? wanted! : p.totals.keys.first;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<String>(
          key: ValueKey(district),
          initialValue: district,
          isExpanded: true,
          dropdownColor: AppTheme.surfaceOlive,
          style: style,
          decoration: const InputDecoration(labelText: 'İşin yapılacağı ilçe', border: OutlineInputBorder()),
          items: [for (final d in p.totals.keys) DropdownMenuItem(value: d, child: Text(d))],
          onChanged: (d) => setState(() => _district = d),
        ),
        const SizedBox(height: 8),
        mutedText('Ödeyeceğiniz toplam tutar. Servis ücreti, Cleanza hizmet bedeli ve KDV’si içindedir. '
            'Birden fazla iş birlikte alınırsa servis ücreti bir kez eklenir.'),
        if (!widget.isPreview && p.order == null) ...[
          const SizedBox(height: 8),
          mutedText('Bu fiyatlara uygulamadan sipariş vermek henüz açık değil. '
              'Talep oluşturursanız ustalar size teklif verebilir.'),
        ],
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
                        style: TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w800, fontSize: 18),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  mutedText('Dahil: ${job.includes}'),
                  mutedText('Hariç: ${job.excludes}'),
                  if (_canOrder(p, district, job.id)) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => FixedPriceOrderScreen(
                              providerId: widget.providerId,
                              prices: p,
                              district: district,
                              firstJobId: job.id,
                            ),
                          ),
                        ),
                        child: const Text('Bu fiyata sipariş ver'),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      ],
    );
  }
}
