import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'crm_shell_screen.dart';

/// Cleanza CRM operasyon paneli — canlı iş/teklif/başvuru KPI.
///
/// Admin izinleri: [CLEANZA_CORE_SPEC.md](../../CLEANZA_CORE_SPEC.md) — Bölüm 8, AT-07.
class CrmDashboardScreen extends ConsumerWidget {
  const CrmDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return const CrmShellScreen();
  }
}
