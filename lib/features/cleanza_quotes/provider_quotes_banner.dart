import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import 'cleanza_quote.dart';

/// Shown to an usta only while Cleanza waits for (or holds) a price of theirs.
class ProviderQuotesBanner extends StatefulWidget {
  const ProviderQuotesBanner({
    super.key,
    required this.uid,
    this.margin = const EdgeInsets.only(bottom: 16),
  });

  final String uid;
  final EdgeInsets margin;

  static String messageFor(int waiting) => waiting > 0
      ? '$waiting iş için fiyatınızı bekliyoruz'
      : 'Fiyatınızı aldık, sonucu haber vereceğiz';

  @override
  State<ProviderQuotesBanner> createState() => _ProviderQuotesBannerState();
}

class _ProviderQuotesBannerState extends State<ProviderQuotesBanner> {
  late Stream<List<CleanzaQuote>> _quotes = _watch();

  Stream<List<CleanzaQuote>> _watch() =>
      CleanzaQuoteService.instance.watchForProvider(widget.uid);

  @override
  void didUpdateWidget(ProviderQuotesBanner old) {
    super.didUpdateWidget(old);
    if (old.uid != widget.uid) _quotes = _watch();
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<List<CleanzaQuote>>(
      stream: _quotes,
      builder: (context, snap) {
        final open = (snap.data ?? const []).where((q) => q.isOpen);
        if (open.isEmpty) return const SizedBox.shrink();
        final waiting = open.where((q) => q.isWaiting).length;
        return Padding(
          padding: widget.margin,
          child: Material(
            color: AppTheme.surfaceOlive,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: AppTheme.accentMustard),
            ),
            child: ListTile(
              leading: Icon(
                Icons.request_quote_outlined,
                color: AppTheme.accentMustard,
              ),
              title: Text(
                ProviderQuotesBanner.messageFor(waiting),
                style: TextStyle(
                  color: AppTheme.textCream,
                  fontWeight: FontWeight.w700,
                ),
              ),
              trailing: Icon(Icons.chevron_right, color: AppTheme.secondaryGrey),
              onTap: () =>
                  Navigator.of(context).pushNamed(CleanzaQuote.providerRoute),
            ),
          ),
        );
      },
    );
  }
}
