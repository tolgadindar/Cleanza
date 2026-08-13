import 'package:flutter/material.dart';

import '../../core/constants/app_constants.dart';

/// Canonical Cleanza mark used in authenticated workspace headers.
class CleanzaHomeLogo extends StatelessWidget {
  const CleanzaHomeLogo({
    super.key,
    required this.onTap,
    this.size = 42,
  });

  final VoidCallback onTap;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'Cleanza ana sayfasına git',
      child: Tooltip(
        message: 'Ana sayfa',
        child: InkResponse(
          key: const Key('cleanza_home_logo'),
          onTap: onTap,
          radius: size / 2 + 6,
          child: SizedBox.square(
            dimension: size,
            child: Padding(
              padding: const EdgeInsets.all(2),
              child: Image.asset(
                AppConstants.logoPath,
                fit: BoxFit.contain,
                filterQuality: FilterQuality.high,
                errorBuilder: (_, __, ___) => const Icon(Icons.home_outlined),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
