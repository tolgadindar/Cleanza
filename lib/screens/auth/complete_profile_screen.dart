import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

/// Shown to a signed-in account that has no `users/{uid}` profile (a sign-up
/// that stopped half way). The person picks a side once and the normal profile
/// creation runs; routing then follows the new profile on its own.
class CompleteProfileScreen extends StatefulWidget {
  const CompleteProfileScreen({
    super.key,
    required this.createProfile,
    required this.signOut,
    this.accountLabel,
    this.offerCustomer = true,
    this.offerProvider = true,
    this.graceDelay = const Duration(seconds: 4),
  });

  /// Creates the profile for the chosen userType ('customer' | 'provider').
  final Future<void> Function(String userType) createProfile;

  final Future<void> Function() signOut;

  /// E-mail or phone of the signed-in account, so the person recognises it.
  final String? accountLabel;

  final bool offerCustomer;
  final bool offerProvider;

  /// A fresh sign-up has no profile for a moment while it is being written.
  /// The question is only asked if the profile is still missing after this.
  final Duration graceDelay;

  @override
  State<CompleteProfileScreen> createState() => _CompleteProfileScreenState();
}

class _CompleteProfileScreenState extends State<CompleteProfileScreen> {
  Timer? _graceTimer;
  bool _ready = false;
  bool _busy = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _graceTimer = Timer(widget.graceDelay, () {
      if (mounted) setState(() => _ready = true);
    });
  }

  @override
  void dispose() {
    _graceTimer?.cancel();
    super.dispose();
  }

  Future<void> _create(String userType) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _failed = false;
    });
    try {
      await widget.createProfile(userType);
    } catch (error) {
      debugPrint('[CompleteProfile] create failed: $error');
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!_ready) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final label = widget.accountLabel?.trim() ?? '';
    return Scaffold(
      backgroundColor: CleanzaColors.background,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Kaydını tamamla',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: CleanzaColors.textPrimary,
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    label.isEmpty
                        ? 'Giriş yaptın ama kaydın yarım kalmış. Bir seçim yap, yeter.'
                        : '$label ile giriş yaptın ama kaydın yarım kalmış. Bir seçim yap, yeter.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: CleanzaColors.textPrimary.withValues(alpha: 0.8),
                    ),
                  ),
                  const SizedBox(height: 24),
                  if (widget.offerCustomer)
                    FilledButton(
                      onPressed: _busy ? null : () => _create('customer'),
                      child: const Text('Hizmet almak istiyorum'),
                    ),
                  if (widget.offerCustomer && widget.offerProvider)
                    const SizedBox(height: 12),
                  if (widget.offerProvider)
                    FilledButton(
                      onPressed: _busy ? null : () => _create('provider'),
                      child: const Text('Usta olarak çalışmak istiyorum'),
                    ),
                  if (_busy) ...[
                    const SizedBox(height: 16),
                    const Center(child: CircularProgressIndicator()),
                  ],
                  if (_failed) ...[
                    const SizedBox(height: 16),
                    const Text(
                      'Kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Colors.redAccent),
                    ),
                  ],
                  const SizedBox(height: 16),
                  TextButton(
                    onPressed: _busy ? null : () => unawaited(widget.signOut()),
                    child: const Text('Farklı bir hesapla giriş yap'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
