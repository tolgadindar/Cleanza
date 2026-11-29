import 'package:flutter/material.dart';

import '../../core/presentation/category_image_assets.dart';
import '../../core/theme/app_theme.dart';

/// Small rounded category thumbnail for corporate screens — same 60x60
/// image-or-icon treatment customer_categories_screen.dart already uses,
/// just sized down (default 36) to sit inline in chips/list rows instead of
/// a full category card.
class CorporateCategoryThumb extends StatelessWidget {
  const CorporateCategoryThumb({
    super.key,
    required this.categoryId,
    this.size = 36,
    this.fallbackIcon = Icons.handyman_outlined,
  });

  final String categoryId;
  final double size;
  final IconData fallbackIcon;

  @override
  Widget build(BuildContext context) {
    final imageAsset = CategoryImageAssets.resolve({'id': categoryId});
    return ClipRRect(
      borderRadius: BorderRadius.circular(size / 3.3),
      child: SizedBox(
        width: size,
        height: size,
        child: imageAsset == null
            ? ColoredBox(
                color: AppTheme.accentMustard.withValues(alpha: 0.16),
                child: Icon(
                  fallbackIcon,
                  color: AppTheme.textCream,
                  size: size * 0.55,
                ),
              )
            : Image.asset(
                imageAsset,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => ColoredBox(
                  color: AppTheme.accentMustard.withValues(alpha: 0.16),
                  child: Icon(
                    fallbackIcon,
                    color: AppTheme.textCream,
                    size: size * 0.55,
                  ),
                ),
              ),
      ),
    );
  }
}

/// Generic (non-service-catalog) icon thumbnail for things CategoryImageAssets
/// has no photo for — maintenance plan types (facility kind, not a trade),
/// team roles. Same shape/size as [CorporateCategoryThumb] so rows stay
/// visually consistent whichever one a screen uses.
class CorporateIconThumb extends StatelessWidget {
  const CorporateIconThumb({
    super.key,
    required this.icon,
    this.size = 36,
  });

  final IconData icon;
  final double size;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(size / 3.3),
      child: SizedBox(
        width: size,
        height: size,
        child: ColoredBox(
          color: AppTheme.accentMustard.withValues(alpha: 0.16),
          child: Icon(icon, color: AppTheme.textCream, size: size * 0.55),
        ),
      ),
    );
  }
}
