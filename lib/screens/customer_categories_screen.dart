import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/presentation/category_image_assets.dart';
import '../core/presentation/subcategory_image_assets.dart';
import '../core/search/category_catalog_search.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/job_create/job_intake_config.dart';
import '../widgets/customer/category_subtitle_tile.dart';
import '../widgets/support/support_call_chip.dart';

/// "Kategoriler" tab of the customer shell: every service category with its
/// sub-titles, searchable down to the sub-title level.
///
/// The sub-titles come from the same static intake config the request wizard
/// uses ([JobIntakeConfig]), so what the customer finds here is what the
/// wizard offers once the category is opened.
class CustomerCategoriesScreen extends ConsumerStatefulWidget {
  const CustomerCategoriesScreen({super.key, required this.onCategoryTap});

  /// Opens the request flow for a category (same entry as the home grid).
  /// [serviceType] is populated when the customer selects an exact service.
  final void Function(Map<String, dynamic> category, String? serviceType)
  onCategoryTap;

  @override
  ConsumerState<CustomerCategoriesScreen> createState() =>
      _CustomerCategoriesScreenState();
}

class _CustomerCategoriesScreenState
    extends ConsumerState<CustomerCategoriesScreen> {
  final _controller = TextEditingController();
  final _focus = FocusNode();
  final _expanded = <String>{};
  String _query = '';

  @override
  void dispose() {
    _controller.dispose();
    _focus.dispose();
    super.dispose();
  }

  List<CategoryCatalogEntry> _entries(List<Map<String, dynamic>> categories) {
    final source = categories.isEmpty ? getDefaultCategories() : categories;
    final ordered = orderHomeCategories(source, getDefaultCategories());
    return [
      for (final c in ordered)
        CategoryCatalogEntry(
          category: c,
          name: '${c['name'] ?? ''}',
          subtitles: [
            for (final s in JobIntakeConfig.resolveCategory(
              '${c['name'] ?? ''}',
            ).serviceTypes)
              if (s.trim().isNotEmpty && s.trim().toLowerCase() != 'diğer') s,
          ],
        ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final categories =
        ref.watch(categoriesProvider).valueOrNull ?? getDefaultCategories();
    final entries = _entries(categories);
    final hits = searchCategoryCatalog(entries, _query);
    final searching = _query.trim().isNotEmpty;
    final subtitleTotal = entries.fold<int>(
      0,
      (n, e) => n + e.subtitles.length,
    );

    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onTap: () => _focus.unfocus(),
      child: ListView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 112),
        children: [
          _SearchField(
            controller: _controller,
            focusNode: _focus,
            onChanged: (v) => setState(() => _query = v),
            onClear: () {
              _controller.clear();
              setState(() => _query = '');
            },
          ),
          const SizedBox(height: 12),
          Text(
            searching
                ? (hits.isEmpty
                      ? 'Sonuç bulunamadı'
                      : '${hits.length} kategoride sonuç')
                : '${entries.length} kategori • $subtitleTotal alt başlık',
            style: TextStyle(
              color: AppTheme.secondaryGrey,
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.2,
            ),
          ),
          const SizedBox(height: 12),
          if (hits.isEmpty)
            _EmptyState(query: _query.trim())
          else
            for (final hit in hits)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _CategoryCard(
                  hit: hit,
                  searching: searching,
                  expanded:
                      _expanded.contains(hit.entry.name) ||
                      (searching && hit.matchedSubtitles.isNotEmpty),
                  onToggle: () => setState(() {
                    if (!_expanded.add(hit.entry.name)) {
                      _expanded.remove(hit.entry.name);
                    }
                  }),
                  onOpen: (serviceType) =>
                      widget.onCategoryTap(hit.entry.category, serviceType),
                ),
              ),
          const SizedBox(height: 8),
          Text(
            'Aradığın hizmeti bulamadın mı?',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
          ),
          const SizedBox(height: 8),
          const SupportCallChip(),
        ],
      ),
    );
  }
}

class _SearchField extends StatelessWidget {
  const _SearchField({
    required this.controller,
    required this.focusNode,
    required this.onChanged,
    required this.onClear,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final ValueChanged<String> onChanged;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: AppTheme.accentMustard.withValues(alpha: 0.35),
        ),
        boxShadow: [
          BoxShadow(
            color: AppTheme.backgroundOlive.withValues(alpha: 0.2),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: TextField(
        controller: controller,
        focusNode: focusNode,
        onChanged: onChanged,
        textInputAction: TextInputAction.search,
        style: TextStyle(color: AppTheme.textCream, fontSize: 15),
        cursorColor: AppTheme.accentMustard,
        decoration: InputDecoration(
          hintText: 'Hizmet veya alt başlık ara (ör. priz, petek, koltuk)',
          hintStyle: TextStyle(
            color: AppTheme.textCream.withValues(alpha: 0.5),
            fontSize: 14,
          ),
          prefixIcon: Icon(Icons.search_rounded, color: AppTheme.accentMustard),
          suffixIcon: controller.text.isEmpty
              ? null
              : IconButton(
                  tooltip: 'Temizle',
                  onPressed: onClear,
                  icon: Icon(
                    Icons.close_rounded,
                    color: AppTheme.textCream.withValues(alpha: 0.7),
                  ),
                ),
          border: InputBorder.none,
          enabledBorder: InputBorder.none,
          focusedBorder: InputBorder.none,
          contentPadding: const EdgeInsets.symmetric(vertical: 16),
        ),
      ),
    );
  }
}

class _CategoryCard extends StatelessWidget {
  const _CategoryCard({
    required this.hit,
    required this.searching,
    required this.expanded,
    required this.onToggle,
    required this.onOpen,
  });

