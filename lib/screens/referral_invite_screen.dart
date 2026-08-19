import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:flutter/services.dart';

import '../core/errors/safe_user_error.dart';
import '../core/theme/app_theme.dart';
import '../services/pricing_service.dart';
import '../utils/feedback_utils.dart';

/// Referans kodu üretme/gösterme — backend tam kuruluydu
/// (createReferralCode / validateReferralCode / finalizeReferralReward,
/// functions/src/pricing/pricing_system.ts) ama hiçbir ekran bağlamıyordu.
class ReferralInviteScreen extends StatefulWidget {
  const ReferralInviteScreen({super.key});

  @override
  State<ReferralInviteScreen> createState() => _ReferralInviteScreenState();
}

class _ReferralInviteScreenState extends State<ReferralInviteScreen> {
  final _service = PricingService();
  bool _loading = true;
  String? _code;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await _service.createReferralCode();
      if (!mounted) return;
      setState(() {
        _code = '${result['code'] ?? ''}';
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = SafeUserError.messageFor(e);
        _loading = false;
      });
    }
  }

  void _copyCode() {
    final code = _code;
    if (code == null || code.isEmpty) return;
    Clipboard.setData(ClipboardData(text: code));
    showThemedSnackBar(context, 'Kod kopyalandı.', type: FeedbackType.success);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(title: 'Arkadaşını Davet Et'),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  _error!,
                  style: const TextStyle(color: AppTheme.textCream),
                  textAlign: TextAlign.center,
                ),
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const Text(
                  'Cleanza\'yı bir arkadaşına önerin',
                  style: TextStyle(
                    color: AppTheme.textCream,
                    fontWeight: FontWeight.w700,
                    fontSize: 18,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Kayıt olurken bu kodu girsinler. Kaydınız Cleanza ekibi '
                  'tarafından onaylandığında ödülünüz hesabınıza tanımlanır.',
                  style: TextStyle(
                    color: AppTheme.textCream.withValues(alpha: 0.85),
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 24),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: AppTheme.surfaceOlive,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppTheme.accentMustard),
                  ),
                  child: Column(
                    children: [
                      const Text(
                        'Referans Kodunuz',
                        style: TextStyle(
                          color: AppTheme.secondaryGrey,
                          fontSize: 12,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _code ?? '-',
                        style: const TextStyle(
                          color: AppTheme.accentMustard,
                          fontWeight: FontWeight.w900,
                          fontSize: 28,
                          letterSpacing: 2,
                        ),
                      ),
                      const SizedBox(height: 16),
                      SizedBox(
                        width: double.infinity,
                        child: OutlinedButton.icon(
                          onPressed: _copyCode,
                          icon: const Icon(Icons.copy, size: 18),
                          label: const Text('Kodu Kopyala'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppTheme.accentMustard,
                            side: const BorderSide(
                              color: AppTheme.accentMustard,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }
}
