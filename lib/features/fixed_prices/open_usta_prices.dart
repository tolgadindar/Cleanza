import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../screens/login_screen.dart';
import '../../screens/pro_profile_screen.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../auth/controller/auth_provider.dart';
import '../products/widgets/product_ui.dart';
import 'provider_prices_tab.dart';

/// Opens an usta from the price list. A visitor who has not signed in may not
/// read the usta's record, photos or reviews, so they get the prices alone.
void openUstaPrices(
  BuildContext context,
  WidgetRef ref, {
  required String providerId,
  required String name,
  required String? district,
}) {
  final signedIn = ref.read(currentUserModelProvider).valueOrNull != null;
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => signedIn
          ? ProProfileScreen(
              providerId: providerId,
              initialTab: ProProfileTab.prices,
              pricesDistrict: district,
            )
          : _VisitorPrices(providerId: providerId, name: name, district: district),
    ),
  );
}

class _VisitorPrices extends StatelessWidget {
  const _VisitorPrices({required this.providerId, required this.name, required this.district});
  final String providerId;
  final String name;
  final String? district;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: CleanzaWorkspaceAppBar(workspace: WorkspaceKind.customer, title: name),
        body: Column(
          children: [
            Expanded(child: ProviderPricesTab(providerId: providerId, initialDistrict: district)),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    mutedText('Ustanın iş fotoğraflarını ve yorumlarını görmek için giriş yapın.'),
                    const SizedBox(height: 8),
                    OutlinedButton(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(builder: (_) => const LoginScreen(userType: 'customer')),
                      ),
                      child: const Text('Giriş yap'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
}
