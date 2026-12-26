import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Small image-first subcategory ("hizmet türü") tile — shared by the home
/// screen's category storefront sheet and the Kategoriler tab (2026-11-23),
/// so both surfaces show the same visual treatment instead of two different
/// pickers. Sized smaller than the parent category's own image per the
/// "ana kategori görseli daha büyük" layout spec. Falls back to an icon when
/// no photo exists yet for this label (see SubcategoryImageAssets) — never a
/// blank tile.
class CategorySubtitleTile extends StatelessWidget {
  const CategorySubtitleTile({
    super.key,
    required this.label,
    required this.imageAsset,
    required this.onTap,
    this.highlighted = false,
  });

  final String label;
  final String? imageAsset;
  final bool highlighted;
  final VoidCallback onTap;

  static const double _width = 96;
  static const double _maxWidth = 180;

  @override
  Widget build(BuildContext context) {
    // Grows with the system text size so a long word is not split in two.
    final width = MediaQuery.textScalerOf(
      context,
    ).scale(_width).clamp(_width, _maxWidth);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        width: width,
        padding: const EdgeInsets.all(5),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: highlighted ? AppTheme.accentMustard : Colors.transparent,
            width: 2,
          ),
        ),
        child: Column(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                width: 78,
                height: 78,
                child: imageAsset == null
                    ? ColoredBox(
                        color: AppTheme.accentMustard.withValues(alpha: 0.16),
                        child: Icon(
                          Icons.handyman_outlined,
                          color: AppTheme.textCream,
                          size: 22,
                        ),
                      )
                    : Image.asset(
                        imageAsset!,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => ColoredBox(
                          color: AppTheme.accentMustard.withValues(alpha: 0.16),
                          child: Icon(
                            Icons.handyman_outlined,
                            color: AppTheme.textCream,
                            size: 22,
                          ),
                        ),
                      ),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: highlighted
                    ? AppTheme.accentMustard
                    : AppTheme.textCream,
                fontSize: 12,
                fontWeight: highlighted ? FontWeight.w800 : FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Horizontally scrolling row of [CategorySubtitleTile]s that is as tall as its
/// tallest tile. A fixed height cannot work here: the label's height depends on
/// the theme's line height, the label's length and the system text size.
class CategorySubtitleStrip extends StatelessWidget {
  const CategorySubtitleStrip({super.key, required this.tiles});

  final List<CategorySubtitleTile> tiles;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 10,
        children: tiles,
      ),
    );
  }
}
