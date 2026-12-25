import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../utils/turkish_cities.dart';
import '../product_marketplace_models.dart';

/// Ürün pazaryeri ekranlarının ortak küçük parçaları.

List<String> izmirDistricts() => TurkishCities.districtsForCity(ProductMarketplace.pilotCity);

/// Görselsiz ürün / kategori çipi için kategori ikonu.
IconData productTypeIcon(String? productType) => switch (productType) {
      'aydinlatma' => Icons.lightbulb_outline,
      'priz_anahtar' => Icons.power_outlined,
      'sigorta' => Icons.electrical_services,
      'su_isitici' => Icons.water_drop_outlined,
      'aspirator' => Icons.air,
      'vantilator' => Icons.wind_power,
      'akilli_ev' => Icons.sensors,
      'klima' => Icons.ac_unit,
      'kombi' => Icons.local_fire_department_outlined,
      'camasir_kurutma' => Icons.local_laundry_service_outlined,
      'bulasik_makinesi' => Icons.wash_outlined,
      'buzdolabi' => Icons.kitchen_outlined,
      'ankastre_pisirme' => Icons.microwave_outlined,
      'su_aritma' => Icons.opacity,
      'batarya' => Icons.shower_outlined,
      'vitrifiye' => Icons.bathtub_outlined,
      'kilit' => Icons.lock_outline,
      'tv_aski' => Icons.tv_outlined,
      'perde_kornis' => Icons.curtains_outlined,
      'raf' => Icons.shelves,
      'mobilya' => Icons.chair_outlined,
      'ev_esyasi' => Icons.home_outlined,
      'ic_kapi' => Icons.door_front_door_outlined,
      'dolap' => Icons.door_sliding_outlined,
      'demir_kapi' => Icons.door_back_door_outlined,
      'demir_korkuluk' => Icons.fence_outlined,
      _ => Icons.light_outlined,
    };

/// Hizmet çipi ikonu = hizmetin ilk ürün kategorisinin ikonu.
IconData productServiceIcon(String service) {
  final types = ProductMarketplace.typesForService(service);
  return productTypeIcon(types.isEmpty ? null : types.first);
}

/// Müşteri ekranlarında 2. el ilanın belirgin etiketi.
class UsedBadge extends StatelessWidget {
  const UsedBadge({super.key, this.warrantyMonths});
  final int? warrantyMonths;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: AppTheme.accentMustard.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: AppTheme.accentMustard),
      ),
      child: Text(
        warrantyMonths != null && warrantyMonths! > 0
            ? '2. el · $warrantyMonths ay usta garantisi'
            : '2. el',
        style: TextStyle(color: AppTheme.accentMustard, fontSize: 11, fontWeight: FontWeight.w800),
      ),
    );
  }
}

class ProductImage extends StatelessWidget {
  const ProductImage({
    super.key,
    required this.url,
    this.height,
    this.radius = 12,
    this.productType,
  });
  final String? url;
  final double? height;
  final double radius;

  /// Yer tutucu ikonu için (yoksa avize ikonu).
  final String? productType;

  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      height: height,
      color: AppTheme.surfaceOlive,
      alignment: Alignment.center,
      child: Icon(productTypeIcon(productType), color: AppTheme.secondaryGrey, size: 40),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: (url == null || url!.isEmpty)
          ? placeholder
          : CachedNetworkImage(
              imageUrl: url!,
              height: height,
              width: double.infinity,
              fit: BoxFit.cover,
              placeholder: (_, __) => placeholder,
              errorWidget: (_, __, ___) => placeholder,
            ),
    );
  }
}

class DistrictPicker extends StatelessWidget {
  const DistrictPicker({super.key, required this.value, required this.onChanged, this.label = 'İlçeniz'});
  final String? value;
  final ValueChanged<String?> onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String>(
      value: value,
      isExpanded: true,
      dropdownColor: AppTheme.surfaceOlive,
      style: TextStyle(color: AppTheme.textCream),
      decoration: InputDecoration(
        labelText: '$label (${ProductMarketplace.pilotCity})',
        labelStyle: TextStyle(color: AppTheme.secondaryGrey),
        prefixIcon: Icon(Icons.place_outlined, color: AppTheme.accentMustard),
        border: const OutlineInputBorder(),
      ),
      items: izmirDistricts()
          .map((d) => DropdownMenuItem(value: d, child: Text(d)))
          .toList(),
      onChanged: onChanged,
    );
  }
}

class SectionCard extends StatelessWidget {
  const SectionCard({super.key, required this.child, this.padding = const EdgeInsets.all(14)});
  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.25)),
      ),
      child: child,
    );
  }
}

class StageChip extends StatelessWidget {
  const StageChip({super.key, required this.label, required this.stage});
  final String label;
  final ProductOrderStage stage;

  @override
  Widget build(BuildContext context) {
    final color = switch (stage) {
      ProductOrderStage.completed => CleanzaColors.success,
      ProductOrderStage.cancelled => CleanzaColors.error,
      ProductOrderStage.installed => CleanzaColors.info,
      _ => AppTheme.accentMustard,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: color.withValues(alpha: 0.6)),
      ),
      child: Text(label, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
    );
  }
}

Text titleText(String text) => Text(
      text,
      style: TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w800, fontSize: 16),
    );

Text mutedText(String text) => Text(
      text,
      style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.72), height: 1.4),
    );
