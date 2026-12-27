import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/test_accounts/test_account_constants.dart';
import '../../core/theme/app_theme.dart';
import '../../core/users/public_display_name.dart';
import '../../core/users/real_name_validation.dart';
import '../../features/auth/controller/firestore_provider.dart';
import '../../models/user_model.dart';

/// Asks a signed-in person for their first and last name when the profile holds
/// something that cannot be one ("P P", the front part of an e-mail address).
/// Only they know the right name, so nobody else fills it in.
///
/// An usta answers before going on, because customers see that name. A customer
/// may do it later, and one who never gave a name is asked when paying.
class RealNameGate extends ConsumerStatefulWidget {
  const RealNameGate({
    super.key,
    required this.user,
    required this.child,
    this.save,
  });

  final UserModel? user;
  final Widget child;

  /// Stores the name; tests replace it.
  final Future<void> Function(String firstName, String lastName)? save;

  static bool isUsta(UserModel user) =>
      user.isProvider == true || user.userType == 'provider';

  static bool needsName(UserModel? user) {
    if (user == null ||
        user.isTestAccount == true ||
        TestAccountConstants.isMatrixEmail(user.email)) {
      return false;
    }
    final name = PublicDisplayName.fullLegalName(user).trim();
    if (name.isEmpty) return isUsta(user);
    return !RealNameValidation.looksReal(name);
  }

  @override
  ConsumerState<RealNameGate> createState() => _RealNameGateState();
}

class _RealNameGateState extends ConsumerState<RealNameGate> {
  /// Accounts that answered or put it off since the app was opened.
  static final Set<String> _passed = {};

  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  bool _busy = false;
  bool _saveFailed = false;
  String? _error;

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    super.dispose();
  }

  void _pass() => setState(() => _passed.add(widget.user!.uid));

  Future<void> _save() async {
    if (_busy) return;
    final error = RealNameValidation.validateProfileNames(
      firstName: _firstName.text,
      lastName: _lastName.text,
    );
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final save =
          widget.save ??
          (first, last) => ref
              .read(firestoreServiceProvider)
              .saveUserProfileNames(
                uid: widget.user!.uid,
                firstName: first,
                lastName: last,
              );
      await save(
        _firstName.text,
        _lastName.text,
      ).timeout(const Duration(seconds: 20));
      if (mounted) _pass();
    } catch (error) {
      debugPrint('[RealNameGate] save failed: $error');
      if (!mounted) return;
      setState(() {
        _saveFailed = true;
        _error =
            'Kaydedilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.';
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.user;
    if (user == null ||
        _passed.contains(user.uid) ||
        !RealNameGate.needsName(user)) {
      return widget.child;
    }
    final usta = RealNameGate.isUsta(user);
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
                    'Adınızı ve soyadınızı yazın',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: CleanzaColors.textPrimary,
                      fontSize: 24,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    usta
                        ? 'Müşteriler profilinizde adınızı görür. Devam etmek için gerçek adınızı yazın.'
                        : 'Ustanız sizi adınızla tanısın. Profilinizdeki ad eksik veya hatalı görünüyor.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: CleanzaColors.textPrimary.withValues(alpha: 0.8),
                    ),
                  ),
                  const SizedBox(height: 24),
                  _field(_firstName, 'Ad', AutofillHints.givenName),
                  const SizedBox(height: 12),
                  _field(_lastName, 'Soyad', AutofillHints.familyName),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      style: const TextStyle(color: Colors.redAccent),
                    ),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _busy ? null : _save,
                    child: Text(_busy ? 'Kaydediliyor' : 'Kaydet'),
                  ),
                  // A save that keeps failing must not keep an usta out.
                  if (!usta || _saveFailed)
                    TextButton(
                      onPressed: _busy ? null : _pass,
                      child: const Text('Sonra yazarım'),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _field(TextEditingController controller, String label, String hint) =>
      TextField(
        controller: controller,
        enabled: !_busy,
        maxLength: 40,
        textCapitalization: TextCapitalization.words,
        autofillHints: [hint],
        style: const TextStyle(color: CleanzaColors.textPrimary),
        decoration: InputDecoration(
          labelText: label,
          labelStyle: TextStyle(
            color: CleanzaColors.textPrimary.withValues(alpha: 0.7),
          ),
          counterText: '',
          border: const OutlineInputBorder(),
        ),
      );
}
