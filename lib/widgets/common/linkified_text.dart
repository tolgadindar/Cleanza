import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

/// Plain text whose web addresses (`https://…`, `www.…`, or bare
/// `domain.tld/path` such as `instagram.com/reel/…`) are tappable and open in
/// the browser / app. Used for staff-written notification bodies (CRM Toplu
/// Mesaj), where a pasted link was previously dead text.
class LinkifiedText extends StatefulWidget {
  const LinkifiedText(this.text, {super.key, this.style, this.linkColor});

  final String text;
  final TextStyle? style;
  final Color? linkColor;

  /// Domain with at least one dot and a 2+ letter TLD, optional scheme and
  /// path. Trailing sentence punctuation is trimmed in [splitLinks].
  static final RegExp _url = RegExp(
    r'(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?',
    caseSensitive: false,
  );

  /// Splits [text] into plain and link segments; a link's `url` is the
  /// launchable https URL. Pure, for tests.
  static List<({String text, Uri? url})> splitLinks(String text) {
    final out = <({String text, Uri? url})>[];
    var last = 0;
    for (final m in _url.allMatches(text)) {
      var raw = m.group(0)!;
      // "…/DgshhTAiUkk." -> the dot ends the sentence, not the URL.
      final trimmed = raw.replaceFirst(RegExp(r'[.,;:!?)]+$'), '');
      final end = m.start + trimmed.length;
      raw = trimmed;
      final uri = Uri.tryParse(
        raw.toLowerCase().startsWith('http') ? raw : 'https://$raw',
      );
      if (uri == null || uri.host.isEmpty) continue;
      if (m.start > last) out.add((text: text.substring(last, m.start), url: null));
      out.add((text: raw, url: uri));
      last = end;
    }
    if (last < text.length) out.add((text: text.substring(last), url: null));
    return out;
  }

  @override
  State<LinkifiedText> createState() => _LinkifiedTextState();
}

class _LinkifiedTextState extends State<LinkifiedText> {
  final List<TapGestureRecognizer> _recognizers = [];

  @override
  void dispose() {
    for (final r in _recognizers) {
      r.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    for (final r in _recognizers) {
      r.dispose();
    }
    _recognizers.clear();
    final segments = LinkifiedText.splitLinks(widget.text);
    if (segments.every((s) => s.url == null)) {
      return Text(widget.text, style: widget.style);
    }
    final linkStyle = (widget.style ?? const TextStyle()).copyWith(
      color: widget.linkColor ?? Theme.of(context).colorScheme.primary,
      decoration: TextDecoration.underline,
    );
    final spans = <InlineSpan>[];
    for (final s in segments) {
      if (s.url == null) {
        spans.add(TextSpan(text: s.text));
        continue;
      }
      final url = s.url!;
      final recognizer = TapGestureRecognizer()
        ..onTap = () => launchUrl(url, mode: LaunchMode.externalApplication);
      _recognizers.add(recognizer);
      spans.add(TextSpan(text: s.text, style: linkStyle, recognizer: recognizer));
    }
    return Text.rich(TextSpan(style: widget.style, children: spans));
  }
}
