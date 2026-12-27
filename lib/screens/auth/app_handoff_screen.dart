import 'dart:async';

import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';

import '../../core/analytics/install_referrer_service.dart';
import '../../core/theme/app_theme.dart';
import '../home_screen.dart';

/// First launch after "Android uygulamasını indir" on the web (web/indir.html):
/// the install referrer carries a one-time code for the customer's session
/// (functions/src/identity/customer_app_handoff.ts). The person confirms the
/// number first: a Play link made by somebody else must not quietly sign them
/// in to that somebody's account. Any problem leads to the normal home screen.
class AppHandoffScreen extends StatefulWidget {
  const AppHandoffScreen({super.key, required this.token, this.call, this.signIn});

  final String token;

  /// Test seams.
  final Future<Map<Object?, Object?>> Function(String action)? call;
  final Future<void> Function(String customToken)? signIn;

  @override
  State<AppHandoffScreen> createState() => _AppHandoffScreenState();
}

class _AppHandoffScreenState extends State<AppHandoffScreen> {
  String? _phoneLast4;
  bool _busy = false;
  bool _finished = false;

  @override
  void initState() {
    super.initState();
    unawaited(_peek());
  }

  Future<Map<Object?, Object?>> _call(String action) async {
    if (widget.call != null) return widget.call!(action);
    final result = await FirebaseFunctions.instance
        .httpsCallable(
          'redeemCustomerAppHandoff',
          options: HttpsCallableOptions(timeout: const Duration(seconds: 15)),
        )
        .call({'token': widget.token, 'action': action});
    return result.data as Map<Object?, Object?>;
  }

  Future<void> _peek() async {
    try {
      final last4 = (await _call('peek'))['phoneLast4']?.toString() ?? '';
      if (last4.isEmpty) return _finish();
      if (mounted) setState(() => _phoneLast4 = last4);
    } catch (e) {
      debugPrint('[AppHandoff] peek failed: ${e.runtimeType}');
      _finish();
    }
  }

  Future<void> _accept() async {
    setState(() => _busy = true);
    try {
      final token = (await _call('redeem'))['customToken']?.toString() ?? '';
      await (widget.signIn ??
          (t) => FirebaseAuth.instance.signInWithCustomToken(t))(token);
    } catch (e) {
      debugPrint('[AppHandoff] redeem failed: ${e.runtimeType}');
    }
    // Signed in: AuthGateScreen has already replaced this screen.
    _finish();
  }

  void _finish() {
    InstallReferrerService.clearHandoffToken();
    if (mounted) setState(() => _finished = true);
  }

  @override
  Widget build(BuildContext context) {
    if (_finished) return const HomeScreen();
    final last4 = _phoneLast4;
    final text = TextStyle(color: AppTheme.textCream, fontSize: 17, height: 1.4);
    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: last4 == null || _busy
                ? CircularProgressIndicator(color: AppTheme.accentMustard)
                : Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Hesabınız hazır',
                        textAlign: TextAlign.center,
                        style: text.copyWith(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Telefon numaranızın sonu $last4 ise devam edin.',
                        textAlign: TextAlign.center,
                        style: text,
                      ),
                      const SizedBox(height: 24),
                      SizedBox(
                        height: 58,
                        child: ElevatedButton(
                          key: const Key('app_handoff_accept'),
                          onPressed: _accept,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.accentMustard,
                            foregroundColor: AppTheme.backgroundOlive,
                          ),
                          child: const Text(
                            'Devam et',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 18,
                            ),
                          ),
                        ),
                      ),
                      TextButton(
                        key: const Key('app_handoff_decline'),
                        onPressed: _finish,
                        child: Text(
                          'Bu numara benim değil',
                          style: TextStyle(color: AppTheme.accentMustard),
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}
