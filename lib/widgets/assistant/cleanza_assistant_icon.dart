import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Distinctive Cleanza Rehber mark — chat bubble, “C” motif, sparkle accent.
class CleanzaAssistantIcon extends StatelessWidget {
  const CleanzaAssistantIcon({
    super.key,
    this.size = 26,
    this.iconColor,
    this.sparkleColor,
  });

  final double size;
  final Color? iconColor;
  final Color? sparkleColor;

  @override
  Widget build(BuildContext context) {
    final iconColor = this.iconColor ?? AppTheme.accentMustard;
    final sparkleColor = this.sparkleColor ?? AppTheme.textCream;
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _CleanzaRehberIconPainter(
          iconColor: iconColor,
          sparkleColor: sparkleColor,
        ),
      ),
    );
  }
}

class _CleanzaRehberIconPainter extends CustomPainter {
  _CleanzaRehberIconPainter({
    required this.iconColor,
    required this.sparkleColor,
  });

  final Color iconColor;
  final Color sparkleColor;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final bubblePaint = Paint()
      ..color = iconColor
      ..style = PaintingStyle.fill;

    final bubble = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.06, h * 0.08, w * 0.78, h * 0.62),
      Radius.circular(w * 0.18),
    );
    canvas.drawRRect(bubble, bubblePaint);

    final tail = Path()
      ..moveTo(w * 0.28, h * 0.68)
      ..lineTo(w * 0.18, h * 0.88)
      ..lineTo(w * 0.42, h * 0.68)
      ..close();
    canvas.drawPath(tail, bubblePaint);

    final cPaint = Paint()
      ..color = AppTheme.backgroundOlive
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.11
      ..strokeCap = StrokeCap.round;

    final cPath = Path()
      ..moveTo(w * 0.58, h * 0.28)
      ..arcToPoint(
        Offset(w * 0.58, h * 0.52),
        radius: Radius.circular(w * 0.14),
        clockwise: false,
      );
    canvas.drawPath(cPath, cPaint);

    final sparklePaint = Paint()
      ..color = sparkleColor
      ..style = PaintingStyle.fill;

    final cx = w * 0.78;
    final cy = h * 0.18;
    final r = w * 0.07;
    final star = Path();
    for (var i = 0; i < 4; i++) {
      final angle = (i * 90 - 45) * math.pi / 180;
      final outerX = cx + r * 1.4 * math.cos(angle);
      final outerY = cy + r * 1.4 * math.sin(angle);
      if (i == 0) {
        star.moveTo(outerX, outerY);
      } else {
        star.lineTo(outerX, outerY);
      }
      final innerAngle = angle + math.pi / 4;
      star.lineTo(
        cx + r * 0.35 * math.cos(innerAngle),
        cy + r * 0.35 * math.sin(innerAngle),
      );
    }
    star.close();
    canvas.drawPath(star, sparklePaint);
  }

  @override
  bool shouldRepaint(covariant _CleanzaRehberIconPainter oldDelegate) =>
      oldDelegate.iconColor != iconColor ||
      oldDelegate.sparkleColor != sparkleColor;
}