  final CategorySearchHit hit;
  final bool searching;
  final bool expanded;
  final VoidCallback onToggle;
  final ValueChanged<String?> onOpen;

  @override
  Widget build(BuildContext context) {
    final entry = hit.entry;
    final imageAsset = CategoryImageAssets.resolve(entry.category);
    final matched = hit.matchedSubtitles.toSet();

    return Container(
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: expanded
              ? AppTheme.accentMustard.withValues(alpha: 0.5)
              : AppTheme.secondaryGrey.withValues(alpha: 0.2),
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: entry.subtitles.isEmpty ? () => onOpen(null) : onToggle,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(14),
                    child: SizedBox(
                      width: 88,
                      height: 88,
                      child: imageAsset == null
                          ? ColoredBox(
                              color: AppTheme.accentMustard.withValues(
                                alpha: 0.16,
                              ),
                              child: Icon(
                                Icons.handyman_outlined,
                                color: AppTheme.textCream,
                              ),
                            )
                          : Image.asset(
                              imageAsset,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) => ColoredBox(
                                color: AppTheme.accentMustard.withValues(
                                  alpha: 0.16,
                                ),
                                child: Icon(
                                  Icons.handyman_outlined,
                                  color: AppTheme.textCream,
                                ),
                              ),
                            ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          entry.name,
                          style: TextStyle(
                            color: AppTheme.textCream,
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          searching && matched.isNotEmpty
                              ? '${matched.length} eşleşen alt başlık'
                              : '${entry.subtitles.length} alt başlık',
                          style: TextStyle(
                            color: searching && matched.isNotEmpty
                                ? AppTheme.accentMustard
                                : AppTheme.secondaryGrey,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (entry.subtitles.isNotEmpty)
                    AnimatedRotation(
                      turns: expanded ? 0.5 : 0,
                      duration: const Duration(milliseconds: 200),
                      child: Icon(
                        Icons.keyboard_arrow_down_rounded,
                        color: AppTheme.accentMustard,
                        size: 28,
                      ),
                    )
                  else
                    Icon(Icons.chevron_right, color: AppTheme.accentMustard),
                ],
              ),
            ),
          ),
          AnimatedSize(
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            alignment: Alignment.topCenter,
            child: expanded && entry.subtitles.isNotEmpty
                ? Padding(
                    padding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Divider(
                          height: 1,
                          color: AppTheme.secondaryGrey.withValues(alpha: 0.2),
                        ),
                        const SizedBox(height: 12),
                        SizedBox(
                          height: 104,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            itemCount: entry.subtitles.length,
                            separatorBuilder: (_, __) =>
                                const SizedBox(width: 10),
                            itemBuilder: (context, i) {
                              final s = entry.subtitles[i];
                              return CategorySubtitleTile(
                                label: s,
                                imageAsset: SubcategoryImageAssets.resolve(
                                  entry.name,
                                  s,
                                ),
                                highlighted: matched.contains(s),
                                onTap: () => onOpen(s),
                              );
                            },
                          ),
                        ),
                        const SizedBox(height: 14),
                        FilledButton.icon(
                          onPressed: () => onOpen(null),
                          icon: const Icon(
                            Icons.arrow_forward_rounded,
                            size: 18,
                          ),
                          label: Text('${entry.name} için talep oluştur'),
                          style: FilledButton.styleFrom(
                            backgroundColor: AppTheme.accentMustard,
                            foregroundColor: Colors.black,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                            textStyle: const TextStyle(
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                  )
                : const SizedBox(width: double.infinity),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.query});

  final String query;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 48),
      child: Column(
        children: [
          Icon(
            Icons.search_off_rounded,
            size: 48,
            color: AppTheme.secondaryGrey,
          ),
          const SizedBox(height: 14),
          Text(
            '"$query" için sonuç bulunamadı',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: AppTheme.textCream,
              fontSize: 16,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            'Daha kısa bir kelime deneyin ya da kategori adıyla arayın.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13),
          ),
        ],
      ),
    );
  }
}
