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

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Container(
        width: 96,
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
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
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
