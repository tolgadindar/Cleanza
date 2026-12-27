import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/users/contact_text.dart';
import '../products/widgets/product_ui.dart';
import 'portfolio_item.dart';

/// A photo from the network with a quiet placeholder while loading or missing.
class PortfolioPhoto extends StatelessWidget {
  const PortfolioPhoto(this.url, {super.key, this.fit = BoxFit.cover});
  final String url;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) {
    Widget icon(IconData data) => ColoredBox(
          color: AppTheme.backgroundOlive,
          child: Center(child: Icon(data, color: AppTheme.secondaryGrey, size: 32)),
        );
    if (url.isEmpty) return icon(Icons.broken_image_outlined);
    return Image.network(
      url,
      fit: fit,
      width: double.infinity,
      height: double.infinity,
      loadingBuilder: (_, child, progress) => progress == null ? child : icon(Icons.image_outlined),
      errorBuilder: (_, __, ___) => icon(Icons.broken_image_outlined),
    );
  }
}

/// Before and after side by side, each with its label.
class BeforeAfterPhotos extends StatelessWidget {
  const BeforeAfterPhotos({super.key, required this.before, required this.after});
  final Widget before;
  final Widget after;

  @override
  Widget build(BuildContext context) {
    Widget side(String label, Widget photo) => Expanded(
          child: Stack(
            fit: StackFit.expand,
            children: [
              photo,
              Positioned(left: 8, top: 8, child: _PhotoLabel(label)),
            ],
          ),
        );
    return Row(children: [side('Öncesi', before), const SizedBox(width: 2), side('Sonrası', after)]);
  }
}

class _PhotoLabel extends StatelessWidget {
  const _PhotoLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.65), borderRadius: BorderRadius.circular(8)),
        child: Text(
          text,
          style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700),
        ),
      );
}

/// One work sample; a tap opens the photos full screen.
class PortfolioCard extends StatelessWidget {
  const PortfolioCard({super.key, required this.item, this.onDelete});
  final PortfolioItem item;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final title = ContactText.hide(item.title);
    final description = ContactText.hide(item.description);
    final before = item.beforeImageUrl;
    return SectionCard(
      padding: EdgeInsets.zero,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(13),
        child: InkWell(
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => PortfolioViewer(item: item)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AspectRatio(
                aspectRatio: 4 / 3,
                child: before == null
                    ? PortfolioPhoto(item.imageUrl)
                    : BeforeAfterPhotos(before: PortfolioPhoto(before), after: PortfolioPhoto(item.imageUrl)),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 4, 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          titleText(title),
                          if (description.isNotEmpty) mutedText(description),
                        ],
                      ),
                    ),
                    if (onDelete != null)
                      IconButton(
                        tooltip: 'Sil',
                        onPressed: onDelete,
                        icon: Icon(Icons.delete_outline, color: AppTheme.textCream),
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

/// Full screen photos: swipe between before and after, pinch to zoom.
class PortfolioViewer extends StatelessWidget {
  const PortfolioViewer({super.key, required this.item});
  final PortfolioItem item;

  @override
  Widget build(BuildContext context) {
    final before = item.beforeImageUrl;
    final tabs = [
      if (before != null) ('Öncesi', before),
      (before == null ? '' : 'Sonrası', item.imageUrl),
    ];
    return DefaultTabController(
      length: tabs.length,
      child: Scaffold(
        backgroundColor: Colors.black,
        appBar: AppBar(
          backgroundColor: Colors.black,
          foregroundColor: Colors.white,
          title: Text(ContactText.hide(item.title), style: const TextStyle(color: Colors.white, fontSize: 16)),
          bottom: before == null
              ? null
              : TabBar(
                  labelColor: Colors.white,
                  unselectedLabelColor: Colors.white70,
                  indicatorColor: Colors.white,
                  tabs: [for (final (label, _) in tabs) Tab(text: label)],
                ),
        ),
        body: TabBarView(
          children: [
            for (final (_, url) in tabs)
              InteractiveViewer(maxScale: 5, child: PortfolioPhoto(url, fit: BoxFit.contain)),
          ],
        ),
      ),
    );
  }
}
