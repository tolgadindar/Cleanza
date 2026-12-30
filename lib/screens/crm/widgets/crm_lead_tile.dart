import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/theme/app_theme.dart';
import '../../../utils/feedback_utils.dart';

/// One ad-lead row of the CRM lead lists. On a phone the status chip and the
/// buttons go under the text: beside it they leave no room for the text.
class CrmLeadTile extends StatelessWidget {
  const CrmLeadTile({
    super.key,
    required this.title,
    required this.subtitle,
    required this.actions,
  });

  final String title;
  final String subtitle;
  final List<Widget> actions;

  static const double _sideBySideWidth = 620;

  @override
  Widget build(BuildContext context) {
    // Each action is its own accessibility node. Without this the status chip's
    // tap merges into the whole row, so with accessibility on (web: a DOM
    // click on the row's text) the row marked someone "Arandı" (30 Dec 2026).
    final actions = [
      for (final action in this.actions)
        Semantics(container: true, child: action),
    ];
    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= _sideBySideWidth;
        final tile = ListTile(
          contentPadding: EdgeInsets.zero,
          isThreeLine: true,
          title: Text(
            title,
            style: TextStyle(
              color: AppTheme.textCream,
              fontWeight: FontWeight.w600,
            ),
          ),
          subtitle: Text(
            subtitle,
            style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 12),
          ),
          trailing: wide
              ? Row(mainAxisSize: MainAxisSize.min, children: actions)
              : null,
        );
        if (wide) return tile;
        return Column(
          children: [
            tile,
            Align(
              alignment: Alignment.centerRight,
              child: Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                children: actions,
              ),
            ),
          ],
        );
      },
    );
  }
}

/// "Ara": opens the phone's dialer (web CRM: whatever handles `tel:`).
class CrmCallButton extends StatelessWidget {
  const CrmCallButton({super.key, required this.phone});

  final String phone;

  Future<void> _call(BuildContext context) async {
    try {
      if (await launchUrl(Uri(scheme: 'tel', path: phone))) return;
    } catch (_) {
      // No dialer on this device: say so below.
    }
    if (context.mounted) {
      showThemedSnackBar(
        context,
        'Arama açılamadı. Numara: $phone',
        type: FeedbackType.error,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: 'Ara',
      icon: Icon(Icons.call, color: AppTheme.accentMustard),
      onPressed: () => _call(context),
    );
  }
}
