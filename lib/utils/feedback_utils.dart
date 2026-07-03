import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';

enum FeedbackType { success, error, info, warning }

SnackBar _buildSnackBar(String message, FeedbackType type) {
  Color bg;
  switch (type) {
    case FeedbackType.success:
      bg = const Color(0xFF5DAE6A); // soft green
      break;
    case FeedbackType.error:
      bg = const Color(0xFFC62828); // red
      break;
    case FeedbackType.info:
      bg = AppTheme.surfaceOlive;
      break;
    case FeedbackType.warning:
      bg = const Color(0xFFF9A825); // amber
      break;
  }
  return SnackBar(
    backgroundColor: bg,
    behavior: SnackBarBehavior.floating,
    content: Text(
      message,
      style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w600),
    ),
  );
}

void showThemedSnackBar(BuildContext context, String message, {FeedbackType type = FeedbackType.info}) {
  ScaffoldMessenger.of(context).showSnackBar(_buildSnackBar(message, type));
}

Future<T?> showThemedDialog<T>({
  required BuildContext context,
  required Widget title,
  required Widget content,
  List<Widget>? actions,
}) {
  return showDialog<T>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: AppTheme.surfaceOlive,
      title: DefaultTextStyle.merge(
        style: const TextStyle(color: AppTheme.textCream, fontWeight: FontWeight.w700),
        child: title,
      ),
      content: DefaultTextStyle.merge(
        style: TextStyle(color: AppTheme.textCream.withOpacity(0.9), fontWeight: FontWeight.w300),
        child: content,
      ),
      actions: actions,
    ),
  );
}

Future<T?> showThemedBottomSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
}) {
  return showModalBottomSheet<T>(
    context: context,
    backgroundColor: AppTheme.surfaceOlive,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: builder,
  );
}
