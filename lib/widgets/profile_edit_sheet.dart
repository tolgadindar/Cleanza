import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/theme/app_theme.dart';
import '../core/users/public_display_name.dart';
import '../core/users/real_name_validation.dart';
import '../features/auth/controller/auth_provider.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../models/user_model.dart';
import '../utils/feedback_utils.dart';

Future<bool?> showProfileEditSheet({
  required BuildContext context,
  required WidgetRef ref,
  required UserModel user,
  required String title,
  bool showBio = false,
  bool showLocation = false,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => ProfileEditSheet(
      user: user,
      title: title,
      showBio: showBio,
      showLocation: showLocation,
    ),
  );
}

class ProfileEditSheet extends ConsumerStatefulWidget {
  const ProfileEditSheet({
    super.key,
    required this.user,
    required this.title,
    this.showBio = false,
    this.showLocation = false,
  });

  final UserModel user;
  final String title;
  final bool showBio;
  final bool showLocation;

  @override
  ConsumerState<ProfileEditSheet> createState() => _ProfileEditSheetState();
}

class _ProfileEditSheetState extends ConsumerState<ProfileEditSheet> {
  late final TextEditingController _firstNameController;
  late final TextEditingController _lastNameController;
  late final TextEditingController _bioController;
  late final TextEditingController _cityController;
  late final TextEditingController _districtController;
  bool _isSaving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _firstNameController = TextEditingController(text: widget.user.firstName ?? _guessFirstName());
    _lastNameController = TextEditingController(text: widget.user.lastName ?? _guessLastName());
    _bioController = TextEditingController(text: widget.user.bio ?? '');
    _cityController = TextEditingController(text: widget.user.city ?? '');
    _districtController = TextEditingController(text: widget.user.district ?? '');
  }

  String? _guessFirstName() {
    final parts = widget.user.displayName?.trim().split(RegExp(r'\s+')) ?? const [];
    return parts.isNotEmpty ? parts.first : null;
  }

  String? _guessLastName() {
    final parts = widget.user.displayName?.trim().split(RegExp(r'\s+')) ?? const [];
    if (parts.length >= 2) return parts.last;
    return null;
  }

  @override
  void dispose() {
    _firstNameController.dispose();
    _lastNameController.dispose();
    _bioController.dispose();
    _cityController.dispose();
    _districtController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final firstName = _firstNameController.text.trim();
    final lastName = _lastNameController.text.trim();
    final validationError = RealNameValidation.validateProfileNames(
      firstName: firstName,
      lastName: lastName,
    );
    if (validationError != null) {
      debugPrint('NAME_VALIDATION_FAILED reason=$validationError');
      setState(() => _error = validationError);
      return;
    }

    setState(() {
      _isSaving = true;
      _error = null;
    });

    try {
      debugPrint('PROFILE_SAVE_STARTED uid=${widget.user.uid}');
      await ref.read(firestoreServiceProvider).saveUserProfileNames(
            uid: widget.user.uid,
            firstName: firstName,
            lastName: lastName,
            bio: widget.showBio ? _bioController.text.trim() : null,
            city: widget.showLocation ? _cityController.text.trim() : null,
            district: widget.showLocation ? _districtController.text.trim() : null,
          );

      final authUser = FirebaseAuth.instance.currentUser;
      final legalName = '$firstName $lastName'.trim();
      if (authUser != null && legalName.isNotEmpty) {
        await authUser.updateDisplayName(legalName);
      }

      ref.invalidate(currentUserModelProvider);
      debugPrint('PROFILE_SAVE_SUCCESS uid=${widget.user.uid}');
      if (!mounted) return;
      showThemedSnackBar(context, 'Profil bilgilerin kaydedildi.', type: FeedbackType.success);
      Navigator.pop(context, true);
    } catch (e, st) {
      debugPrint('PROFILE_SAVE_FAILED error=$e\n$st');
      if (!mounted) return;
      setState(() {
        _isSaving = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final preview = PublicDisplayName.build(
      firstName: _firstNameController.text.trim().isEmpty
          ? 'Ad'
          : _firstNameController.text.trim(),
      lastName: _lastNameController.text.trim().isEmpty
          ? 'S'
          : _lastNameController.text.trim(),
    );

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: Container(
        margin: const EdgeInsets.all(16),
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
          color: AppTheme.surfaceOlive,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                widget.title,
                style: const TextStyle(
                  color: AppTheme.textCream,
                  fontSize: 20,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Diğer kullanıcılar sizi "$preview" şeklinde görecek.',
                style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.75), fontSize: 13),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: const TextStyle(color: Colors.redAccent, fontSize: 13)),
              ],
              const SizedBox(height: 16),
              _field(_firstNameController, 'Ad'),
              const SizedBox(height: 12),
              _field(_lastNameController, 'Soyad'),
              if (widget.showBio) ...[
                const SizedBox(height: 12),
                _field(_bioController, 'Hakkımda', maxLines: 3),
              ],
              if (widget.showLocation) ...[
                const SizedBox(height: 12),
                _field(_cityController, 'İl'),
                const SizedBox(height: 12),
                _field(_districtController, 'İlçe'),
              ],
              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: _isSaving ? null : _save,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.accentMustard,
                  foregroundColor: AppTheme.backgroundOlive,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                child: _isSaving
                    ? const SizedBox(
                        height: 20,
                        width: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Text('Kaydet'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _field(TextEditingController controller, String label, {int maxLines = 1}) {
    return TextField(
      controller: controller,
      maxLines: maxLines,
      enabled: !_isSaving,
      style: const TextStyle(color: AppTheme.textCream),
      onChanged: (_) => setState(() {}),
      decoration: InputDecoration(
        labelText: label,
        labelStyle: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.7)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: AppTheme.secondaryGrey.withValues(alpha: 0.4)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: AppTheme.accentMustard),
        ),
      ),
    );
  }
}

Future<bool> ensureProfileCompleteForJobCreate({
  required BuildContext context,
  required WidgetRef ref,
  required UserModel user,
}) async {
  if (user.isProfileComplete) return true;

  final result = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      backgroundColor: AppTheme.surfaceOlive,
      title: const Text('Profil Bilgileri', style: TextStyle(color: AppTheme.textCream)),
      content: const Text(
        'İş talebi oluşturmak için ad ve soyad bilgilerinizi tamamlamalısınız.',
        style: TextStyle(color: AppTheme.textCream),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: const Text('Vazgeç'),
        ),
        TextButton(
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Tamamla'),
        ),
      ],
    ),
  );

  if (result != true || !context.mounted) return false;

  final saved = await showProfileEditSheet(
    context: context,
    ref: ref,
    user: user,
    title: 'Müşteri Bilgilerini Düzenle',
    showLocation: true,
  );
  return saved == true;
}
